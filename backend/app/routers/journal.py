from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query

from app.auth import get_current_user
from app.database import get_db
from app.schemas import JournalEntryUpsert
from app.services.daily_service import ensure_daily_tasks, sync_task_completion
from app.utils import serialize_doc, serialize_list

router = APIRouter(prefix="/api/journal", tags=["journal"])


@router.get("")
async def list_journal_entries(
    month: str | None = Query(default=None),  # YYYY-MM
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    q: dict = {"user_id": str(current_user["_id"])}
    if month:
        q["date"] = {"$regex": f"^{month}"}
    rows = await db.journal_entries.find(q).sort("date", -1).to_list(length=400)
    return {"entries": serialize_list(rows)}


@router.get("/{date_str}")
async def get_journal_entry(date_str: str, current_user: dict = Depends(get_current_user)):
    db = get_db()
    entry = await db.journal_entries.find_one({"user_id": str(current_user["_id"]), "date": date_str})
    return {"entry": serialize_doc(entry)}


@router.put("")
async def upsert_journal_entry(
    payload: JournalEntryUpsert,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    doc = {
        "user_id": user_id,
        "date": payload.date,
        "tasks_completed": payload.tasks_completed,
        "concepts_learned": payload.concepts_learned,
        "problems_encountered": payload.problems_encountered,
        "mistakes_made": payload.mistakes_made,
        "tomorrow_priorities": payload.tomorrow_priorities,
        "personal_reflection": payload.personal_reflection,
        "physical_notebook_updated": payload.physical_notebook_updated,
        "updated_at": datetime.now(timezone.utc),
    }
    await db.journal_entries.update_one(
        {"user_id": user_id, "date": payload.date},
        {"$set": doc},
        upsert=True,
    )

    # Sync the handwritten sticky notes daily task if checkbox checked/unchecked
    await ensure_daily_tasks(current_user, payload.date)
    notes_task = await db.daily_tasks.find_one(
        {"user_id": user_id, "date": payload.date, "activity_key": "handwritten_notes"}
    )
    if notes_task and bool(notes_task.get("completed")) != bool(payload.physical_notebook_updated):
        await sync_task_completion(current_user, notes_task, bool(payload.physical_notebook_updated))

    saved = await db.journal_entries.find_one({"user_id": user_id, "date": payload.date})
    return {"entry": serialize_doc(saved)}
