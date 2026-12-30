from __future__ import annotations

from datetime import datetime, timedelta, timezone

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.auth import get_current_user
from app.config import settings
from app.database import get_db
from app.schemas import FlashcardCreate, FlashcardGenerateRequest, FlashcardUpdate
from app.services.ai_flashcard_service import generate_flashcards_with_ai
from app.utils import parse_date, serialize_doc, serialize_list, today_str

router = APIRouter(prefix="/api/flashcards", tags=["flashcards"])


@router.get("")
async def list_flashcards(
    date: str | None = Query(default=None),
    revision_status: str | None = Query(default=None),
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    tz = (current_user.get("settings") or {}).get("timezone", "Asia/Kolkata")
    q: dict = {"user_id": user_id}
    if date:
        q["creation_date"] = date
    if revision_status:
        q["revision_status"] = revision_status
    rows = await db.flashcards.find(q).sort("creation_date", -1).to_list(length=500)

    # Weekly flashcard statistics
    today_d = parse_date(today_str(tz))
    week_start = (today_d - timedelta(days=today_d.weekday())).isoformat()
    week_end = (today_d - timedelta(days=today_d.weekday()) + timedelta(days=6)).isoformat()
    week_rows = await db.flashcards.find(
        {"user_id": user_id, "creation_date": {"$gte": week_start, "$lte": week_end}}
    ).to_list(length=200)
    pending_revisions = await db.flashcards.count_documents(
        {"user_id": user_id, "revision_status": "Pending"}
    )

    return {
        "items": serialize_list(rows),
        "ai_configured": bool((settings.GEMINI_API_KEY or "").strip()),
        "weekly_stats": {
            "week_start": week_start,
            "week_end": week_end,
            "entries_count": len(week_rows),
            "total_cards": sum(int(r.get("count", 0)) for r in week_rows),
            "days_logged": len({r.get("creation_date") for r in week_rows}),
            "pending_revisions": pending_revisions,
        },
    }


@router.get("/completed-topics")
async def list_completed_topics(current_user: dict = Depends(get_current_user)):
    """Return real completed topics from DSA, GenAI Testing, GATE, and Study Sessions for AI flashcard generation."""
    db = get_db()
    user_id = str(current_user["_id"])

    dsa_rows = await db.habits.find(
        {"user_id": user_id, "record_type": "dsa_problem", "solved": True}
    ).sort("created_at", -1).to_list(length=100)
    genai_rows = await db.habits.find(
        {"user_id": user_id, "record_type": "genai_topic"}
    ).sort("created_at", -1).to_list(length=100)
    gate_rows = await db.habits.find(
        {"user_id": user_id, "record_type": "gate_topic"}
    ).sort("created_at", -1).to_list(length=100)
    session_rows = await db.study_sessions.find(
        {"user_id": user_id, "completed": True}
    ).sort("created_at", -1).to_list(length=50)

    topics = []
    for d in dsa_rows:
        ctx_parts = [f"Platform: {d.get('platform', '')}", f"Difficulty: {d.get('difficulty', '')}"]
        if d.get("approach"):
            ctx_parts.append(f"Approach: {d['approach']}")
        if d.get("mistakes"):
            ctx_parts.append(f"Mistakes: {d['mistakes']}")
        topics.append({
            "source": "DSA",
            "subject": "DSA",
            "topic": f"{d.get('topic', '')}: {d.get('problem_name', '')}".strip(": "),
            "context": "\n".join(ctx_parts),
            "date": d.get("date", ""),
        })
    for g in genai_rows:
        ctx_parts = [f"Category: {g.get('category', '')}", f"Status: {g.get('completion_status', '')}"]
        if g.get("concepts_learned"):
            ctx_parts.append(f"Concepts: {g['concepts_learned']}")
        if g.get("practical_exercises"):
            ctx_parts.append(f"Exercises: {g['practical_exercises']}")
        if g.get("notes"):
            ctx_parts.append(f"Notes: {g['notes']}")
        topics.append({
            "source": "GenAI Testing",
            "subject": "GenAI Testing",
            "topic": g.get("topic", ""),
            "context": "\n".join(ctx_parts),
            "date": g.get("date", ""),
        })
    for gt in gate_rows:
        ctx_parts = [f"Subject: {gt.get('subject', '')}"]
        if gt.get("concepts_studied"):
            ctx_parts.append(f"Concepts: {gt['concepts_studied']}")
        topics.append({
            "source": "GATE 2027",
            "subject": f"GATE - {gt.get('subject', '')}",
            "topic": gt.get("topic", ""),
            "context": "\n".join(ctx_parts),
            "date": gt.get("date", ""),
        })
    for s in session_rows:
        if s.get("title"):
            topics.append({
                "source": "Study Session",
                "subject": s.get("category", "Study").upper(),
                "topic": s.get("title", ""),
                "context": s.get("notes", ""),
                "date": s.get("date", ""),
            })

    return {"topics": topics}


@router.post("/generate", status_code=status.HTTP_201_CREATED)
async def generate_flashcards(
    payload: FlashcardGenerateRequest,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    tz = (current_user.get("settings") or {}).get("timezone", "Asia/Kolkata")
    c_date = payload.creation_date or today_str(tz)

    try:
        cards = await generate_flashcards_with_ai(
            subject=payload.subject,
            topic=payload.topic,
            context=payload.context,
            count=payload.count,
            difficulty=payload.difficulty,
        )
    except RuntimeError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=502, detail=str(e))

    doc = {
        "user_id": user_id,
        "subject": payload.subject.strip(),
        "topic": payload.topic.strip(),
        "count": len(cards),
        "cards": cards,
        "ai_generated": True,
        "difficulty": payload.difficulty,
        "creation_date": c_date,
        "revision_status": "Pending",
        "notes": payload.context[:500] if payload.context else "",
        "created_at": datetime.now(timezone.utc),
    }
    res = await db.flashcards.insert_one(doc)
    doc["_id"] = res.inserted_id
    return serialize_doc(doc)


@router.patch("/{item_id}/cards/{card_index}")
async def toggle_card_mastered(
    item_id: str,
    card_index: int,
    mastered: bool = Query(...),
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(item_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid flashcard ID")
    doc = await db.flashcards.find_one({"_id": oid, "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Flashcard batch not found")
    cards = doc.get("cards") or []
    if card_index < 0 or card_index >= len(cards):
        raise HTTPException(status_code=404, detail="Card index out of range")
    cards[card_index]["mastered"] = mastered
    all_mastered = bool(cards) and all(c.get("mastered") for c in cards)
    update: dict = {"cards": cards}
    if all_mastered:
        update["revision_status"] = "Mastered"
    await db.flashcards.update_one({"_id": oid}, {"$set": update})
    return serialize_doc(await db.flashcards.find_one({"_id": oid}))


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_flashcard(
    payload: FlashcardCreate,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    tz = (current_user.get("settings") or {}).get("timezone", "Asia/Kolkata")
    c_date = payload.creation_date or today_str(tz)
    doc = {
        "user_id": user_id,
        "subject": payload.subject.strip(),
        "topic": payload.topic.strip(),
        "count": payload.count,
        "creation_date": c_date,
        "revision_status": payload.revision_status,
        "notes": payload.notes,
        "created_at": datetime.now(timezone.utc),
    }
    res = await db.flashcards.insert_one(doc)
    doc["_id"] = res.inserted_id
    # Do NOT auto-mark daily flashcard task completed per spec
    return serialize_doc(doc)


@router.patch("/{item_id}")
async def update_flashcard(
    item_id: str,
    payload: FlashcardUpdate,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(item_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid flashcard ID")
    existing = await db.flashcards.find_one({"_id": oid, "user_id": user_id})
    if not existing:
        raise HTTPException(status_code=404, detail="Flashcard record not found")
    updates = payload.model_dump(exclude_none=True)
    if updates:
        await db.flashcards.update_one({"_id": oid}, {"$set": updates})
    return serialize_doc(await db.flashcards.find_one({"_id": oid}))


@router.delete("/{item_id}")
async def delete_flashcard(item_id: str, current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(item_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid flashcard ID")
    res = await db.flashcards.delete_one({"_id": oid, "user_id": user_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Flashcard record not found")
    return {"deleted": True, "id": item_id}
