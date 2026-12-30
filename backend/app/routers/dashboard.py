from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, Depends, Query

from app.auth import get_current_user
from app.constants import DEFAULT_SETTINGS, MAX_DAILY_XP, RESTRICTED_DONGHUA
from app.database import get_db
from app.services.daily_service import ensure_daily_tasks, recompute_daily_summary
from app.services.gamification import (
    compute_level_info,
    evaluate_achievements,
    get_total_xp,
    recalculate_streaks,
)
from app.services.movie_service import get_current_weekend_selection
from app.utils import is_weekend, next_movie_night, parse_date, today_str

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("")
async def get_dashboard(
    date: str | None = Query(default=None),
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    user_settings = current_user.get("settings") or DEFAULT_SETTINGS
    tz = user_settings.get("timezone", "Asia/Kolkata")
    target_date = date or today_str(tz)
    d_obj = parse_date(target_date)

    tasks = await ensure_daily_tasks(current_user, target_date)
    summary = await recompute_daily_summary(current_user, target_date)
    streaks = await recalculate_streaks(user_id, tz, user_settings.get("rest_days", []))
    await evaluate_achievements(user_id, tz)

    total_xp = await get_total_xp(user_id)
    level_info = compute_level_info(total_xp)

    # Weekly & monthly productivity scores
    week_start = (d_obj - timedelta(days=d_obj.weekday())).isoformat()
    week_end = (d_obj - timedelta(days=d_obj.weekday()) + timedelta(days=6)).isoformat()
    month_start = d_obj.replace(day=1).isoformat()

    week_summaries = await db.daily_summaries.find(
        {"user_id": user_id, "date": {"$gte": week_start, "$lte": week_end}}
    ).to_list(length=10)
    weekly_score = (
        round(sum(s.get("completion_pct", 0.0) for s in week_summaries) / len(week_summaries), 1)
        if week_summaries
        else 0.0
    )

    month_summaries = await db.daily_summaries.find(
        {"user_id": user_id, "date": {"$gte": month_start, "$lte": target_date}}
    ).to_list(length=40)
    monthly_score = (
        round(sum(s.get("completion_pct", 0.0) for s in month_summaries) / len(month_summaries), 1)
        if month_summaries
        else 0.0
    )

    # Gaming time remaining today
    gaming_today = await db.gaming_sessions.find({"user_id": user_id, "date": target_date}).to_list(length=100)
    gaming_used_min = round(sum(float(g.get("duration_minutes", 0)) for g in gaming_today), 1)
    weekend = is_weekend(target_date)
    gaming_max_min = int(
        user_settings.get("gaming_weekend_max_min", 90)
        if weekend
        else user_settings.get("gaming_weekday_max_min", 45)
    )
    gaming_remaining_min = max(0.0, round(gaming_max_min - gaming_used_min, 1))

    # Donghua restriction countdown
    restriction = await db.entertainment_restrictions.find_one({"user_id": user_id, "type": "donghua"})
    if not restriction:
        restriction = {
            "start_date": user_settings.get("donghua_start_date", "2027-01-01"),
            "end_date": user_settings.get("donghua_end_date", "2027-03-31"),
            "status": "active",
            "respected_dates": [],
            "shows": RESTRICTED_DONGHUA,
        }
    end_d = parse_date(restriction.get("end_date", "2027-03-31"))
    days_remaining = max(0, (end_d - d_obj).days)

    # Next movie night & current weekend selection
    pref_day = user_settings.get("movie_night_day", "Saturday")
    movie_night_date = next_movie_night(target_date, pref_day)
    weekend_movie = await get_current_weekend_selection(user_id, target_date)

    # Streaks summary
    study_streak = next((s for s in streaks if s["key"] == "daily_study"), None)
    best_current_streak = study_streak["current_streak"] if study_streak else 0
    longest_streak = max((s["longest_streak"] for s in streaks), default=0)

    # Max daily XP capped strictly at MAX_DAILY_XP (170)
    max_daily_xp = MAX_DAILY_XP

    remaining_tasks = [t for t in tasks if not t.get("completed")]

    return {
        "date": target_date,
        "day_name": d_obj.strftime("%A"),
        "level_info": level_info,
        "today_xp": summary["xp_earned"],
        "max_daily_xp": max_daily_xp,
        "completion_pct": summary["completion_pct"],
        "completed_tasks_count": summary["completed_tasks"],
        "pending_tasks_count": summary["total_tasks"] - summary["completed_tasks"],
        "total_tasks_count": summary["total_tasks"],
        "study_sessions_completed": summary["study_sessions_completed"],
        "study_minutes_today": summary["study_minutes"],
        "study_hours_today": round(summary["study_minutes"] / 60, 2),
        "current_streak": best_current_streak,
        "longest_streak": longest_streak,
        "weekly_productivity_score": weekly_score,
        "monthly_productivity_score": monthly_score,
        "tasks": tasks,
        "remaining_tasks": remaining_tasks,
        "movie_night": {
            "next_date": movie_night_date,
            "preferred_day": pref_day,
            "weekend_selection": weekend_movie,
        },
        "gaming": {
            "is_weekend": weekend,
            "used_minutes": gaming_used_min,
            "max_minutes": gaming_max_min,
            "remaining_minutes": gaming_remaining_min,
        },
        "donghua_restriction": {
            "start_date": restriction.get("start_date"),
            "end_date": restriction.get("end_date"),
            "days_remaining": days_remaining,
            "status": restriction.get("status", "active"),
            "days_maintained": len(restriction.get("respected_dates", [])),
        },
    }
