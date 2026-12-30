from __future__ import annotations

from datetime import datetime, timedelta, timezone

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.auth import get_current_user
from app.constants import DEFAULT_SETTINGS, RESTRICTED_DONGHUA
from app.database import get_db
from app.schemas import DonghuaCheckIn, DonghuaRestrictionUpdate, GamingSessionManual
from app.services.daily_service import ensure_daily_tasks, sync_task_completion
from app.services.gamification import recalculate_streaks
from app.utils import is_weekend, parse_date, serialize_doc, serialize_list, today_str

router = APIRouter(prefix="/api/entertainment", tags=["entertainment"])


async def _ensure_restriction(user: dict) -> dict:
    db = get_db()
    user_id = str(user["_id"])
    user_settings = user.get("settings") or DEFAULT_SETTINGS
    doc = await db.entertainment_restrictions.find_one({"user_id": user_id, "type": "donghua"})
    if not doc:
        doc = {
            "user_id": user_id,
            "type": "donghua",
            "shows": RESTRICTED_DONGHUA,
            "start_date": user_settings.get("donghua_start_date", "2027-01-01"),
            "end_date": user_settings.get("donghua_end_date", "2027-03-31"),
            "status": "active",
            "respected_dates": [],
            "created_at": datetime.now(timezone.utc),
        }
        res = await db.entertainment_restrictions.insert_one(doc)
        doc["_id"] = res.inserted_id
    return doc


@router.get("/donghua")
async def get_donghua_restriction(current_user: dict = Depends(get_current_user)):
    user_settings = current_user.get("settings") or DEFAULT_SETTINGS
    tz = user_settings.get("timezone", "Asia/Kolkata")
    ref_d = parse_date(today_str(tz))
    doc = await _ensure_restriction(current_user)
    end_d = parse_date(doc.get("end_date", "2027-03-31"))
    days_remaining = max(0, (end_d - ref_d).days)
    out = serialize_doc(doc) or {}
    out["days_remaining"] = days_remaining
    out["days_maintained"] = len(doc.get("respected_dates", []))
    out["today_checked"] = today_str(tz) in (doc.get("respected_dates") or [])
    return out


@router.put("/donghua")
async def update_donghua_restriction(
    payload: DonghuaRestrictionUpdate,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    doc = await _ensure_restriction(current_user)
    updates = payload.model_dump(exclude_none=True)
    if updates:
        await db.entertainment_restrictions.update_one({"_id": doc["_id"]}, {"$set": updates})
        # Also mirror end/start dates in user settings
        settings_update = {}
        if "start_date" in updates:
            settings_update["settings.donghua_start_date"] = updates["start_date"]
        if "end_date" in updates:
            settings_update["settings.donghua_end_date"] = updates["end_date"]
        if settings_update:
            await db.users.update_one({"_id": current_user["_id"]}, {"$set": settings_update})
    return await get_donghua_restriction(current_user)


@router.post("/donghua/check-in")
async def donghua_check_in(
    payload: DonghuaCheckIn,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    doc = await _ensure_restriction(current_user)
    if payload.respected:
        await db.entertainment_restrictions.update_one(
            {"_id": doc["_id"]},
            {"$addToSet": {"respected_dates": payload.date}},
        )
    else:
        await db.entertainment_restrictions.update_one(
            {"_id": doc["_id"]},
            {"$pull": {"respected_dates": payload.date}},
        )

    await ensure_daily_tasks(current_user, payload.date)
    ent_task = await db.daily_tasks.find_one(
        {"user_id": user_id, "date": payload.date, "activity_key": "entertainment_restriction"}
    )
    if ent_task:
        await sync_task_completion(current_user, ent_task, payload.respected)

    user_settings = current_user.get("settings") or DEFAULT_SETTINGS
    await recalculate_streaks(user_id, user_settings.get("timezone", "Asia/Kolkata"), user_settings.get("rest_days", []))
    return await get_donghua_restriction(current_user)


# ---------- Solo Leveling Arise Gaming Tracker ----------

@router.get("/gaming")
async def get_gaming_overview(
    date: str | None = Query(default=None),
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    user_settings = current_user.get("settings") or DEFAULT_SETTINGS
    tz = user_settings.get("timezone", "Asia/Kolkata")
    target_date = date or today_str(tz)
    weekend = is_weekend(target_date)

    target_min = int(
        user_settings.get("gaming_weekend_target_min", 60)
        if weekend
        else user_settings.get("gaming_weekday_target_min", 30)
    )
    max_min = int(
        user_settings.get("gaming_weekend_max_min", 90)
        if weekend
        else user_settings.get("gaming_weekday_max_min", 45)
    )

    sessions_today = await db.gaming_sessions.find(
        {"user_id": user_id, "date": target_date}
    ).sort("created_at", -1).to_list(length=100)
    used_min = round(sum(float(s.get("duration_minutes", 0)) for s in sessions_today), 1)
    remaining_min = max(0.0, round(max_min - used_min, 1))

    active = await db.gaming_sessions.find_one(
        {"user_id": user_id, "status": {"$in": ["running", "paused"]}}
    )

    # Last 30 days history
    d_obj = parse_date(target_date)
    hist_start = (d_obj - timedelta(days=29)).isoformat()
    recent = await db.gaming_sessions.find(
        {"user_id": user_id, "date": {"$gte": hist_start, "$lte": target_date}}
    ).sort("date", -1).to_list(length=500)

    daily_usage: dict[str, float] = {}
    weekly_usage: dict[str, float] = {}
    monthly_usage: dict[str, float] = {}
    for s in recent:
        dt = s["date"]
        dur = float(s.get("duration_minutes", 0))
        daily_usage[dt] = round(daily_usage.get(dt, 0.0) + dur, 1)
        pd = parse_date(dt)
        iy, iw, _ = pd.isocalendar()
        wk = f"{iy}-W{iw:02d}"
        weekly_usage[wk] = round(weekly_usage.get(wk, 0.0) + dur, 1)
        ym = dt[:7]
        monthly_usage[ym] = round(monthly_usage.get(ym, 0.0) + dur, 1)

    return {
        "date": target_date,
        "is_weekend": weekend,
        "game": "Solo Leveling Arise",
        "target_minutes": target_min,
        "max_minutes": max_min,
        "used_minutes": used_min,
        "remaining_minutes": remaining_min,
        "over_limit": used_min > max_min,
        "active_session": serialize_doc(active),
        "sessions_today": serialize_list(sessions_today),
        "daily_history": [{"date": k, "minutes": v} for k, v in sorted(daily_usage.items(), reverse=True)],
        "weekly_analytics": [{"week": k, "minutes": v} for k, v in sorted(weekly_usage.items())],
        "monthly_analytics": [{"month": k, "minutes": v} for k, v in sorted(monthly_usage.items())],
    }


@router.post("/gaming/start", status_code=status.HTTP_201_CREATED)
async def start_gaming_timer(current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    tz = (current_user.get("settings") or {}).get("timezone", "Asia/Kolkata")
    target_date = today_str(tz)

    existing = await db.gaming_sessions.find_one(
        {"user_id": user_id, "status": {"$in": ["running", "paused"]}}
    )
    if existing:
        raise HTTPException(status_code=400, detail="Gaming timer is already active.")

    now = datetime.now(timezone.utc)
    doc = {
        "user_id": user_id,
        "date": target_date,
        "game": "Solo Leveling Arise",
        "status": "running",
        "started_at": now,
        "last_resumed_at": now,
        "accumulated_seconds": 0,
        "duration_minutes": 0.0,
        "notes": "",
        "created_at": now,
    }
    res = await db.gaming_sessions.insert_one(doc)
    doc["_id"] = res.inserted_id
    return serialize_doc(doc)


@router.post("/gaming/{session_id}/pause")
async def pause_gaming_timer(session_id: str, current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(session_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid session ID")
    sess = await db.gaming_sessions.find_one({"_id": oid, "user_id": user_id})
    if not sess or sess.get("status") != "running":
        raise HTTPException(status_code=400, detail="Gaming timer is not running")

    now = datetime.now(timezone.utc)
    lr = sess.get("last_resumed_at") or now
    if lr.tzinfo is None:
        lr = lr.replace(tzinfo=timezone.utc)
    elapsed = max(0, int((now - lr).total_seconds()))
    total_sec = int(sess.get("accumulated_seconds", 0)) + elapsed

    await db.gaming_sessions.update_one(
        {"_id": oid},
        {
            "$set": {
                "status": "paused",
                "accumulated_seconds": total_sec,
                "duration_minutes": round(total_sec / 60, 2),
                "last_resumed_at": None,
            }
        },
    )
    return serialize_doc(await db.gaming_sessions.find_one({"_id": oid}))


@router.post("/gaming/{session_id}/resume")
async def resume_gaming_timer(session_id: str, current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(session_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid session ID")
    sess = await db.gaming_sessions.find_one({"_id": oid, "user_id": user_id})
    if not sess or sess.get("status") != "paused":
        raise HTTPException(status_code=400, detail="Gaming timer is not paused")

    await db.gaming_sessions.update_one(
        {"_id": oid},
        {"$set": {"status": "running", "last_resumed_at": datetime.now(timezone.utc)}},
    )
    return serialize_doc(await db.gaming_sessions.find_one({"_id": oid}))


@router.post("/gaming/{session_id}/stop")
async def stop_gaming_timer(session_id: str, current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(session_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid session ID")
    sess = await db.gaming_sessions.find_one({"_id": oid, "user_id": user_id})
    if not sess or sess.get("status") not in ("running", "paused"):
        raise HTTPException(status_code=400, detail="Gaming timer is already stopped")

    now = datetime.now(timezone.utc)
    total_sec = int(sess.get("accumulated_seconds", 0))
    if sess.get("status") == "running" and sess.get("last_resumed_at"):
        lr = sess["last_resumed_at"]
        if lr.tzinfo is None:
            lr = lr.replace(tzinfo=timezone.utc)
        total_sec += max(0, int((now - lr).total_seconds()))

    duration_min = round(total_sec / 60, 2)
    await db.gaming_sessions.update_one(
        {"_id": oid},
        {
            "$set": {
                "status": "completed",
                "ended_at": now,
                "last_resumed_at": None,
                "accumulated_seconds": total_sec,
                "duration_minutes": duration_min,
            }
        },
    )
    return serialize_doc(await db.gaming_sessions.find_one({"_id": oid}))


@router.post("/gaming/manual", status_code=status.HTTP_201_CREATED)
async def add_manual_gaming(
    payload: GamingSessionManual,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    now = datetime.now(timezone.utc)
    doc = {
        "user_id": str(current_user["_id"]),
        "date": payload.date,
        "game": payload.game,
        "status": "completed",
        "started_at": now,
        "ended_at": now,
        "accumulated_seconds": int(payload.duration_minutes * 60),
        "duration_minutes": round(payload.duration_minutes, 2),
        "notes": payload.notes,
        "created_at": now,
    }
    res = await db.gaming_sessions.insert_one(doc)
    doc["_id"] = res.inserted_id
    return serialize_doc(doc)
