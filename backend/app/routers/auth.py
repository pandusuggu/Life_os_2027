from __future__ import annotations

from datetime import datetime, timezone
from copy import deepcopy

from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import create_access_token, get_current_user, hash_password, verify_password
from app.constants import DEFAULT_SETTINGS, RESTRICTED_DONGHUA
from app.database import get_db
from app.schemas import LoginRequest, RegisterRequest, SettingsUpdateRequest
from app.services.daily_service import ensure_daily_tasks
from app.services.gamification import compute_level_info, evaluate_achievements, get_total_xp, recalculate_streaks
from app.utils import today_str

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _safe_user(user: dict, total_xp: int = 0) -> dict:
    return {
        "id": str(user["_id"]),
        "name": user.get("name", ""),
        "email": user.get("email", ""),
        "settings": user.get("settings") or deepcopy(DEFAULT_SETTINGS),
        "created_at": user["created_at"].isoformat() if isinstance(user.get("created_at"), datetime) else user.get("created_at"),
        "level_info": compute_level_info(total_xp),
    }


@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest):
    db = get_db()
    email = payload.email.lower().strip()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="An account with this email already exists.")

    settings_doc = deepcopy(DEFAULT_SETTINGS)
    user_doc = {
        "name": payload.name.strip(),
        "email": email,
        "password_hash": hash_password(payload.password),
        "settings": settings_doc,
        "created_at": datetime.now(timezone.utc),
    }
    res = await db.users.insert_one(user_doc)
    user_doc["_id"] = res.inserted_id
    user_id = str(res.inserted_id)

    # Initialize default donghua restriction document
    await db.entertainment_restrictions.update_one(
        {"user_id": user_id, "type": "donghua"},
        {
            "$setOnInsert": {
                "user_id": user_id,
                "type": "donghua",
                "shows": RESTRICTED_DONGHUA,
                "start_date": settings_doc["donghua_start_date"],
                "end_date": settings_doc["donghua_end_date"],
                "status": "active",
                "respected_dates": [],
                "created_at": datetime.now(timezone.utc),
            }
        },
        upsert=True,
    )

    tz = settings_doc["timezone"]
    await ensure_daily_tasks(user_doc, today_str(tz))
    await recalculate_streaks(user_id, tz, settings_doc["rest_days"])
    await evaluate_achievements(user_id, tz)

    token = create_access_token(user_id, email)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": _safe_user(user_doc, 0),
    }


@router.post("/login")
async def login(payload: LoginRequest):
    db = get_db()
    email = payload.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(payload.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    user_id = str(user["_id"])
    total_xp = await get_total_xp(user_id)
    token = create_access_token(user_id, email)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": _safe_user(user, total_xp),
    }


@router.get("/me")
async def me(current_user: dict = Depends(get_current_user)):
    total_xp = await get_total_xp(str(current_user["_id"]))
    return _safe_user(current_user, total_xp)


@router.put("/settings")
async def update_settings(payload: SettingsUpdateRequest, current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    current_settings = deepcopy(current_user.get("settings") or DEFAULT_SETTINGS)
    updates = payload.model_dump(exclude_none=True)

    user_update: dict = {}
    if "name" in updates:
        user_update["name"] = updates.pop("name").strip()

    for k, v in updates.items():
        if k in ("study_durations", "xp_allocation") and isinstance(v, dict):
            merged = dict(current_settings.get(k) or {})
            merged.update(v)
            current_settings[k] = merged
        else:
            current_settings[k] = v

    user_update["settings"] = current_settings
    await db.users.update_one({"_id": current_user["_id"]}, {"$set": user_update})

    # Keep donghua restriction dates synced if changed in settings
    if "donghua_start_date" in updates or "donghua_end_date" in updates:
        await db.entertainment_restrictions.update_one(
            {"user_id": user_id, "type": "donghua"},
            {
                "$set": {
                    "start_date": current_settings["donghua_start_date"],
                    "end_date": current_settings["donghua_end_date"],
                }
            },
        )

    refreshed = await db.users.find_one({"_id": current_user["_id"]})
    total_xp = await get_total_xp(user_id)
    return _safe_user(refreshed, total_xp)  # type: ignore[arg-type]
