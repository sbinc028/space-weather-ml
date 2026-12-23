"""Parse official one-minute RTSW products without rounding observation times."""
from datetime import datetime, timedelta, timezone
import math
import re

BASE = "https://services.swpc.noaa.gov/json/rtsw/"
FEEDS = {
    "wind": (BASE + "rtsw_wind_1m.json", {
        "proton_speed": "speed_km_s", "proton_density": "density_cm3",
        "proton_temperature": "temperature_k",
    }),
    "mag": (BASE + "rtsw_mag_1m.json", {
        "bx_gsm": "bx_gsm_nt", "by_gsm": "by_gsm_nt",
        "bz_gsm": "bz_gsm_nt", "bt": "bt_nt",
    }),
}
NONNEGATIVE = {"speed_km_s", "density_cm3", "temperature_k", "bt_nt"}
TIMESTAMP = re.compile(r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}")


def utc_timestamp(value):
    if not isinstance(value, str) or not TIMESTAMP.match(value):
        raise ValueError("invalid timestamp")
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed.astimezone(timezone.utc)


def number(value, field):
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError("not a JSON number")
    if not math.isfinite(value) or abs(value) > 3.4e38 or (field in NONNEGATIVE and value < 0):
        raise ValueError("invalid measurement")
    return value


def parse_feed(feed, payload, now):
    """Return unique valid rows and diagnostics. Nulls remain null."""
    if not isinstance(payload, list):
        raise ValueError("expected a JSON array")
    fields = FEEDS[feed][1]
    stats = dict(received=len(payload), malformed=0, duplicates=0,
                 conflicting_duplicates=0, partial=0, all_null=0)
    unique = {}
    for raw in payload:
        try:
            if not isinstance(raw, dict):
                raise ValueError("expected object")
            ts = utc_timestamp(raw["time_tag"])
            if ts > now + timedelta(minutes=5) or ts < datetime(1970, 1, 1, tzinfo=timezone.utc):
                raise ValueError("implausible timestamp")
            source = raw["source"]
            if not isinstance(source, str) or not source.strip() or len(source) > 64:
                raise ValueError("invalid source")
            active = raw.get("active")
            if active is not None and type(active) is not bool:
                raise ValueError("invalid active flag")
            quality = raw.get("overall_quality")
            if quality is not None and (type(quality) is not int or not 0 <= quality <= 2147483647):
                raise ValueError("invalid quality flag")
            row = {"feed": feed, "source": source.strip(), "observed_at": ts.isoformat(),
                   "active": active, "overall_quality": quality}
            for upstream, column in fields.items():
                row[column] = number(raw[upstream], column)
        except (KeyError, ValueError, TypeError, OverflowError):
            stats["malformed"] += 1
            continue
        key = (row["source"], row["observed_at"])
        if key in unique:
            stats["duplicates"] += 1
            stats["conflicting_duplicates"] += int(unique[key] != row)
            # NOAA can emit a complete reading and a null placeholder for the same key.
            # Keep the more complete record; equal completeness preserves response order.
            completeness = lambda item: sum(item[field] is not None for field in fields.values())
            if completeness(row) > completeness(unique[key]):
                unique[key] = row
            continue
        unique[key] = row

    rows = sorted(unique.values(), key=lambda row: (row["observed_at"], row["source"]))
    valid_active_times = []
    for row in rows:
        measured = sum(row[field] is not None for field in fields.values())
        stats["partial"] += int(0 < measured < len(fields))
        stats["all_null"] += int(measured == 0)
        if measured and row["active"] is True:
            valid_active_times.append(row["observed_at"])
    latest = max(valid_active_times, default=None)
    stats.update(valid=len(rows), oldest_observed_at=rows[0]["observed_at"] if rows else None,
                 latest_observed_at=rows[-1]["observed_at"] if rows else None,
                 latest_active_measured_at=latest,
                 freshness_seconds=max(0, round((now - utc_timestamp(latest)).total_seconds())) if latest else None)
    return rows, stats
