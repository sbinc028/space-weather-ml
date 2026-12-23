import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from collector.aurora import parse_aurora, publish_aurora

def fixture():
    return {"Observation Time":"2026-12-23T12:00:00Z","Forecast Time":"2026-12-23T12:45:00Z",
            "Data Format":"[Longitude, Latitude, Aurora]",
            "coordinates":[[lon,lat, (lon+lat+90)%101] for lon in range(360) for lat in range(-90,91)]}

class AuroraTests(unittest.TestCase):
    def test_grid(self):
        data=parse_aurora(fixture())
        self.assertEqual(len(data["grid"]),65160)
        self.assertEqual(data["grid"][181+90],91)
        self.assertEqual(data["forecast_time"],"2026-12-23T12:45:00Z")
    def test_invalid(self):
        for point in ([360,0,1],[0,91,1],[0,0,101],[0,0,True],[0,-89,1]):
            raw=fixture();raw["coordinates"][0]=point
            with self.assertRaises(ValueError):parse_aurora(raw)
        raw=fixture();raw["coordinates"].pop()
        with self.assertRaises(ValueError):parse_aurora(raw)
    def test_timestamps(self):
        raw=fixture();raw["Forecast Time"]="2026-12-23T11:00:00Z"
        with self.assertRaises(ValueError):parse_aurora(raw)
        raw=fixture();raw["Observation Time"]="2026-12-23T12:00:00"
        with self.assertRaises(ValueError):parse_aurora(raw)
    def test_failure_isolation_and_limit(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/"aurora.json"
            self.assertTrue(publish_aurora(path,lambda *a,**k:fixture()))
            old=path.read_bytes()
            def fail(*a,**k):raise OSError("private")
            self.assertFalse(publish_aurora(path,fail))
            self.assertEqual(path.read_bytes(),old)
            with patch("collector.aurora.MAX_BYTES",1):
                self.assertFalse(publish_aurora(path,lambda *a,**k:fixture()))
            self.assertEqual(path.read_bytes(),old)
            self.assertEqual(json.loads(old)["schema"],1)
    def test_main_solar_wind_survives_aurora_failure(self):
        from collector.export_dashboard import main
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/"data.json"
            with patch("sys.argv",["export_dashboard",str(path)]),patch("collector.export_dashboard.Store") as store,patch("collector.export_dashboard.publish_aurora",return_value=False):
                store.return_value.http.return_value={"rows":[]}
                self.assertEqual(main(),0)
                self.assertTrue(path.exists())
