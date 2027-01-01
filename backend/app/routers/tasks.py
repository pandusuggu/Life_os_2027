from __future__ import annotations

from datetime import datetime, timezone

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.auth import get_current_user
from app.database import get_db
from app.schemas import DailyTaskCreate, DailyTaskToggle, DailyTaskUpdate
from app.services.daily_service import (
    ensure_daily_tasks,
    recompute_daily_summary,
    sync_task_completion,
)
from app.services.gamification import (
    compute_level_info,
    evaluate_achievements,
    get_total_xp,
    recalculate_streaks,
    revoke_xp,
)
from app.utils import serialize_doc, today_str

router = APIRouter(prefix="/api/tasks", tags=["tasks"])


@router.get("")
async def list_daily_tasks(
    date: str | None = Query(default=None),
    current_user: dict = Depends(get_current_user),
):
    tz = (current_user.get("settings") or {}).get("timezone", "Asia/Kolkata")
    target_date = date or today_str(tz)
    tasks = await ensure_daily_tasks(current_user, target_date)
    summary = await recompute_daily_summary(current_user, target_date)
    return {"date": target_date, "tasks": tasks, "summary": serialize_doc(summary)}


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_custom_task(
    payload: DailyTaskCreate,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    tz = (current_user.get("settings") or {}).get("timezone", "Asia/Kolkata")
    target_date = payload.date or today_str(tz)

    count = await db.daily_tasks.count_documents({"user_id": user_id, "date": target_date})
    doc = {
        "user_id": user_id,
        "date": target_date,
        "activity_key": None,
        "title": payload.title.strip(),
        "category": payload.category,
        "group": payload.group,
        "target": payload.target,
        "mandatory": payload.mandatory,
        "xp_reward": payload.xp_reward,
        "completed": False,
        "completed_at": None,
        "notes": "",
        "order": count + 1,
        "is_custom": True,
        "created_at": datetime.now(timezone.utc),
    }
    res = await db.daily_tasks.insert_one(doc)
    doc["_id"] = res.inserted_id
    await recompute_daily_summary(current_user, target_date)
    return serialize_doc(doc)


@router.patch("/{task_id}/toggle")
async def toggle_task(
    task_id: str,
    payload: DailyTaskToggle,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(task_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid task ID")

    task = await db.daily_tasks.find_one({"_id": oid, "user_id": user_id})
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    result = await sync_task_completion(current_user, task, payload.completed, payload.notes)
    total_xp = await get_total_xp(user_id)
    return {
        "task": serialize_doc(result["task"]),
        "summary": serialize_doc(result["summary"]),
        "level_info": compute_level_info(total_xp),
    }


@router.patch("/{task_id}")
async def update_task(
    task_id: str,
    payload: DailyTaskUpdate,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(task_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid task ID")

    task = await db.daily_tasks.find_one({"_id": oid, "user_id": user_id})
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    updates = payload.model_dump(exclude_none=True)
    if "title" in updates:
        updates["title"] = updates["title"].strip()
    if updates:
        await db.daily_tasks.update_one({"_id": oid}, {"$set": updates})
        # Keep XP transaction in sync if reward changed on an already-completed task
        if "xp_reward" in updates and task.get("completed"):
            tx_key = task.get("activity_key") or f"custom_{task['_id']}"
            await db.xp_transactions.update_one(
                {"user_id": user_id, "date": task["date"], "activity_key": tx_key},
                {"$set": {"amount": int(updates["xp_reward"])}},
            )

    await recompute_daily_summary(current_user, task["date"])
    user_settings = current_user.get("settings") or {}
    await recalculate_streaks(user_id, user_settings.get("timezone", "Asia/Kolkata"), user_settings.get("rest_days", []))
    await evaluate_achievements(user_id, user_settings.get("timezone", "Asia/Kolkata"))
    updated = await db.daily_tasks.find_one({"_id": oid})
    return serialize_doc(updated)


@router.delete("/{task_id}")
async def delete_task(
    task_id: str,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(task_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid task ID")

    task = await db.daily_tasks.find_one({"_id": oid, "user_id": user_id})
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    # Revoke XP if the deleted task was completed
    if task.get("completed"):
        tx_key = task.get("activity_key") or f"custom_{task['_id']}"
        await revoke_xp(user_id, task["date"], tx_key)

    if task.get("is_custom"):
        await db.daily_tasks.delete_one({"_id": oid})
    else:
        # Soft-delete predefined tasks so ensure_daily_tasks won't recreate them for this day
        await db.daily_tasks.update_one({"_id": oid}, {"$set": {"hidden": True, "completed": False}})

    await recompute_daily_summary(current_user, task["date"])
    user_settings = current_user.get("settings") or {}
    await recalculate_streaks(user_id, user_settings.get("timezone", "Asia/Kolkata"), user_settings.get("rest_days", []))
    await evaluate_achievements(user_id, user_settings.get("timezone", "Asia/Kolkata"))
    return {"deleted": True, "id": task_id}
