from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.auth import get_current_user
from app.constants import DEFAULT_XP_ALLOCATION, MAX_DAILY_XP
from app.database import get_db
from app.services.gamification import (
    compute_level_info,
    evaluate_achievements,
    get_total_xp,
    recalculate_streaks,
)
from app.utils import serialize_list

router = APIRouter(prefix="/api/gamification", tags=["gamification"])


@router.get("/overview")
async def get_gamification_overview(
    tx_limit: int = Query(default=50, ge=1, le=200),
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    user_settings = current_user.get("settings") or {}
    tz = user_settings.get("timezone", "Asia/Kolkata")
    rest_days = user_settings.get("rest_days", [])

    streaks = await recalculate_streaks(user_id, tz, rest_days)
    achievements = await evaluate_achievements(user_id, tz)
    total_xp = await get_total_xp(user_id)
    level_info = compute_level_info(total_xp)

    transactions = await db.xp_transactions.find({"user_id": user_id}).sort("created_at", -1).to_list(length=tx_limit)
    xp_allocation = user_settings.get("xp_allocation") or DEFAULT_XP_ALLOCATION

    return {
        "level_info": level_info,
        "xp_allocation": xp_allocation,
        "max_daily_xp": MAX_DAILY_XP,
        "achievements": serialize_list(achievements),
        "streaks": serialize_list(streaks),
        "transactions": serialize_list(transactions),
    }


@router.get("/xp-transactions")
async def list_xp_transactions(
    date: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    q: dict = {"user_id": str(current_user["_id"])}
    if date:
        q["date"] = date
    rows = await db.xp_transactions.find(q).sort("created_at", -1).to_list(length=limit)
    return {"transactions": serialize_list(rows)}
