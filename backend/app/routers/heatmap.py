from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.auth import get_current_user
from app.database import get_db
from app.services.analytics_service import build_heatmap
from app.utils import serialize_doc, serialize_list

router = APIRouter(prefix="/api/heatmap", tags=["heatmap"])


@router.get("")
async def get_heatmap(
    year: int = Query(default=2027, ge=2025, le=2030),
    category: str = Query(default="all"),
    current_user: dict = Depends(get_current_user),
):
    return await build_heatmap(str(current_user["_id"]), year=year, category=category)


@router.get("/day/{date_str}")
async def get_day_detail(date_str: str, current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    summary = await db.daily_summaries.find_one({"user_id": user_id, "date": date_str})
    tasks = await db.daily_tasks.find({"user_id": user_id, "date": date_str}).sort("order", 1).to_list(length=100)
    sessions = await db.study_sessions.find({"user_id": user_id, "date": date_str}).to_list(length=100)
    journal = await db.journal_entries.find_one({"user_id": user_id, "date": date_str})
    flashcards = await db.flashcards.find({"user_id": user_id, "creation_date": date_str}).to_list(length=50)
    return {
        "date": date_str,
        "summary": serialize_doc(summary),
        "tasks": serialize_list(tasks),
        "study_sessions": serialize_list(sessions),
        "journal": serialize_doc(journal),
        "flashcards": serialize_list(flashcards),
    }
