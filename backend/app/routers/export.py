from __future__ import annotations

import csv
import io

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from app.auth import get_current_user
from app.database import get_db

router = APIRouter(prefix="/api/export", tags=["export"])


def _csv_response(headers: list[str], rows: list[list], filename: str) -> StreamingResponse:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(headers)
    w.writerows(rows)
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


@router.get("/daily-summaries")
async def export_daily_summaries(current_user: dict = Depends(get_current_user)):
    db = get_db()
    docs = await db.daily_summaries.find({"user_id": str(current_user["_id"])}).sort("date", 1).to_list(length=5000)
    rows = [
        [
            d.get("date", ""),
            d.get("completed_tasks", 0),
            d.get("total_tasks", 0),
            d.get("completion_pct", 0),
            d.get("xp_earned", 0),
            d.get("study_sessions_completed", 0),
            d.get("study_minutes", 0),
        ]
        for d in docs
    ]
    return _csv_response(
        ["date", "completed_tasks", "total_tasks", "completion_pct", "xp_earned", "study_sessions_completed", "study_minutes"],
        rows,
        "lifeos_2027_daily_summaries.csv",
    )


@router.get("/study-sessions")
async def export_study_sessions(current_user: dict = Depends(get_current_user)):
    db = get_db()
    docs = await db.study_sessions.find({"user_id": str(current_user["_id"])}).sort("date", -1).to_list(length=5000)
    rows = [
        [
            d.get("date", ""),
            d.get("category", ""),
            d.get("title", ""),
            d.get("duration_minutes", 0),
            d.get("completed", False),
            d.get("notes", ""),
        ]
        for d in docs
    ]
    return _csv_response(
        ["date", "category", "title", "duration_minutes", "completed", "notes"],
        rows,
        "lifeos_2027_study_sessions.csv",
    )


@router.get("/xp-transactions")
async def export_xp_transactions(current_user: dict = Depends(get_current_user)):
    db = get_db()
    docs = await db.xp_transactions.find({"user_id": str(current_user["_id"])}).sort("date", -1).to_list(length=10000)
    rows = [
        [
            d.get("date", ""),
            d.get("activity_key", ""),
            d.get("category", ""),
            d.get("amount", 0),
            d.get("description", ""),
        ]
        for d in docs
    ]
    return _csv_response(
        ["date", "activity_key", "category", "amount", "description"],
        rows,
        "lifeos_2027_xp_transactions.csv",
    )


@router.get("/gaming-sessions")
async def export_gaming_sessions(current_user: dict = Depends(get_current_user)):
    db = get_db()
    docs = await db.gaming_sessions.find({"user_id": str(current_user["_id"])}).sort("date", -1).to_list(length=5000)
    rows = [
        [
            d.get("date", ""),
            d.get("game", ""),
            d.get("duration_minutes", 0),
            d.get("status", ""),
            d.get("notes", ""),
        ]
        for d in docs
    ]
    return _csv_response(
        ["date", "game", "duration_minutes", "status", "notes"],
        rows,
        "lifeos_2027_gaming_sessions.csv",
    )
