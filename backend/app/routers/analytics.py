from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, Depends, Query

from app.auth import get_current_user
from app.services.analytics_service import build_analytics
from app.utils import parse_date, today_str

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("")
async def get_analytics(
    period: str = Query(default="month", pattern="^(week|month|year|custom)$"),
    start_date: str | None = Query(default=None),
    end_date: str | None = Query(default=None),
    current_user: dict = Depends(get_current_user),
):
    tz = (current_user.get("settings") or {}).get("timezone", "Asia/Kolkata")
    ref = parse_date(today_str(tz))

    if period == "custom" and start_date and end_date:
        s_date, e_date = start_date, end_date
    elif period == "week":
        s = ref - timedelta(days=ref.weekday())
        e = s + timedelta(days=6)
        s_date, e_date = s.isoformat(), e.isoformat()
    elif period == "year":
        y = ref.year if ref.year >= 2027 else 2027
        s_date, e_date = f"{y}-01-01", f"{y}-12-31"
    else:  # month
        s = ref.replace(day=1)
        s_date, e_date = s.isoformat(), ref.isoformat()

    return await build_analytics(str(current_user["_id"]), s_date, e_date)
