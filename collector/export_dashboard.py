"""Read-only, bounded static dashboard export. No credential-bearing fields published."""
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import sys

from .noaa import FEEDS, number, utc_timestamp
from .store import Store
from .aurora import publish_aurora

MAX_ROWS = 60_000
MAX_BYTES = 8 * 1024 * 1024
COUNTS = ("received", "valid", "malformed", "duplicates", "conflicting_duplicates",
          "partial", "all_null", "changed", "database_bytes")


def stamp(value):
    # The database must return an offset; do not silently assume UTC.
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        raise ValueError("missing timestamp offset")
    return utc_timestamp(value).isoformat().replace("+00:00", "Z")


def make_dataset(snapshot, as_of, published_at=None):
    rows = snapshot["rows"]
    if not isinstance(rows, list) or len(rows) > MAX_ROWS:
        raise ValueError("export row limit exceeded")
    out, seen = [], set()
    for feed, source, timestamp, resolution, active, quality, values in rows:
        fields = list(FEEDS[feed][1].values())
        timestamp = stamp(timestamp)
        dt = utc_timestamp(timestamp)
        if not as_of - timedelta(days=30) < dt <= as_of + timedelta(minutes=5):
            raise ValueError("observation outside export window")
        expected = 1 if dt > as_of - timedelta(days=1) else 5 if dt > as_of - timedelta(days=7) else 30
        if (not isinstance(source, str) or not source.strip() or len(source) > 64
                or type(resolution) is not int or resolution != expected
                or active is not None and type(active) is not bool
                or quality is not None and (type(quality) is not int or quality < 0)
                or not isinstance(values, list) or len(values) != len(fields)):
            raise ValueError("invalid observation")
        key = (feed, source, timestamp)
        if key in seen:
            raise ValueError("duplicate observation")
        seen.add(key)
        out.append([feed, source, timestamp, resolution, active, quality,
                    [number(v, f) for v, f in zip(values, fields)]])
    out.sort(key=lambda r: (utc_timestamp(r[2]), r[0], r[1]))
    run = snapshot.get("latest_run")
    health = None
    if run is not None:
        if run["status"] not in ("success", "partial", "failed", "running"):
            raise ValueError("invalid run status")
        stats = run.get("stats", {})
        health = {"started_at": stamp(run["started_at"]),
                  "finished_at": stamp(run["finished_at"]) if run["finished_at"] else None,
                  "status": run["status"],
                  "counts": {feed: {k: v for k, v in stats.get(feed, {}).items()
                                    if k in COUNTS and type(v) is int and v >= 0}
                             for feed in FEEDS}}
    return {"schema": 1, "as_of": stamp(as_of.isoformat()),
            "published_at": stamp((published_at or datetime.now(timezone.utc)).isoformat()),
            "last_success": stamp(snapshot["last_success"]) if snapshot.get("last_success") else None,
            "latest_run": health, "rows": out}


def write_dataset(dataset, path):
    payload = json.dumps(dataset, allow_nan=False, separators=(",", ":")).encode()
    if len(payload) > MAX_BYTES:
        raise ValueError("export byte limit exceeded")
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_bytes(payload)
    tmp.replace(path)
    print(f"Dashboard export: {len(dataset['rows'])} observations, {len(payload)} bytes")


def main():
    try:
        store = Store(os.environ.get("SUPABASE_URL", ""), os.environ.get("SUPABASE_KEY", ""))
        as_of = datetime.now(timezone.utc)
        snapshot = store.http(store.base + "rpc/swml_dashboard_snapshot", method="POST",
                              headers=store.headers, payload={"p_as_of": as_of.isoformat()})
        path = Path(sys.argv[1] if len(sys.argv) > 1 else "frontend/public/data.json")
        write_dataset(make_dataset(snapshot, as_of), path)
    except Exception as exc:
        # Do not emit arbitrary database response text or request credentials.
        print(f"Dashboard export failed: {type(exc).__name__}", file=sys.stderr)
        return 1
    publish_aurora(path.with_name("aurora.json"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
