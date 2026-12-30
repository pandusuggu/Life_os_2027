from __future__ import annotations

from datetime import datetime, date, timedelta
from zoneinfo import ZoneInfo
from typing import Any

from bson import ObjectId


def get_tz(tz_name: str = "Asia/Kolkata") -> ZoneInfo:
    try:
        return ZoneInfo(tz_name)
    except Exception:
        return ZoneInfo("Asia/Kolkata")


def now_local(tz_name: str = "Asia/Kolkata") -> datetime:
    return datetime.now(get_tz(tz_name))


def today_str(tz_name: str = "Asia/Kolkata") -> str:
    return now_local(tz_name).date().isoformat()


def parse_date(date_str: str) -> date:
    return date.fromisoformat(date_str)


def is_weekend(date_str: str) -> bool:
    d = parse_date(date_str)
    return d.weekday() >= 5  # Saturday=5, Sunday=6


def weekend_key(date_str: str) -> str:
    """Return a stable weekend identifier (ISO year + week number, e.g. '2027-W01')
    so one movie can be picked per Monday-Sunday week."""
    d = parse_date(date_str)
    iso_year, iso_week, _ = d.isocalendar()
    return f"{iso_year}-W{iso_week:02d}"


def weekend_dates_for_key(w_key: str) -> tuple[str, str]:
    year_str, week_str = w_key.split("-W")
    sat = date.fromisocalendar(int(year_str), int(week_str), 6)
    sun = sat + timedelta(days=1)
    return sat.isoformat(), sun.isoformat()


def next_movie_night(date_str: str, preferred_day: str = "Saturday") -> str:
    d = parse_date(date_str)
    target_wd = 5 if preferred_day.lower() == "saturday" else 6
    days_ahead = (target_wd - d.weekday()) % 7
    return (d + timedelta(days=days_ahead)).isoformat()


def serialize_doc(doc: dict[str, Any] | None) -> dict[str, Any] | None:
    if doc is None:
        return None
    out: dict[str, Any] = {}
    for k, v in doc.items():
        if k == "_id":
            out["id"] = str(v)
        elif isinstance(v, ObjectId):
            out[k] = str(v)
        elif isinstance(v, datetime):
            out[k] = v.isoformat()
        elif isinstance(v, list):
            out[k] = [
                serialize_doc(item) if isinstance(item, dict)
                else str(item) if isinstance(item, ObjectId)
                else item.isoformat() if isinstance(item, datetime)
                else item
                for item in v
            ]
        elif isinstance(v, dict):
            out[k] = serialize_doc(v)
        else:
            out[k] = v
    return out


def serialize_list(docs: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [serialize_doc(d) for d in docs if d is not None]  # type: ignore[misc]
