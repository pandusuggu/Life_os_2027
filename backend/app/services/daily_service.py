from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from pymongo.errors import DuplicateKeyError

from app.constants import DEFAULT_STUDY_DURATIONS, PREDEFINED_DAILY_TASKS
from app.database import get_db
from app.services.gamification import (
    award_xp,
    evaluate_achievements,
    get_daily_xp,
    get_xp_amount,
    recalculate_streaks,
    revoke_xp,
)
from app.utils import serialize_list


async def ensure_daily_tasks(user: dict[str, Any], date_str: str) -> list[dict[str, Any]]:
    """Create the predefined daily tasks for `date_str` if they don't exist yet (idempotent)."""
    db = get_db()
    user_id = str(user["_id"])
    user_settings = user.get("settings") or {}
    durations = user_settings.get("study_durations") or DEFAULT_STUDY_DURATIONS
    wake_target = user_settings.get("wake_up_target") or "05:30"

    existing = await db.daily_tasks.find({"user_id": user_id, "date": date_str}).to_list(length=200)
    existing_keys = {t.get("activity_key") for t in existing if t.get("activity_key")}

    to_insert = []
    now = datetime.now(timezone.utc)
    for tpl in PREDEFINED_DAILY_TASKS:
        ak = tpl["activity_key"]
        if ak in existing_keys:
            continue
        target = tpl["target"]
        title = tpl["title"]
        if ak == "wake_up":
            target = wake_target
            title = f"Wake up at {wake_target}"
        elif ak in durations:
            suffix = " (Optional)" if not tpl["mandatory"] else ""
            target = f"{durations[ak]} min{suffix}"
        to_insert.append(
            {
                "user_id": user_id,
                "date": date_str,
                "activity_key": ak,
                "title": title,
                "category": tpl["category"],
                "group": tpl["group"],
                "target": target,
                "mandatory": tpl["mandatory"],
                "xp_reward": get_xp_amount(user, ak, 0),
                "completed": False,
                "completed_at": None,
                "notes": "",
                "order": tpl["order"],
                "is_custom": False,
                "created_at": now,
            }
        )

    for doc in to_insert:
        try:
            await db.daily_tasks.insert_one(doc)
        except DuplicateKeyError:
            pass

    tasks = await db.daily_tasks.find(
        {"user_id": user_id, "date": date_str, "hidden": {"$ne": True}}
    ).sort("order", 1).to_list(length=200)
    return serialize_list(tasks)


async def recompute_daily_summary(user: dict[str, Any], date_str: str) -> dict[str, Any]:
    """Recompute and persist the daily_summaries record for heatmap and analytics."""
    db = get_db()
    user_id = str(user["_id"])

    tasks = await db.daily_tasks.find(
        {"user_id": user_id, "date": date_str, "hidden": {"$ne": True}}
    ).to_list(length=200)
    total_tasks = len(tasks)
    completed_tasks = sum(1 for t in tasks if t.get("completed"))

    # Mandatory completion is tracked alongside total completion
    mandatory_tasks = [t for t in tasks if t.get("mandatory", True)]
    mandatory_completed = sum(1 for t in mandatory_tasks if t.get("completed"))

    completion_pct = round((completed_tasks / total_tasks) * 100, 1) if total_tasks > 0 else 0.0

    # Category breakdown for heatmap filters
    category_map: dict[str, dict[str, int]] = {}
    for t in tasks:
        cat = t.get("category", "habit")
        bucket = category_map.setdefault(cat, {"total": 0, "completed": 0})
        bucket["total"] += 1
        if t.get("completed"):
            bucket["completed"] += 1

    # Study sessions completed that day
    sessions = await db.study_sessions.find(
        {"user_id": user_id, "date": date_str, "completed": True}
    ).to_list(length=200)
    study_sessions_count = len(sessions)
    study_minutes = sum(int(s.get("duration_minutes", 0)) for s in sessions)

    # Fallback: count study tasks completed if user checked off study task without timer
    study_tasks_done = sum(1 for t in tasks if t.get("group") == "study" and t.get("completed"))
    effective_study_sessions = max(study_sessions_count, study_tasks_done)

    xp_earned = await get_daily_xp(user_id, date_str)

    # Intensity mapping per spec:
    # 0%: 0, 1-25%: 1, 26-50%: 2, 51-75%: 3, 76-100%: 4
    if completion_pct <= 0:
        intensity = 0
    elif completion_pct <= 25:
        intensity = 1
    elif completion_pct <= 50:
        intensity = 2
    elif completion_pct <= 75:
        intensity = 3
    else:
        intensity = 4

    summary = {
        "user_id": user_id,
        "date": date_str,
        "total_tasks": total_tasks,
        "completed_tasks": completed_tasks,
        "mandatory_total": len(mandatory_tasks),
        "mandatory_completed": mandatory_completed,
        "completion_pct": completion_pct,
        "intensity": intensity,
        "xp_earned": xp_earned,
        "study_sessions_completed": effective_study_sessions,
        "logged_study_sessions": study_sessions_count,
        "study_minutes": study_minutes,
        "category_breakdown": category_map,
        "updated_at": datetime.now(timezone.utc),
    }

    await db.daily_summaries.update_one(
        {"user_id": user_id, "date": date_str},
        {"$set": summary},
        upsert=True,
    )
    return summary


async def sync_task_completion(
    user: dict[str, Any],
    task: dict[str, Any],
    completed: bool,
    notes: str | None = None,
) -> dict[str, Any]:
    """Update a task's completed state, award/revoke XP idempotently, refresh summary, streaks, achievements."""
    db = get_db()
    user_id = str(user["_id"])
    date_str = task["date"]
    ak = task.get("activity_key")
    xp_val = get_xp_amount(user, ak, int(task.get("xp_reward", 0))) if ak else int(task.get("xp_reward", 0))
    tx_key = ak or f"custom_{task['_id']}"

    update_fields: dict[str, Any] = {
        "completed": completed,
        "completed_at": datetime.now(timezone.utc) if completed else None,
        "xp_reward": xp_val,
    }
    if notes is not None:
        update_fields["notes"] = notes

    await db.daily_tasks.update_one({"_id": task["_id"]}, {"$set": update_fields})

    if completed:
        await award_xp(
            user_id=user_id,
            date_str=date_str,
            activity_key=tx_key,
            amount=xp_val,
            description=f"Completed: {task.get('title', tx_key)}",
            category=task.get("category", "general"),
        )
    else:
        await revoke_xp(user_id=user_id, date_str=date_str, activity_key=tx_key)

    summary = await recompute_daily_summary(user, date_str)
    user_settings = user.get("settings") or {}
    tz_name = user_settings.get("timezone", "Asia/Kolkata")
    rest_days = user_settings.get("rest_days", [])
    await recalculate_streaks(user_id, tz_name, rest_days)
    await evaluate_achievements(user_id, tz_name)

    updated_task = await db.daily_tasks.find_one({"_id": task["_id"]})
    return {
        "task": updated_task,
        "summary": summary,
    }
