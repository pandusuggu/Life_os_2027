from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from app.database import get_db
from app.utils import parse_date


def _intensity_for_pct(pct: float) -> int:
    if pct <= 0:
        return 0
    if pct <= 25:
        return 1
    if pct <= 50:
        return 2
    if pct <= 75:
        return 3
    return 4


async def build_heatmap(
    user_id: str,
    year: int = 2027,
    category: str = "all",
) -> dict[str, Any]:
    db = get_db()
    start_d = date(year, 1, 1)
    end_d = date(year, 12, 31)
    start_iso = start_d.isoformat()
    end_iso = end_d.isoformat()

    summaries = await db.daily_summaries.find(
        {"user_id": user_id, "date": {"$gte": start_iso, "$lte": end_iso}}
    ).to_list(length=400)
    summary_map = {s["date"]: s for s in summaries}

    days: list[dict[str, Any]] = []
    active_days = 0
    pct_sum = 0.0
    best_day: dict[str, Any] | None = None
    monthly_totals: dict[int, list[float]] = {m: [] for m in range(1, 13)}

    curr_streak = 0
    longest_streak = 0
    running_streak = 0

    cursor = start_d
    while cursor <= end_d:
        d_iso = cursor.isoformat()
        s = summary_map.get(d_iso)

        if s:
            if category == "all":
                completed = int(s.get("completed_tasks", 0))
                total = int(s.get("total_tasks", 0))
                pct = float(s.get("completion_pct", 0.0))
            elif category == "personal":
                # personal habits = habit + notes + career + entertainment
                cb = s.get("category_breakdown") or {}
                completed = sum((cb.get(c) or {}).get("completed", 0) for c in ("habit", "notes", "career", "entertainment"))
                total = sum((cb.get(c) or {}).get("total", 0) for c in ("habit", "notes", "career", "entertainment"))
                pct = round((completed / total) * 100, 1) if total > 0 else 0.0
            else:
                cb = s.get("category_breakdown") or {}
                bucket = cb.get(category) or {}
                completed = int(bucket.get("completed", 0))
                total = int(bucket.get("total", 0))
                pct = round((completed / total) * 100, 1) if total > 0 else 0.0

            xp = int(s.get("xp_earned", 0))
            study_sessions = int(s.get("study_sessions_completed", 0))
            study_minutes = int(s.get("study_minutes", 0))
        else:
            completed = 0
            total = 0
            pct = 0.0
            xp = 0
            study_sessions = 0
            study_minutes = 0

        intensity = _intensity_for_pct(pct)
        day_entry = {
            "date": d_iso,
            "weekday": cursor.weekday(),  # 0=Mon..6=Sun
            "month": cursor.month,
            "completion_pct": pct,
            "intensity": intensity,
            "xp_earned": xp,
            "completed_tasks": completed,
            "total_tasks": total,
            "study_sessions_completed": study_sessions,
            "study_hours": round(study_minutes / 60, 2),
        }
        days.append(day_entry)

        if pct > 0:
            active_days += 1
            pct_sum += pct
            running_streak += 1
            if running_streak > longest_streak:
                longest_streak = running_streak
            if best_day is None or (pct, xp) > (best_day["completion_pct"], best_day["xp_earned"]):
                best_day = day_entry
        else:
            running_streak = 0

        if s and total > 0:
            monthly_totals[cursor.month].append(pct)

        cursor += timedelta(days=1)

    # Compute current streak from the latest active day in the year up to today
    streak_rows = await db.streak_records.find({"user_id": user_id}).to_list(length=50)
    streak_map = {r["key"]: r for r in streak_rows}
    if category == "all":
        curr_streak = streak_map.get("daily_study", {}).get("current_streak", 0)
    elif category in streak_map:
        curr_streak = streak_map[category].get("current_streak", 0)
    elif category == "fitness":
        curr_streak = streak_map.get("exercise", {}).get("current_streak", 0)
    else:
        curr_streak = running_streak

    month_names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    monthly_comparison = [
        {
            "month": month_names[m - 1],
            "month_num": m,
            "avg_completion_pct": round(sum(monthly_totals[m]) / len(monthly_totals[m]), 1)
            if monthly_totals[m]
            else 0.0,
            "active_days": sum(1 for v in monthly_totals[m] if v > 0),
        }
        for m in range(1, 13)
    ]

    return {
        "year": year,
        "category": category,
        "days": days,
        "stats": {
            "total_active_days": active_days,
            "current_streak": curr_streak,
            "longest_streak": longest_streak,
            "average_completion_pct": round(pct_sum / active_days, 1) if active_days > 0 else 0.0,
            "best_day": best_day,
        },
        "monthly_comparison": monthly_comparison,
    }


async def build_analytics(
    user_id: str,
    start_date: str,
    end_date: str,
) -> dict[str, Any]:
    db = get_db()
    date_filter = {"$gte": start_date, "$lte": end_date}

    summaries = await db.daily_summaries.find({"user_id": user_id, "date": date_filter}).sort("date", 1).to_list(length=1000)
    tasks = await db.daily_tasks.find({"user_id": user_id, "date": date_filter}).to_list(length=10000)
    study_sessions = await db.study_sessions.find(
        {"user_id": user_id, "date": date_filter, "completed": True}
    ).to_list(length=5000)
    dsa_problems = await db.habits.find(
        {"user_id": user_id, "record_type": "dsa_problem", "date": date_filter}
    ).to_list(length=5000)
    genai_topics = await db.habits.find(
        {"user_id": user_id, "record_type": "genai_topic", "date": date_filter}
    ).to_list(length=5000)
    gate_topics = await db.habits.find(
        {"user_id": user_id, "record_type": "gate_topic", "date": date_filter}
    ).to_list(length=5000)
    gaming_sessions = await db.gaming_sessions.find(
        {"user_id": user_id, "date": date_filter}
    ).to_list(length=5000)
    movie_selections = await db.movie_selections.find(
        {"user_id": user_id, "status": "watched", "date_watched": date_filter}
    ).to_list(length=500)
    streak_rows = await db.streak_records.find({"user_id": user_id}).to_list(length=50)
    restriction = await db.entertainment_restrictions.find_one({"user_id": user_id, "type": "donghua"})

    # Daily productivity series
    daily_series = [
        {
            "date": s["date"],
            "xp_earned": int(s.get("xp_earned", 0)),
            "completion_pct": float(s.get("completion_pct", 0.0)),
            "completed_tasks": int(s.get("completed_tasks", 0)),
            "total_tasks": int(s.get("total_tasks", 0)),
            "study_hours": round(int(s.get("study_minutes", 0)) / 60, 2),
        }
        for s in summaries
    ]

    # Weekly comparison
    weekly_map: dict[str, dict[str, Any]] = {}
    for s in summaries:
        d = parse_date(s["date"])
        iso_y, iso_w, _ = d.isocalendar()
        wk = f"{iso_y}-W{iso_w:02d}"
        b = weekly_map.setdefault(wk, {"week": wk, "pct_sum": 0.0, "count": 0, "xp": 0, "study_min": 0})
        b["pct_sum"] += float(s.get("completion_pct", 0.0))
        b["count"] += 1
        b["xp"] += int(s.get("xp_earned", 0))
        b["study_min"] += int(s.get("study_minutes", 0))

    weekly_comparison = [
        {
            "week": v["week"],
            "avg_completion_pct": round(v["pct_sum"] / v["count"], 1) if v["count"] else 0.0,
            "total_xp": v["xp"],
            "study_hours": round(v["study_min"] / 60, 2),
        }
        for _, v in sorted(weekly_map.items())
    ]

    # Monthly comparison
    monthly_map: dict[str, dict[str, Any]] = {}
    for s in summaries:
        ym = s["date"][:7]
        b = monthly_map.setdefault(ym, {"month": ym, "pct_sum": 0.0, "count": 0, "xp": 0})
        b["pct_sum"] += float(s.get("completion_pct", 0.0))
        b["count"] += 1
        b["xp"] += int(s.get("xp_earned", 0))
    monthly_comparison = [
        {
            "month": v["month"],
            "avg_completion_pct": round(v["pct_sum"] / v["count"], 1) if v["count"] else 0.0,
            "total_xp": v["xp"],
        }
        for _, v in sorted(monthly_map.items())
    ]

    # Learning analytics
    study_dist_min: dict[str, int] = {"dsa": 0, "genai": 0, "gate": 0, "revision": 0}
    study_counts: dict[str, int] = {"dsa": 0, "genai": 0, "gate": 0, "revision": 0}
    for ss in study_sessions:
        cat = ss.get("category", "revision")
        study_dist_min[cat] = study_dist_min.get(cat, 0) + int(ss.get("duration_minutes", 0))
        study_counts[cat] = study_counts.get(cat, 0) + 1

    study_distribution = [
        {"category": k.upper(), "minutes": v, "hours": round(v / 60, 2), "sessions": study_counts.get(k, 0)}
        for k, v in study_dist_min.items()
    ]

    dsa_solved = sum(1 for p in dsa_problems if p.get("solved"))
    genai_completed = sum(1 for t in genai_topics if t.get("completion_status") == "Completed")
    gate_hours_from_topics = round(sum(int(t.get("time_spent_min", 0)) for t in gate_topics) / 60, 2)
    genai_hours_from_topics = round(sum(int(t.get("time_spent_min", 0)) for t in genai_topics) / 60, 2)

    # Habit consistency
    def habit_pct(keys: set[str]) -> float:
        relevant = [t for t in tasks if t.get("activity_key") in keys]
        if not relevant:
            return 0.0
        done = sum(1 for t in relevant if t.get("completed"))
        return round((done / len(relevant)) * 100, 1)

    habit_consistency = [
        {"habit": "Early Waking", "consistency": habit_pct({"wake_up"})},
        {"habit": "Meditation", "consistency": habit_pct({"meditation"})},
        {"habit": "Exercise", "consistency": habit_pct({"pushups", "plank"})},
        {"habit": "Flashcards", "consistency": habit_pct({"flashcards"})},
        {"habit": "Handwritten Notes", "consistency": habit_pct({"handwritten_notes"})},
    ]

    # Entertainment analytics
    gaming_by_week: dict[str, float] = {}
    gaming_by_month: dict[str, float] = {}
    for gs in gaming_sessions:
        d = parse_date(gs["date"])
        iso_y, iso_w, _ = d.isocalendar()
        wk = f"{iso_y}-W{iso_w:02d}"
        ym = gs["date"][:7]
        dur = float(gs.get("duration_minutes", 0))
        gaming_by_week[wk] = round(gaming_by_week.get(wk, 0.0) + dur, 1)
        gaming_by_month[ym] = round(gaming_by_month.get(ym, 0.0) + dur, 1)

    respected_dates = [
        d for d in (restriction.get("respected_dates", []) if restriction else [])
        if start_date <= d <= end_date
    ]
    total_range_days = (parse_date(end_date) - parse_date(start_date)).days + 1
    donghua_adherence = round((len(respected_dates) / total_range_days) * 100, 1) if total_range_days > 0 else 0.0

    longest_streak = max((r.get("longest_streak", 0) for r in streak_rows), default=0)
    avg_daily_prod = (
        round(sum(float(s.get("completion_pct", 0.0)) for s in summaries) / len(summaries), 1)
        if summaries
        else 0.0
    )

    return {
        "range": {"start_date": start_date, "end_date": end_date},
        "productivity": {
            "daily_series": daily_series,
            "weekly_comparison": weekly_comparison,
            "monthly_comparison": monthly_comparison,
            "longest_streak": longest_streak,
            "average_daily_productivity": avg_daily_prod,
            "total_xp": sum(int(s.get("xp_earned", 0)) for s in summaries),
            "active_days": sum(1 for s in summaries if s.get("completion_pct", 0) > 0),
        },
        "learning": {
            "dsa_sessions": study_counts.get("dsa", 0),
            "dsa_problems_solved": dsa_solved,
            "dsa_problems_total": len(dsa_problems),
            "genai_hours": max(round(study_dist_min.get("genai", 0) / 60, 2), genai_hours_from_topics),
            "genai_topics_completed": genai_completed,
            "gate_hours": max(round(study_dist_min.get("gate", 0) / 60, 2), gate_hours_from_topics),
            "study_distribution": study_distribution,
        },
        "habits": habit_consistency,
        "entertainment": {
            "weekly_gaming": [{"week": k, "minutes": v} for k, v in sorted(gaming_by_week.items())],
            "monthly_gaming": [{"month": k, "minutes": v} for k, v in sorted(gaming_by_month.items())],
            "total_gaming_minutes": round(sum(float(g.get("duration_minutes", 0)) for g in gaming_sessions), 1),
            "movie_nights_completed": len(movie_selections),
            "donghua_days_respected": len(respected_dates),
            "donghua_adherence_pct": donghua_adherence,
        },
    }
