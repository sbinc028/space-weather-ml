"""Run once: python -m collector. Exit nonzero on incomplete/stale ingestion."""
from datetime import datetime, timezone
import json
import os
import sys
import uuid

from .http import request_json, RequestFailure
from .noaa import FEEDS, parse_feed
from .store import Store

STALE_SECONDS = 30 * 60
WARN_BYTES = 350_000_000


def clock():
    return datetime.now(timezone.utc)


def run(store, fetch=request_json, now=clock, emit=print):
    start = now()
    record = dict(run_id=str(uuid.uuid4()), started_at=start.isoformat(), finished_at=None,
                  status="running", stats={}, errors=[],
                  github_run_id=os.getenv("GITHUB_RUN_ID"),
                  github_run_attempt=os.getenv("GITHUB_RUN_ATTEMPT"))
    try:
        store.log_run(record)
    except Exception as exc:
        # A DB outage prevents durable run logging; GitHub holds the failure instead.
        emit("Cannot start database run log: " + safe_error(exc))
        return 1

    completed = 0
    for feed, (url, _) in FEEDS.items():
        stats = {}
        record["stats"][feed] = stats
        try:
            payload = fetch(url)
            rows, stats = parse_feed(feed, payload, now())
            record["stats"][feed] = stats
            if not rows:
                raise RequestFailure("no valid observations")
            # Full rolling window every run: no high-water mark to hide interior gaps.
            stats["submitted"] = len(rows)
            stats.update(store.ingest(rows))
            if stats.get("blocked"):
                record["errors"].append(f"{feed}: database capacity guard (450 MB)")
                continue
            completed += 1
            if stats["database_bytes"] >= WARN_BYTES:
                emit("WARNING: database >= 350 MB; review capacity and archive before limit.")
            if stats["conflicting_duplicates"]:
                emit(f"WARNING: {feed} conflicting duplicates; kept most complete record.")
            if stats["malformed"]:
                record["errors"].append(f"{feed}: malformed records")
            if stats["freshness_seconds"] is None or stats["freshness_seconds"] > STALE_SECONDS:
                record["errors"].append(f"{feed}: active measured data stale or unavailable")
        except Exception as exc:
            record["errors"].append(f"{feed}: {safe_error(exc)}")

    record["status"] = ("success" if not record["errors"] else
                        "partial" if completed else "failed")
    record["finished_at"] = now().isoformat()
    emit(json.dumps(record, sort_keys=True))
    try:
        store.log_run(record)
    except Exception as exc:
        emit("Cannot finish database run log: " + safe_error(exc))
        return 1
    return int(record["status"] != "success")


def safe_error(exc):
    # Only controlled HTTP error messages; never leak an upstream body/credential.
    return str(exc) if isinstance(exc, RequestFailure) else type(exc).__name__


def main():
    try:
        store = Store(os.environ.get("SUPABASE_URL", ""), os.environ.get("SUPABASE_KEY", ""))
    except ValueError as exc:
        print(str(exc), file=sys.stderr)
        return 1
    return run(store)


if __name__ == "__main__":
    sys.exit(main())
