from __future__ import annotations

import csv
import io
from datetime import datetime, timezone

from bson import ObjectId
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import StreamingResponse

from app.auth import get_current_user
from app.database import get_db
from app.schemas import MovieCreate, MovieSkipRequest, MovieUpdate, MovieWatchConfirm
from app.services.movie_poster_service import fetch_movie_poster
from app.services.movie_service import get_current_weekend_selection, pick_random_weekend_movie
from app.utils import serialize_doc, serialize_list, today_str, weekend_key

router = APIRouter(prefix="/api/movies", tags=["movies"])


# ---------- Collection CRUD ----------

@router.get("")
async def list_movies(
    search: str | None = Query(default=None),
    genre: str | None = Query(default=None),
    language: str | None = Query(default=None),
    watched: bool | None = Query(default=None),
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    q: dict = {"user_id": str(current_user["_id"])}
    if search:
        q["title"] = {"$regex": search, "$options": "i"}
    if genre:
        q["genre"] = {"$regex": f"^{genre}$", "$options": "i"}
    if language:
        q["language"] = {"$regex": f"^{language}$", "$options": "i"}
    if watched is not None:
        q["watched"] = watched

    rows = await db.movie_collection.find(q).sort("created_at", -1).to_list(length=5000)
    all_user_movies = await db.movie_collection.find({"user_id": str(current_user["_id"])}).to_list(length=5000)
    genres = sorted({m.get("genre", "") for m in all_user_movies if m.get("genre")})
    languages = sorted({m.get("language", "") for m in all_user_movies if m.get("language")})

    return {
        "movies": serialize_list(rows),
        "stats": {
            "total": len(all_user_movies),
            "unwatched": sum(1 for m in all_user_movies if not m.get("watched")),
            "watched": sum(1 for m in all_user_movies if m.get("watched")),
        },
        "filters": {
            "genres": genres,
            "languages": languages,
        },
    }


@router.get("/poster-preview")
async def preview_movie_poster(
    title: str = Query(..., min_length=1),
    release_year: int | None = Query(default=None),
    language: str | None = Query(default=None),
    current_user: dict = Depends(get_current_user),
):
    poster_url = await fetch_movie_poster(title, release_year, language)
    return {"poster_url": poster_url}


@router.post("", status_code=status.HTTP_201_CREATED)
async def add_movie(payload: MovieCreate, current_user: dict = Depends(get_current_user)):
    db = get_db()
    data = payload.model_dump()
    data["title"] = payload.title.strip()
    if not (data.get("poster_url") or "").strip():
        found_poster = await fetch_movie_poster(
            data["title"],
            data.get("release_year"),
            data.get("language"),
        )
        if found_poster:
            data["poster_url"] = found_poster
    doc = {
        "user_id": str(current_user["_id"]),
        **data,
        "created_at": datetime.now(timezone.utc),
    }
    res = await db.movie_collection.insert_one(doc)
    doc["_id"] = res.inserted_id
    return serialize_doc(doc)


@router.post("/{movie_id}/fetch-poster")
async def refresh_movie_poster(
    movie_id: str,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(movie_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid movie ID")
    existing = await db.movie_collection.find_one({"_id": oid, "user_id": user_id})
    if not existing:
        raise HTTPException(status_code=404, detail="Movie not found")

    poster_url = await fetch_movie_poster(
        existing.get("title", ""),
        existing.get("release_year"),
        existing.get("language"),
    )
    if not poster_url:
        raise HTTPException(status_code=404, detail="No matching movie poster found. Try pasting a poster URL manually.")

    await db.movie_collection.update_one({"_id": oid}, {"$set": {"poster_url": poster_url}})
    return serialize_doc(await db.movie_collection.find_one({"_id": oid}))


@router.patch("/{movie_id}")
async def update_movie(
    movie_id: str,
    payload: MovieUpdate,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(movie_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid movie ID")
    existing = await db.movie_collection.find_one({"_id": oid, "user_id": user_id})
    if not existing:
        raise HTTPException(status_code=404, detail="Movie not found")
    updates = payload.model_dump(exclude_none=True)
    if updates:
        await db.movie_collection.update_one({"_id": oid}, {"$set": updates})
    return serialize_doc(await db.movie_collection.find_one({"_id": oid}))


@router.delete("/{movie_id}")
async def delete_movie(movie_id: str, current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(movie_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid movie ID")
    res = await db.movie_collection.delete_one({"_id": oid, "user_id": user_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Movie not found")
    return {"deleted": True, "id": movie_id}


# ---------- CSV Import / Export ----------

@router.get("/export/csv")
async def export_movies_csv(current_user: dict = Depends(get_current_user)):
    db = get_db()
    rows = await db.movie_collection.find({"user_id": str(current_user["_id"])}).sort("title", 1).to_list(length=5000)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["title", "language", "genre", "release_year", "poster_url", "watched", "personal_rating", "date_watched"])
    for m in rows:
        writer.writerow([
            m.get("title", ""),
            m.get("language", ""),
            m.get("genre", ""),
            m.get("release_year", ""),
            m.get("poster_url", ""),
            str(bool(m.get("watched", False))).lower(),
            m.get("personal_rating", ""),
            m.get("date_watched", ""),
        ])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=lifeos_2027_movies.csv"},
    )


@router.post("/import/csv")
async def import_movies_csv(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    content = await file.read()
    try:
        text = content.decode("utf-8-sig")
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid UTF-8 CSV file")

    reader = csv.DictReader(io.StringIO(text))
    imported = 0
    now = datetime.now(timezone.utc)
    for row in reader:
        title = (row.get("title") or row.get("Title") or "").strip()
        if not title:
            continue
        ry_raw = (row.get("release_year") or row.get("year") or "").strip()
        try:
            release_year = int(ry_raw) if ry_raw else None
        except ValueError:
            release_year = None
        rating_raw = (row.get("personal_rating") or row.get("rating") or "").strip()
        try:
            rating = float(rating_raw) if rating_raw else None
        except ValueError:
            rating = None
        watched_raw = (row.get("watched") or "").strip().lower()
        watched = watched_raw in ("true", "1", "yes")
        doc = {
            "user_id": user_id,
            "title": title,
            "language": (row.get("language") or "English").strip(),
            "genre": (row.get("genre") or "Drama").strip(),
            "release_year": release_year,
            "poster_url": (row.get("poster_url") or "").strip(),
            "watched": watched,
            "personal_rating": rating,
            "date_watched": (row.get("date_watched") or "").strip() or None,
            "created_at": now,
        }
        await db.movie_collection.insert_one(doc)
        imported += 1

    return {"imported": imported}


# ---------- Random Weekend Movie Picker ----------

@router.get("/picker/current")
async def get_picker_status(current_user: dict = Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    tz = (current_user.get("settings") or {}).get("timezone", "Asia/Kolkata")
    t_str = today_str(tz)
    wk = weekend_key(t_str)

    current_selection = await get_current_weekend_selection(user_id, t_str)
    unwatched_count = await db.movie_collection.count_documents({"user_id": user_id, "watched": False})
    history = await db.movie_selections.find({"user_id": user_id}).sort("selected_at", -1).to_list(length=200)

    return {
        "weekend_key": wk,
        "current_selection": current_selection,
        "unwatched_count": unwatched_count,
        "empty_message": (
            "Your movie collection is empty or all movies have been watched. Add more movies to continue."
            if unwatched_count == 0 and not current_selection
            else None
        ),
        "history": serialize_list(history),
    }


@router.post("/picker/select")
async def select_weekend_movie(current_user: dict = Depends(get_current_user)):
    user_id = str(current_user["_id"])
    tz = (current_user.get("settings") or {}).get("timezone", "Asia/Kolkata")
    try:
        selection = await pick_random_weekend_movie(user_id, today_str(tz))
        return {"selection": selection}
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=409, detail=str(e))


@router.post("/picker/{selection_id}/watch")
async def mark_selection_watched(
    selection_id: str,
    payload: MovieWatchConfirm,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    tz = (current_user.get("settings") or {}).get("timezone", "Asia/Kolkata")
    try:
        oid = ObjectId(selection_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid selection ID")
    sel = await db.movie_selections.find_one({"_id": oid, "user_id": user_id})
    if not sel:
        raise HTTPException(status_code=404, detail="Selection not found")

    date_watched = payload.date_watched or today_str(tz)
    await db.movie_selections.update_one(
        {"_id": oid},
        {
            "$set": {
                "status": "watched",
                "date_watched": date_watched,
                "personal_rating": payload.personal_rating,
            }
        },
    )
    # Mark movie in personal collection as watched
    try:
        m_oid = ObjectId(sel["movie_id"])
        await db.movie_collection.update_one(
            {"_id": m_oid, "user_id": user_id},
            {
                "$set": {
                    "watched": True,
                    "date_watched": date_watched,
                    "personal_rating": payload.personal_rating,
                }
            },
        )
    except Exception:
        pass
    return {"selection": serialize_doc(await db.movie_selections.find_one({"_id": oid}))}


@router.post("/picker/{selection_id}/skip")
async def skip_selection(
    selection_id: str,
    payload: MovieSkipRequest,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    try:
        oid = ObjectId(selection_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid selection ID")
    sel = await db.movie_selections.find_one({"_id": oid, "user_id": user_id})
    if not sel:
        raise HTTPException(status_code=404, detail="Selection not found")

    await db.movie_selections.update_one(
        {"_id": oid},
        {"$set": {"status": "skipped", "skip_reason": payload.reason or "Skipped by user"}},
    )
    return {"selection": serialize_doc(await db.movie_selections.find_one({"_id": oid}))}
