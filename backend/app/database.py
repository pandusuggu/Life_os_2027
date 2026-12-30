from __future__ import annotations

import logging
from typing import Any

from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from pymongo import ASCENDING, DESCENDING

from app.config import settings

logger = logging.getLogger("lifeos.db")

_client: Any = None
_db: AsyncIOMotorDatabase | None = None


def get_db() -> AsyncIOMotorDatabase:
    if _db is None:
        raise RuntimeError("Database has not been initialized.")
    return _db


def set_db(db: Any) -> None:
    """Used by tests to inject a mongomock-motor database instance."""
    global _db
    _db = db


async def connect_db() -> None:
    global _client, _db
    logger.info("Connecting to MongoDB at %s (db=%s)", settings.MONGO_URI.split("@")[-1], settings.DB_NAME)
    _client = AsyncIOMotorClient(settings.MONGO_URI, serverSelectionTimeoutMS=5000)
    _db = _client[settings.DB_NAME]
    await create_indexes(_db)


async def close_db() -> None:
    global _client, _db
    if _client is not None:
        _client.close()
        _client = None
    _db = None


async def create_indexes(db: Any) -> None:
    # 1. users
    await db.users.create_index([("email", ASCENDING)], unique=True)

    # 2. daily_tasks
    await db.daily_tasks.create_index([("user_id", ASCENDING), ("date", ASCENDING)])
    await db.daily_tasks.create_index(
        [("user_id", ASCENDING), ("date", ASCENDING), ("activity_key", ASCENDING)],
        unique=True,
        partialFilterExpression={"activity_key": {"$type": "string"}},
    )

    # 3. study_sessions
    await db.study_sessions.create_index([("user_id", ASCENDING), ("date", DESCENDING)])
    await db.study_sessions.create_index([("user_id", ASCENDING), ("category", ASCENDING)])

    # 4. habits (DSA / GenAI / GATE topic records & custom habits)
    await db.habits.create_index([("user_id", ASCENDING), ("record_type", ASCENDING), ("created_at", DESCENDING)])

    # 5. xp_transactions (unique per user+date+activity_key to prevent duplicate XP awards!)
    await db.xp_transactions.create_index(
        [("user_id", ASCENDING), ("date", ASCENDING), ("activity_key", ASCENDING)],
        unique=True,
    )
    await db.xp_transactions.create_index([("user_id", ASCENDING), ("date", DESCENDING)])

    # 6. achievements
    await db.achievements.create_index([("user_id", ASCENDING), ("code", ASCENDING)], unique=True)

    # 7. daily_summaries
    await db.daily_summaries.create_index([("user_id", ASCENDING), ("date", ASCENDING)], unique=True)

    # 8. flashcards
    await db.flashcards.create_index([("user_id", ASCENDING), ("creation_date", DESCENDING)])

    # 9. journal_entries
    await db.journal_entries.create_index([("user_id", ASCENDING), ("date", ASCENDING)], unique=True)

    # 10. gaming_sessions
    await db.gaming_sessions.create_index([("user_id", ASCENDING), ("date", DESCENDING)])

    # 11. entertainment_restrictions
    await db.entertainment_restrictions.create_index([("user_id", ASCENDING), ("type", ASCENDING)], unique=True)

    # 12. movie_collection
    await db.movie_collection.create_index([("user_id", ASCENDING), ("watched", ASCENDING)])
    await db.movie_collection.create_index([("user_id", ASCENDING), ("title", ASCENDING)])

    # 13. movie_selections (prevent duplicate active selection per weekend)
    await db.movie_selections.create_index([("user_id", ASCENDING), ("weekend_key", ASCENDING), ("status", ASCENDING)])

    # 14. career_activities
    await db.career_activities.create_index([("user_id", ASCENDING), ("platform", ASCENDING), ("date", DESCENDING)])

    # 15. streak_records
    await db.streak_records.create_index([("user_id", ASCENDING), ("key", ASCENDING)], unique=True)
