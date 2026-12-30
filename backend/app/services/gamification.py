from __future__ import annotations

from datetime import datetime, date, timedelta, timezone
from typing import Any

from pymongo.errors import DuplicateKeyError

from app.constants import (
    ACHIEVEMENT_DEFINITIONS,
    DEFAULT_XP_ALLOCATION,
    MAX_DAILY_XP,
    STREAK_KEYS,
    XP_PER_LEVEL,
)
from app.database import get_db
from app.utils import parse_date, today_str


def compute_level_info(total_xp: int) -> dict[str, Any]:
    total_xp = max(0, int(total_xp))
    level = (total_xp // XP_PER_LEVEL) + 1
    xp_in_level = total_xp % XP_PER_LEVEL
    xp_to_next = XP_PER_LEVEL - xp_in_level
    progress_pct = round((xp_in_level / XP_PER_LEVEL) * 100, 1)
    return {
        "level": level,
        "total_xp": total_xp,
        "xp_in_level": xp_in_level,
        "xp_to_next_level": xp_to_next,
        "level_min_xp": (level - 1) * XP_PER_LEVEL,
        "level_max_xp": level * XP_PER_LEVEL - 1,
        "progress_pct": progress_pct,
    }


def get_xp_amount(user: dict[str, Any], activity_key: str, default: int = 0) -> int:
    alloc = (user.get("settings") or {}).get("xp_allocation") or DEFAULT_XP_ALLOCATION
    return int(alloc.get(activity_key, DEFAULT_XP_ALLOCATION.get(activity_key, default)))


async def award_xp(
    user_id: str,
    date_str: str,
    activity_key: str,
    amount: int,
    description: str,
    category: str = "general",
) -> bool:
    """Award XP idempotently: returns True if newly awarded, False if already awarded for (user, date, activity_key)."""
    if amount <= 0:
        return False
    db = get_db()
    existing = await db.xp_transactions.find_one(
        {"user_id": user_id, "date": date_str, "activity_key": activity_key}
    )
    if existing:
        return False
    current_daily = await get_daily_xp(user_id, date_str)
    award_amount = min(int(amount), max(0, MAX_DAILY_XP - current_daily))
    if award_amount <= 0:
        return False
    doc = {
        "user_id": user_id,
        "date": date_str,
        "activity_key": activity_key,
        "amount": award_amount,
        "description": description,
        "category": category,
        "created_at": datetime.now(timezone.utc),
    }
    try:
        await db.xp_transactions.insert_one(doc)
        return True
    except DuplicateKeyError:
        return False


async def revoke_xp(user_id: str, date_str: str, activity_key: str) -> bool:
    db = get_db()
    res = await db.xp_transactions.delete_one(
        {"user_id": user_id, "date": date_str, "activity_key": activity_key}
    )
    return res.deleted_count > 0


async def get_total_xp(user_id: str) -> int:
    db = get_db()
    pipeline = [
        {"$match": {"user_id": user_id}},
        {"$group": {"_id": None, "total": {"$sum": "$amount"}}},
    ]
    rows = await db.xp_transactions.aggregate(pipeline).to_list(length=1)
    return int(rows[0]["total"]) if rows else 0


async def get_daily_xp(user_id: str, date_str: str) -> int:
    db = get_db()
    pipeline = [
        {"$match": {"user_id": user_id, "date": date_str}},
        {"$group": {"_id": None, "total": {"$sum": "$amount"}}},
    ]
    rows = await db.xp_transactions.aggregate(pipeline).to_list(length=1)
    return int(rows[0]["total"]) if rows else 0


def _compute_streak_stats(
    active_dates: set[str],
    reference_date_str: str,
    rest_days: set[str],
) -> dict[str, Any]:
    if not active_dates:
        return {
            "current_streak": 0,
            "longest_streak": 0,
            "missed_days": 0,
            "monthly_consistency": 0.0,
            "total_active_days": 0,
            "last_active_date": None,
        }

    sorted_dates = sorted(parse_date(d) for d in active_dates)
    ref_date = parse_date(reference_date_str)

    # Longest streak (rest days don't break streak)
    longest = 0
    curr = 0
    prev: date | None = None
    for d in sorted_dates:
        if prev is None:
            curr = 1
        else:
            gap = (d - prev).days
            if gap == 1:
                curr += 1
            elif gap > 1:
                all_rest = True
                for offset in range(1, gap):
                    mid = prev + timedelta(days=offset)
                    if mid.strftime("%A") not in rest_days:
                        all_rest = False
                        break
                curr = curr + 1 if all_rest else 1
        if curr > longest:
            longest = curr
        prev = d

    # Current streak ending at ref_date (or yesterday if today isn't completed yet)
    current = 0
    cursor = ref_date
    # Allow today to be pending without breaking yesterday's streak
    if cursor.isoformat() not in active_dates:
        cursor = ref_date - timedelta(days=1)

    safety = 0
    while safety < 800:
        safety += 1
        c_iso = cursor.isoformat()
        if c_iso in active_dates:
            current += 1
            cursor -= timedelta(days=1)
        elif cursor.strftime("%A") in rest_days and cursor >= sorted_dates[0]:
            cursor -= timedelta(days=1)
        else:
            break

    # Monthly consistency for the reference date's month up to ref_date
    month_start = ref_date.replace(day=1)
    days_elapsed = (ref_date - month_start).days + 1
    non_rest_days = 0
    month_hits = 0
    for i in range(days_elapsed):
        d = month_start + timedelta(days=i)
        is_rest = d.strftime("%A") in rest_days
        if not is_rest:
            non_rest_days += 1
            if d.isoformat() in active_dates:
                month_hits += 1
    monthly_consistency = round((month_hits / non_rest_days) * 100, 1) if non_rest_days > 0 else 0.0

    # Missed days from first active date to ref_date (excluding rest days)
    first_d = sorted_dates[0]
    missed = 0
    if first_d <= ref_date:
        total_span = (ref_date - first_d).days + 1
        for i in range(total_span):
            d = first_d + timedelta(days=i)
            if d.strftime("%A") not in rest_days and d.isoformat() not in active_dates:
                missed += 1

    return {
        "current_streak": current,
        "longest_streak": longest,
        "missed_days": missed,
        "monthly_consistency": monthly_consistency,
        "total_active_days": len(active_dates),
        "last_active_date": sorted_dates[-1].isoformat(),
    }


async def recalculate_streaks(user_id: str, tz_name: str = "Asia/Kolkata", rest_days_list: list[str] | None = None) -> list[dict[str, Any]]:
    db = get_db()
    ref_date_str = today_str(tz_name)
    rest_days = set(rest_days_list or [])

    # Fetch completed daily tasks
    tasks = await db.daily_tasks.find({"user_id": user_id, "completed": True}).to_list(length=50000)
    by_key: dict[str, set[str]] = {k: set() for k, _ in STREAK_KEYS}

    study_slots_by_date: dict[str, set[str]] = {}
    exercise_by_date: dict[str, set[str]] = {}

    for t in tasks:
        d = t.get("date")
        ak = t.get("activity_key")
        if not d:
            continue
        if ak == "wake_up":
            by_key["wake_up"].add(d)
        elif ak == "meditation":
            by_key["meditation"].add(d)
        elif ak in ("pushups", "plank"):
            exercise_by_date.setdefault(d, set()).add(ak)
        elif ak == "dsa_session":
            by_key["dsa"].add(d)
            study_slots_by_date.setdefault(d, set()).add(ak)
        elif ak in ("genai_session_1", "genai_session_2"):
            by_key["genai"].add(d)
            study_slots_by_date.setdefault(d, set()).add(ak)
        elif ak == "gate_session":
            by_key["gate"].add(d)
            study_slots_by_date.setdefault(d, set()).add(ak)
        elif ak == "optional_session":
            study_slots_by_date.setdefault(d, set()).add(ak)
        elif ak == "flashcards":
            by_key["flashcards"].add(d)
        elif ak == "entertainment_restriction":
            by_key["donghua_restriction"].add(d)

    # Exercise streak requires either pushups or plank (both preferred; mark active when any completed)
    for d, parts in exercise_by_date.items():
        if parts:
            by_key["exercise"].add(d)

    # Daily study completion streak: at least 1 mandatory study session completed
    # (or if we want strict: >= 4; let's count active study day when >= 1 completed mandatory session,
    # while checking full completion % on dashboard/heatmap)
    for d, slots in study_slots_by_date.items():
        if len(slots) >= 4:
            by_key["daily_study"].add(d)

    # Also include logged study_sessions completed
    sessions = await db.study_sessions.find({"user_id": user_id, "completed": True}).to_list(length=50000)
    for s in sessions:
        d = s.get("date")
        cat = s.get("category")
        if d and cat in ("dsa", "genai", "gate"):
            by_key[cat].add(d)

    # Also include donghua check-ins
    restriction = await db.entertainment_restrictions.find_one({"user_id": user_id, "type": "donghua"})
    if restriction:
        for d in restriction.get("respected_dates", []):
            by_key["donghua_restriction"].add(d)

    results = []
    now = datetime.now(timezone.utc)
    for key, label in STREAK_KEYS:
        stats = _compute_streak_stats(by_key[key], ref_date_str, rest_days)
        doc = {
            "user_id": user_id,
            "key": key,
            "label": label,
            **stats,
            "updated_at": now,
        }
        await db.streak_records.update_one(
            {"user_id": user_id, "key": key},
            {"$set": doc},
            upsert=True,
        )
        results.append(doc)
    return results


async def evaluate_achievements(user_id: str, tz_name: str = "Asia/Kolkata") -> list[dict[str, Any]]:
    db = get_db()

    # Gather real stats from MongoDB
    summaries = await db.daily_summaries.find({"user_id": user_id}).to_list(length=5000)
    streaks = await db.streak_records.find({"user_id": user_id}).to_list(length=50)
    streak_map = {s["key"]: s for s in streaks}

    dsa_solved_count = await db.habits.count_documents(
        {"user_id": user_id, "record_type": "dsa_problem", "solved": True}
    )
    genai_sessions_count = await db.study_sessions.count_documents(
        {"user_id": user_id, "category": "genai", "completed": True}
    )
    # Also count completed genai daily tasks if not logged as separate timer sessions
    genai_task_count = await db.daily_tasks.count_documents(
        {"user_id": user_id, "activity_key": {"$in": ["genai_session_1", "genai_session_2"]}, "completed": True}
    )
    genai_effective = max(genai_sessions_count, genai_task_count)

    total_study_sessions = await db.study_sessions.count_documents(
        {"user_id": user_id, "completed": True}
    )
    study_task_count = await db.daily_tasks.count_documents(
        {"user_id": user_id, "group": "study", "completed": True}
    )
    total_study_effective = max(total_study_sessions, study_task_count)

    meditation_days = await db.daily_tasks.count_documents(
        {"user_id": user_id, "activity_key": "meditation", "completed": True}
    )

    productive_days = sum(1 for s in summaries if s.get("completion_pct", 0) >= 50)
    study_streak_best = max(
        (streak_map.get("daily_study", {}).get("longest_streak", 0)),
        (streak_map.get("dsa", {}).get("longest_streak", 0)),
    )
    donghua_best = streak_map.get("donghua_restriction", {}).get("longest_streak", 0)

    # Check monthly 90% consistency across any completed or current month with >= 10 active records
    monthly_buckets: dict[str, list[float]] = {}
    for s in summaries:
        d = s.get("date", "")
        if len(d) >= 7:
            monthly_buckets.setdefault(d[:7], []).append(float(s.get("completion_pct", 0)))
    best_monthly_avg = 0.0
    for ym, vals in monthly_buckets.items():
        if len(vals) >= 15:
            avg = sum(vals) / len(vals)
            if avg > best_monthly_avg:
                best_monthly_avg = avg

    progress_map = {
        "first_productive_day": min(productive_days, 1),
        "streak_7_days": study_streak_best,
        "streak_30_days": study_streak_best,
        "dsa_100_solved": dsa_solved_count,
        "genai_50_sessions": genai_effective,
        "study_100_sessions": total_study_effective,
        "meditation_30_days": meditation_days,
        "monthly_90_consistency": round(best_monthly_avg, 1),
        "donghua_30_days": donghua_best,
    }

    existing_docs = await db.achievements.find({"user_id": user_id}).to_list(length=100)
    existing_map = {e["code"]: e for e in existing_docs}

    now_iso = today_str(tz_name)
    out = []
    for defn in ACHIEVEMENT_DEFINITIONS:
        code = defn["code"]
        target = defn["target"]
        progress = progress_map.get(code, 0)
        existing = existing_map.get(code)
        unlocked = bool(existing and existing.get("unlocked")) or (progress >= target)
        unlocked_at = existing.get("unlocked_at") if existing and existing.get("unlocked_at") else (now_iso if unlocked else None)

        doc = {
            "user_id": user_id,
            "code": code,
            "title": defn["title"],
            "description": defn["description"],
            "icon": defn["icon"],
            "category": defn["category"],
            "target": target,
            "progress": progress,
            "unlocked": unlocked,
            "unlocked_at": unlocked_at,
        }
        await db.achievements.update_one(
            {"user_id": user_id, "code": code},
            {"$set": doc},
            upsert=True,
        )
        out.append(doc)
    return out
