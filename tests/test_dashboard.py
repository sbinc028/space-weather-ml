import json
import tempfile
import unittest
from datetime import datetime, timezone, timedelta
from pathlib import Path
from unittest.mock import patch

from collector.export_dashboard import make_dataset, write_dataset, stamp

NOW = datetime(2026, 12, 23, 12, tzinfo=timezone.utc)

def fixture():
    def row(feed, source, delta, resolution, values):
        return [feed, source, (NOW-timedelta(minutes=delta)).isoformat(), resolution, True, 0, values]
    return {
        "rows": [row("wind","ACE",2,1,[400,None,100000]),
                 row("mag","IMAP",3,1,[1,-2,3,4]),
                 row("wind","ACE",1500,5,[410,4,110000]),
                 row("mag","ACE",12000,30,[1,2,-3,4])],
        "last_success": NOW.isoformat(),
        "latest_run":{"status":"success","started_at":NOW.isoformat(),"finished_at":NOW.isoformat(),
                      "stats":{"wind":{"valid":4,"database_bytes":123,"secret":"PRIVATE"},
                               "mag":{"all_null":1}},"errors":["PRIVATE"],"github_run_id":"PRIVATE"}
    }

class DashboardTests(unittest.TestCase):
    def test_export(self):
        data=make_dataset(fixture(), NOW, NOW)
        self.assertEqual(data["schema"],1)
        self.assertEqual(len(data["rows"]),4)
        self.assertEqual(data["rows"][-1][-1],[400,None,100000])
        self.assertEqual(data["rows"][-2][0],"mag")
        self.assertEqual(data["rows"][-1][2],"2026-12-23T11:58:00Z")
        self.assertNotIn("PRIVATE",json.dumps(data))
        self.assertEqual(data["latest_run"]["counts"]["wind"],{"valid":4,"database_bytes":123})
    def test_timestamp(self):
        self.assertEqual(stamp("2026-12-23T07:00:00-05:00"),"2026-12-23T12:00:00Z")
        with self.assertRaises(ValueError): stamp("2026-12-23T12:00:00")
    def test_bad_or_duplicate_rows(self):
        s=fixture();s["rows"].append(s["rows"][0])
        with self.assertRaises(ValueError):make_dataset(s,NOW)
        s=fixture();s["rows"][0][-1]=[float("nan"),None,100]
        with self.assertRaises(ValueError):make_dataset(s,NOW)
        s=fixture();s["rows"][0][3]=30
        with self.assertRaises(ValueError):make_dataset(s,NOW)
    def test_row_limit(self):
        with patch("collector.export_dashboard.MAX_ROWS",3):
            with self.assertRaises(ValueError):make_dataset(fixture(),NOW)
    def test_byte_limit_and_previous_dataset(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/"data.json";data=make_dataset(fixture(),NOW,NOW)
            write_dataset(data,path);old=path.read_bytes()
            with patch("collector.export_dashboard.MAX_BYTES",1):
                with self.assertRaises(ValueError):write_dataset(data,path)
            self.assertEqual(path.read_bytes(),old)
    def test_empty_snapshot(self):
        data=make_dataset({"rows":[]},NOW,NOW)
        self.assertEqual(data["rows"],[])
        self.assertIsNone(data["last_success"])
        self.assertIsNone(data["latest_run"])

if __name__=="__main__": unittest.main()
