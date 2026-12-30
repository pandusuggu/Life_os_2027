from __future__ import annotations

from datetime import datetime, timezone

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.auth import get_current_user
from app.constants import DSA_TOPICS, GATE_SUBJECTS, GENAI_CATEGORIES
from app.database import get_db
from app.schemas import (
    DsaProblemCreate,
    DsaProblemUpdate,
    GateTopicCreate,
    GateTopicUpdate,
    GenAiTopicCreate,
    GenAiTopicUpdate,
    StudySessionManualCreate,
    StudySessionUpdate,
    StudyTimerStart,
)
from app.services.daily_service import ensure_daily_tasks, recompute_daily_summary, sync_task_completion
from app.services.gamification import evaluate_achievements, recalculate_streaks
from app.utils import serialize_doc, serialize_list, today_str

router = APIRouter(prefix="/api/study", tags=["study"])


@router.get("/metadata")
async def study_metadata():
    return {
        "dsa_topics": DSA_TOPICS,
        "genai_categories": GENAI_CATEGORIES,
        "gate_subjects": GATE_SUBJECTS,
    }


# ---------- Study Timer & Sessions ----------

@router.get("/sessions")
async def list_sessions(
    date: str | None = Query(default=None),
    category: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    q: dict = {"user_id": str(current_user["_id"])}
    if date:
        q["date"] = date
    if category:
        q["category"] = category
    rows = await db.study_sessions.find(q).sort("created_at", -1).to_list(length=limit)
    return {"sessions": serialize_list(rows)}


@router.get("/timer/active")
async def get_active_timer(current_user: dict = Depends(get_current_user)):
    db = get_db()
    active = await db.study_sessions.find_one(
        {"user_id": str(current_user["_id"]), "status": {"$in": ["running", "paused"]}}
    )
    return {"active": serialize_doc(active)}


@router.post("/timer/start", status_code=status.HTTP_201_CREATED)
async def start_timer(
    payload: StudyTimerStart,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    tz = (current_user.get("settings") or {}).get("timezone", "Asia/Kolkata")
    target_date = payload.date or today_str(tz)

    existing = await db.study_sessions.find_one(
        {"user_id": user_id, "status": {"$in": ["running", "paused"]}}
    )
    if existing:
        raise HTTPException(status_code=400, detail="Another study timer is already active. Stop it first.")

    now = datetime.now(timezone.utc)
    doc = {
        "user_id": user_id,
        "date": target_date,
        "category": payload.category,
        "session_slot": payload.session_slot,
        "title": payload.title.strip() or f"{payload.category.upper()} Study Session",
        "target_minutes": payload.target_minutes,
        "status": "running",
        "started_at": now,
        "last_resumed_at": now,
        "accumulated_seconds": 0,
        "duration_minutes": 0,
        "completed": False,
        "notes": "",
        "created_at": now,
    }
    res = await db.study_sessions.insert_one(doc)
    doc["_id"] = res.inserted_id
    return serialize_doc(doc)


@router.post("/timer/{session_id}/pause")
async def pause_timer(session_id: str, current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(session_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid session ID")

    sess = await db.study_sessions.find_one({"_id": oid, "user_id": user_id})
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    if sess.get("status") != "running":
        raise HTTPException(status_code=400, detail="Timer is not running")

    now = datetime.now(timezone.utc)
    last_resumed = sess.get("last_resumed_at") or now
    if last_resumed.tzinfo is None:
        last_resumed = last_resumed.replace(tzinfo=timezone.utc)
    elapsed = max(0, int((now - last_resumed).total_seconds()))
    total_sec = int(sess.get("accumulated_seconds", 0)) + elapsed

    await db.study_sessions.update_one(
        {"_id": oid},
        {"$set": {"status": "paused", "accumulated_seconds": total_sec, "last_resumed_at": None}},
    )
    updated = await db.study_sessions.find_one({"_id": oid})
    return serialize_doc(updated)


@router.post("/timer/{session_id}/resume")
async def resume_timer(session_id: str, current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(session_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid session ID")

    sess = await db.study_sessions.find_one({"_id": oid, "user_id": user_id})
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    if sess.get("status") != "paused":
        raise HTTPException(status_code=400, detail="Timer is not paused")

    await db.study_sessions.update_one(
        {"_id": oid},
        {"$set": {"status": "running", "last_resumed_at": datetime.now(timezone.utc)}},
    )
    updated = await db.study_sessions.find_one({"_id": oid})
    return serialize_doc(updated)


@router.post("/timer/{session_id}/stop")
async def stop_timer(
    session_id: str,
    mark_completed: bool = Query(default=True),
    notes: str = Query(default=""),
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(session_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid session ID")

    sess = await db.study_sessions.find_one({"_id": oid, "user_id": user_id})
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    if sess.get("status") not in ("running", "paused"):
        raise HTTPException(status_code=400, detail="Timer is already stopped")

    now = datetime.now(timezone.utc)
    total_sec = int(sess.get("accumulated_seconds", 0))
    if sess.get("status") == "running" and sess.get("last_resumed_at"):
        last_resumed = sess["last_resumed_at"]
        if last_resumed.tzinfo is None:
            last_resumed = last_resumed.replace(tzinfo=timezone.utc)
        total_sec += max(0, int((now - last_resumed).total_seconds()))

    duration_minutes = max(1, round(total_sec / 60)) if total_sec > 0 else 0
    # Only count properly completed sessions
    completed = bool(mark_completed and duration_minutes >= 1)

    await db.study_sessions.update_one(
        {"_id": oid},
        {
            "$set": {
                "status": "completed" if completed else "cancelled",
                "ended_at": now,
                "last_resumed_at": None,
                "accumulated_seconds": total_sec,
                "duration_minutes": duration_minutes,
                "completed": completed,
                "notes": notes or sess.get("notes", ""),
            }
        },
    )

    # Sync linked daily task slot if completed
    if completed and sess.get("session_slot"):
        await ensure_daily_tasks(current_user, sess["date"])
        linked_task = await db.daily_tasks.find_one(
            {"user_id": user_id, "date": sess["date"], "activity_key": sess["session_slot"]}
        )
        if linked_task and not linked_task.get("completed"):
            await sync_task_completion(current_user, linked_task, True)

    await recompute_daily_summary(current_user, sess["date"])
    user_settings = current_user.get("settings") or {}
    await recalculate_streaks(user_id, user_settings.get("timezone", "Asia/Kolkata"), user_settings.get("rest_days", []))
    await evaluate_achievements(user_id, user_settings.get("timezone", "Asia/Kolkata"))

    updated = await db.study_sessions.find_one({"_id": oid})
    return serialize_doc(updated)


@router.post("/sessions", status_code=status.HTTP_201_CREATED)
async def create_manual_session(
    payload: StudySessionManualCreate,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    now = datetime.now(timezone.utc)
    doc = {
        "user_id": user_id,
        "date": payload.date,
        "category": payload.category,
        "session_slot": payload.session_slot,
        "title": payload.title.strip() or f"{payload.category.upper()} Study Session",
        "target_minutes": payload.duration_minutes,
        "status": "completed" if payload.completed else "cancelled",
        "started_at": now,
        "ended_at": now,
        "accumulated_seconds": payload.duration_minutes * 60,
        "duration_minutes": payload.duration_minutes,
        "completed": payload.completed,
        "notes": payload.notes,
        "created_at": now,
    }
    res = await db.study_sessions.insert_one(doc)
    doc["_id"] = res.inserted_id

    if payload.completed and payload.session_slot:
        await ensure_daily_tasks(current_user, payload.date)
        linked_task = await db.daily_tasks.find_one(
            {"user_id": user_id, "date": payload.date, "activity_key": payload.session_slot}
        )
        if linked_task and not linked_task.get("completed"):
            await sync_task_completion(current_user, linked_task, True)

    await recompute_daily_summary(current_user, payload.date)
    user_settings = current_user.get("settings") or {}
    await recalculate_streaks(user_id, user_settings.get("timezone", "Asia/Kolkata"), user_settings.get("rest_days", []))
    await evaluate_achievements(user_id, user_settings.get("timezone", "Asia/Kolkata"))
    return serialize_doc(doc)


@router.patch("/sessions/{session_id}")
async def update_session(
    session_id: str,
    payload: StudySessionUpdate,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(session_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid session ID")

    sess = await db.study_sessions.find_one({"_id": oid, "user_id": user_id})
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")

    updates = payload.model_dump(exclude_none=True)
    if "duration_minutes" in updates:
        updates["accumulated_seconds"] = updates["duration_minutes"] * 60
    if "completed" in updates:
        updates["status"] = "completed" if updates["completed"] else "cancelled"

    if updates:
        await db.study_sessions.update_one({"_id": oid}, {"$set": updates})
    await recompute_daily_summary(current_user, sess["date"])
    user_settings = current_user.get("settings") or {}
    await recalculate_streaks(user_id, user_settings.get("timezone", "Asia/Kolkata"), user_settings.get("rest_days", []))
    await evaluate_achievements(user_id, user_settings.get("timezone", "Asia/Kolkata"))

    updated = await db.study_sessions.find_one({"_id": oid})
    return serialize_doc(updated)


@router.delete("/sessions/{session_id}")
async def delete_session(session_id: str, current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(session_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid session ID")

    sess = await db.study_sessions.find_one({"_id": oid, "user_id": user_id})
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")

    await db.study_sessions.delete_one({"_id": oid})
    await recompute_daily_summary(current_user, sess["date"])
    user_settings = current_user.get("settings") or {}
    await recalculate_streaks(user_id, user_settings.get("timezone", "Asia/Kolkata"), user_settings.get("rest_days", []))
    await evaluate_achievements(user_id, user_settings.get("timezone", "Asia/Kolkata"))
    return {"deleted": True, "id": session_id}


# ---------- DSA Tracker ----------

@router.get("/dsa")
async def list_dsa(current_user: dict = Depends(get_current_user)):
    db = get_db()
    rows = await db.habits.find(
        {"user_id": str(current_user["_id"]), "record_type": "dsa_problem"}
    ).sort("created_at", -1).to_list(length=1000)
    return {"items": serialize_list(rows)}


@router.post("/dsa", status_code=status.HTTP_201_CREATED)
async def create_dsa(payload: DsaProblemCreate, current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    tz = (current_user.get("settings") or {}).get("timezone", "Asia/Kolkata")
    doc = {
        "user_id": user_id,
        "record_type": "dsa_problem",
        "date": payload.date or today_str(tz),
        **payload.model_dump(exclude={"date"}),
        "created_at": datetime.now(timezone.utc),
    }
    res = await db.habits.insert_one(doc)
    doc["_id"] = res.inserted_id
    await evaluate_achievements(user_id, tz)
    return serialize_doc(doc)


@router.patch("/dsa/{item_id}")
async def update_dsa(item_id: str, payload: DsaProblemUpdate, current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(item_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid ID")
    existing = await db.habits.find_one({"_id": oid, "user_id": user_id, "record_type": "dsa_problem"})
    if not existing:
        raise HTTPException(status_code=404, detail="DSA problem not found")
    updates = payload.model_dump(exclude_none=True)
    if updates:
        await db.habits.update_one({"_id": oid}, {"$set": updates})
    tz = (current_user.get("settings") or {}).get("timezone", "Asia/Kolkata")
    await evaluate_achievements(user_id, tz)
    return serialize_doc(await db.habits.find_one({"_id": oid}))


@router.delete("/dsa/{item_id}")
async def delete_dsa(item_id: str, current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(item_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid ID")
    res = await db.habits.delete_one({"_id": oid, "user_id": user_id, "record_type": "dsa_problem"})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="DSA problem not found")
    return {"deleted": True, "id": item_id}


# ---------- GenAI Testing Tracker ----------

@router.get("/genai")
async def list_genai(current_user: dict = Depends(get_current_user)):
    db = get_db()
    rows = await db.habits.find(
        {"user_id": str(current_user["_id"]), "record_type": "genai_topic"}
    ).sort("created_at", -1).to_list(length=1000)
    return {"items": serialize_list(rows)}


@router.post("/genai", status_code=status.HTTP_201_CREATED)
async def create_genai(payload: GenAiTopicCreate, current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    tz = (current_user.get("settings") or {}).get("timezone", "Asia/Kolkata")
    doc = {
        "user_id": user_id,
        "record_type": "genai_topic",
        "date": payload.date or today_str(tz),
        **payload.model_dump(exclude={"date"}),
        "created_at": datetime.now(timezone.utc),
    }
    res = await db.habits.insert_one(doc)
    doc["_id"] = res.inserted_id
    return serialize_doc(doc)


@router.patch("/genai/{item_id}")
async def update_genai(item_id: str, payload: GenAiTopicUpdate, current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(item_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid ID")
    existing = await db.habits.find_one({"_id": oid, "user_id": user_id, "record_type": "genai_topic"})
    if not existing:
        raise HTTPException(status_code=404, detail="GenAI topic not found")
    updates = payload.model_dump(exclude_none=True)
    if updates:
        await db.habits.update_one({"_id": oid}, {"$set": updates})
    return serialize_doc(await db.habits.find_one({"_id": oid}))


@router.delete("/genai/{item_id}")
async def delete_genai(item_id: str, current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(item_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid ID")
    res = await db.habits.delete_one({"_id": oid, "user_id": user_id, "record_type": "genai_topic"})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="GenAI topic not found")
    return {"deleted": True, "id": item_id}


# ---------- GATE Tracker ----------

@router.get("/gate")
async def list_gate(current_user: dict = Depends(get_current_user)):
    db = get_db()
    rows = await db.habits.find(
        {"user_id": str(current_user["_id"]), "record_type": "gate_topic"}
    ).sort("created_at", -1).to_list(length=1000)
    return {"items": serialize_list(rows)}


@router.post("/gate", status_code=status.HTTP_201_CREATED)
async def create_gate(payload: GateTopicCreate, current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    tz = (current_user.get("settings") or {}).get("timezone", "Asia/Kolkata")
    doc = {
        "user_id": user_id,
        "record_type": "gate_topic",
        "date": payload.date or today_str(tz),
        **payload.model_dump(exclude={"date"}),
        "created_at": datetime.now(timezone.utc),
    }
    res = await db.habits.insert_one(doc)
    doc["_id"] = res.inserted_id
    return serialize_doc(doc)


@router.patch("/gate/{item_id}")
async def update_gate(item_id: str, payload: GateTopicUpdate, current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(item_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid ID")
    existing = await db.habits.find_one({"_id": oid, "user_id": user_id, "record_type": "gate_topic"})
    if not existing:
        raise HTTPException(status_code=404, detail="GATE topic not found")
    updates = payload.model_dump(exclude_none=True)
    if updates:
        await db.habits.update_one({"_id": oid}, {"$set": updates})
    return serialize_doc(await db.habits.find_one({"_id": oid}))


@router.delete("/gate/{item_id}")
async def delete_gate(item_id: str, current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(item_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid ID")
    res = await db.habits.delete_one({"_id": oid, "user_id": user_id, "record_type": "gate_topic"})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="GATE topic not found")
    return {"deleted": True, "id": item_id}
