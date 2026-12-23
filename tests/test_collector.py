from copy import deepcopy
from datetime import datetime, timezone
from io import BytesIO
import unittest
from unittest.mock import Mock
from urllib.error import HTTPError

from collector.__main__ import run
from collector.http import request_json, RequestFailure
from collector.noaa import FEEDS, parse_feed, utc_timestamp
from collector.store import Store

NOW = datetime(2026, 12, 22, 12, tzinfo=timezone.utc)


def wind(ts="2026-12-22T11:58:10", source="SOLAR1", **changes):
    return dict(time_tag=ts, source=source, active=True, overall_quality=0,
                proton_speed=420.5, proton_density=4.2, proton_temperature=95000) | changes


def mag(ts="2026-12-22T11:58:00", source="SOLAR1", **changes):
    return dict(time_tag=ts, source=source, active=True, overall_quality=0,
                bx_gsm=-2.1, by_gsm=3.0, bz_gsm=-4.5, bt=5.8) | changes


class MemoryStore:
    """Mock DB semantics (not a PostgreSQL integration test)."""
    def __init__(self):
        self.rows = {}
        self.logs = {}

    def log_run(self, record):
        self.logs[record["run_id"]] = deepcopy(record)

    def ingest(self, rows):
        changed = 0
        for row in rows:
            key = row["feed"], row["source"], row["observed_at"]
            changed += int(self.rows.get(key) != row)
            self.rows[key] = row.copy()
        return dict(changed=changed, database_bytes=1000000, blocked=False)


def execute(store, wind_rows=None, mag_rows=None, now=NOW):
    responses = {FEEDS["wind"][0]: wind_rows if wind_rows is not None else [wind()],
                 FEEDS["mag"][0]: mag_rows if mag_rows is not None else [mag()]}
    def fetch(url):
        response = responses[url]
        if isinstance(response, Exception):
            raise response
        return response
    return run(store, fetch=fetch, now=lambda: now, emit=lambda _: None)


class ParserTests(unittest.TestCase):
    def test_timezone_and_exact_seconds(self):
        for value in ("2026-12-22T11:58:10", "2026-12-22T11:58:10Z", "2026-12-22T06:58:10-05:00"):
            self.assertEqual(utc_timestamp(value).isoformat(), "2026-12-22T11:58:10+00:00")
        with self.assertRaises(ValueError):
            utc_timestamp("2026-12-22")

    def test_real_fields_units_and_signed_components(self):
        rows, _ = parse_feed("wind", [wind()], NOW)
        self.assertEqual(rows[0]["speed_km_s"], 420.5)
        self.assertEqual(rows[0]["density_cm3"], 4.2)
        self.assertEqual(rows[0]["temperature_k"], 95000)
        rows, _ = parse_feed("mag", [mag()], NOW)
        self.assertEqual(rows[0]["bz_gsm_nt"], -4.5)
        self.assertEqual(rows[0]["bt_nt"], 5.8)

    def test_nulls_and_metadata(self):
        rows, stats = parse_feed("wind", [wind(proton_speed=None, active=False),
                                         wind(source="ACE", proton_speed=None, proton_density=None,
                                              proton_temperature=None)], NOW)
        self.assertEqual(stats["partial"], 1)
        self.assertEqual(stats["all_null"], 1)
        self.assertIsNone(stats["freshness_seconds"])
        self.assertTrue(all(row["speed_km_s"] is None for row in rows))

    def test_malformed_and_future(self):
        invalid = [None, {}, wind(proton_speed="400"), wind(proton_speed=True),
                   wind(proton_density=-1), wind(proton_temperature=float("nan")),
                   wind(ts="2026-12-22T13:00:00"), wind(source=""), wind(active="true")]
        rows, stats = parse_feed("wind", invalid + [wind()], NOW)
        self.assertEqual(stats["malformed"], len(invalid))
        self.assertEqual(len(rows), 1)
        with self.assertRaises(ValueError):
            parse_feed("wind", {"error": 1}, NOW)

    def test_complete_duplicate_wins_over_null_placeholder(self):
        rows, stats = parse_feed("wind", [wind(proton_speed=None, proton_density=None, proton_temperature=None), wind()], NOW)
        self.assertEqual(rows[0]["speed_km_s"], 420.5)
        self.assertEqual(stats["conflicting_duplicates"], 1)

    def test_dedup_normalized_utc_and_sources(self):
        rows, stats = parse_feed("wind", [
            wind(), wind(ts="2026-12-22T11:58:10Z"), wind(proton_speed=500),
            wind(source="IMAP", active=False), wind(ts="2026-12-22T11:57:10")], NOW)
        self.assertEqual(len(rows), 3)
        self.assertEqual(stats["duplicates"], 2)
        self.assertEqual(stats["conflicting_duplicates"], 1)
        self.assertEqual(rows[0]["observed_at"], "2026-12-22T11:57:10+00:00")
        self.assertEqual(stats["freshness_seconds"], 110)


class PipelineTests(unittest.TestCase):
    def test_repeated_ingest_and_interior_gap_recovery(self):
        db = MemoryStore()
        a, b, c = [wind(ts=f"2026-12-22T11:{minute}:10") for minute in (40, 45, 58)]
        self.assertEqual(execute(db, [a, c]), 0)
        self.assertEqual(len(db.rows), 3)
        self.assertEqual(execute(db, [c, b, a]), 0)
        self.assertEqual(len(db.rows), 4)
        self.assertEqual(list(db.logs.values())[-1]["stats"]["wind"]["changed"], 1)
        self.assertEqual(execute(db, [c, b, a]), 0)
        self.assertEqual(list(db.logs.values())[-1]["stats"]["wind"]["changed"], 0)
        self.assertEqual(len(db.rows), 4)

    def test_single_feed_failure_then_recovery(self):
        db = MemoryStore()
        self.assertEqual(execute(db, RequestFailure("HTTP 503")), 1)
        self.assertEqual(list(db.logs.values())[-1]["status"], "partial")
        self.assertEqual(len(db.rows), 1)
        self.assertEqual(execute(db), 0)
        self.assertEqual(len(db.rows), 2)

    def test_both_fail_and_log(self):
        db = MemoryStore()
        self.assertEqual(execute(db, [], []), 1)
        self.assertEqual(list(db.logs.values())[-1]["status"], "failed")

    def test_stale_data_retained_but_run_fails(self):
        db = MemoryStore()
        self.assertEqual(execute(db, [wind(ts="2026-12-22T10:00:00")]), 1)
        self.assertEqual(len(db.rows), 2)
        self.assertIn("stale", list(db.logs.values())[-1]["errors"][0])

    def test_capacity_block(self):
        db = MemoryStore()
        db.ingest = Mock(return_value=dict(changed=0, database_bytes=450000000, blocked=True))
        self.assertEqual(execute(db), 1)
        self.assertEqual(list(db.logs.values())[-1]["status"], "failed")
        self.assertIn("capacity", list(db.logs.values())[-1]["errors"][0])

    def test_logging_failure(self):
        db = MemoryStore()
        db.log_run = Mock(side_effect=RequestFailure("HTTP 503"))
        self.assertEqual(execute(db), 1)
        self.assertEqual(len(db.rows), 0)


class HttpTests(unittest.TestCase):
    def test_retry_and_success(self):
        opener = Mock()
        opener.open.side_effect = [HTTPError("https://example.com", 503, "", {}, BytesIO()),
                                   BytesIO(b'[{"ok":true}]')]
        sleep = Mock()
        self.assertEqual(request_json("https://example.com", opener=opener, sleep=sleep), [{"ok": True}])
        self.assertEqual(opener.open.call_count, 2)
        sleep.assert_called_once_with(1)

    def test_bounded_failure_no_secret(self):
        opener = Mock()
        opener.open.side_effect = OSError("private secret")
        with self.assertRaisesRegex(RequestFailure, "^OSError after 3 attempts$"):
            request_json("https://example.com", opener=opener, sleep=Mock())
        self.assertEqual(opener.open.call_count, 3)

    def test_no_retry_for_auth_failure(self):
        opener = Mock()
        opener.open.side_effect = HTTPError("https://example.com", 401, "", {}, BytesIO())
        with self.assertRaisesRegex(RequestFailure, "HTTP 401"):
            request_json("https://example.com", opener=opener, sleep=Mock())
        self.assertEqual(opener.open.call_count, 1)

    def test_store_rpc_auth_and_logging(self):
        http = Mock(return_value={"changed": 1, "database_bytes": 100, "blocked": False})
        db = Store("https://example.supabase.co", "sb_secret_fake", http=http)
        rows, _ = parse_feed("wind", [wind()], NOW)
        self.assertEqual(db.ingest(rows)["changed"], 1)
        url = http.call_args.args[0]
        self.assertTrue(url.endswith("/rpc/swml_ingest_observations"))
        self.assertEqual(http.call_args.kwargs["headers"], {"apikey": "sb_secret_fake"})
        self.assertEqual(http.call_args.kwargs["payload"], {"p_rows": rows})
        db.log_run({"run_id": "test"})
        self.assertIn("resolution=merge-duplicates", http.call_args.kwargs["headers"]["Prefer"])
        with self.assertRaises(ValueError):
            Store("http://example.supabase.co", "sb_secret_fake", http=http)
