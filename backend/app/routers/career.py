from __future__ import annotations

from datetime import datetime, timezone

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.auth import get_current_user
from app.database import get_db
from app.schemas import CareerActivityCreate, CareerActivityUpdate
from app.utils import serialize_doc, serialize_list, today_str

router = APIRouter(prefix="/api/career", tags=["career"])


@router.get("")
async def list_career_activities(
    platform: str | None = Query(default=None),
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    q: dict = {"user_id": user_id}
    if platform:
        q["platform"] = platform
    rows = await db.career_activities.find(q).sort("date", -1).to_list(length=500)

    all_rows = await db.career_activities.find({"user_id": user_id}).to_list(length=500)
    tz = (current_user.get("settings") or {}).get("timezone", "Asia/Kolkata")
    t_str = today_str(tz)
    reminders = [
        serialize_doc(r)
        for r in all_rows
        if r.get("next_reminder_date") and r["next_reminder_date"] <= t_str
    ]

    return {
        "items": serialize_list(rows),
        "reminders_due": reminders,
        "stats": {
            "linkedin_count": sum(1 for r in all_rows if r.get("platform") == "LinkedIn"),
            "naukri_count": sum(1 for r in all_rows if r.get("platform") == "Naukri"),
            "completed_count": sum(1 for r in all_rows if r.get("status") == "Completed"),
        },
    }


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_career_activity(
    payload: CareerActivityCreate,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    tz = (current_user.get("settings") or {}).get("timezone", "Asia/Kolkata")
    doc = {
        "user_id": str(current_user["_id"]),
        "platform": payload.platform,
        "activity_type": payload.activity_type.strip(),
        "title": payload.title.strip(),
        "description": payload.description,
        "status": payload.status,
        "date": payload.date or today_str(tz),
        "next_reminder_date": payload.next_reminder_date,
        "created_at": datetime.now(timezone.utc),
    }
    res = await db.career_activities.insert_one(doc)
    doc["_id"] = res.inserted_id
    return serialize_doc(doc)


@router.patch("/{item_id}")
async def update_career_activity(
    item_id: str,
    payload: CareerActivityUpdate,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(item_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid ID")
    existing = await db.career_activities.find_one({"_id": oid, "user_id": user_id})
    if not existing:
        raise HTTPException(status_code=404, detail="Activity not found")
    updates = payload.model_dump(exclude_none=True)
    if updates:
        await db.career_activities.update_one({"_id": oid}, {"$set": updates})
    return serialize_doc(await db.career_activities.find_one({"_id": oid}))


@router.delete("/{item_id}")
async def delete_career_activity(item_id: str, current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(item_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid ID")
    res = await db.career_activities.delete_one({"_id": oid, "user_id": user_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Activity not found")
    return {"deleted": True, "id": item_id}
