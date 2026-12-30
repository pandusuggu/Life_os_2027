from __future__ import annotations

import secrets
from datetime import datetime, timezone
from typing import Any

from app.database import get_db
from app.utils import serialize_doc, weekend_dates_for_key, weekend_key


async def get_current_weekend_selection(user_id: str, date_str: str) -> dict[str, Any] | None:
    db = get_db()
    wk = weekend_key(date_str)
    # Active (locked or watched) selection for this weekend
    sel = await db.movie_selections.find_one(
        {"user_id": user_id, "weekend_key": wk, "status": {"$in": ["selected", "watched"]}}
    )
    return serialize_doc(sel)


async def pick_random_weekend_movie(user_id: str, date_str: str) -> dict[str, Any]:
    """Randomly pick one unwatched movie exclusively from the user's collection and lock it for the weekend."""
    db = get_db()
    wk = weekend_key(date_str)

    # Check if already selected/locked for this weekend
    existing = await db.movie_selections.find_one(
        {"user_id": user_id, "weekend_key": wk, "status": {"$in": ["selected", "watched"]}}
    )
    if existing:
        raise ValueError("A movie has already been selected for this weekend. Mark it as watched or skip it first.")

    # Retrieve all unwatched movies in user's personal collection
    eligible = await db.movie_collection.find({"user_id": user_id, "watched": False}).to_list(length=5000)
    if not eligible:
        raise LookupError("Your movie collection is empty or all movies have been watched. Add more movies to continue.")

    chosen = secrets.choice(eligible)
    sat_iso, sun_iso = weekend_dates_for_key(wk)

    selection_doc = {
        "user_id": user_id,
        "weekend_key": wk,
        "weekend_start": sat_iso,
        "weekend_end": sun_iso,
        "movie_id": str(chosen["_id"]),
        "movie_snapshot": {
            "title": chosen.get("title", ""),
            "language": chosen.get("language", ""),
            "genre": chosen.get("genre", ""),
            "release_year": chosen.get("release_year"),
            "poster_url": chosen.get("poster_url", ""),
        },
        "status": "selected",  # selected | watched | skipped
        "selected_at": datetime.now(timezone.utc),
        "date_watched": None,
        "personal_rating": None,
        "skip_reason": None,
    }
    res = await db.movie_selections.insert_one(selection_doc)
    selection_doc["_id"] = res.inserted_id
    return serialize_doc(selection_doc)  # type: ignore[return-value]
