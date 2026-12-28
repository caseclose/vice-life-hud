"""Timezone helpers ensuring Beijing Time (UTC+8) on both local and UTC cloud runtimes."""
from __future__ import annotations

import os
from datetime import date, datetime, timedelta, timezone


def get_tz() -> timezone:
    try:
        offset_hours = float(os.environ.get("HUD_TZ_OFFSET_HOURS", "8"))
    except ValueError:
        offset_hours = 8.0
    return timezone(timedelta(hours=offset_hours))


def now_local() -> datetime:
    return datetime.now(get_tz())


def today_local() -> date:
    return now_local().date()
