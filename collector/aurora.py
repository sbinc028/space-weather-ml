"""Publish the NOAA OVATION grid separately from solar-wind observations."""
from datetime import datetime, timezone, timedelta
import json
from pathlib import Path
from .http import request_json

URL = "https://services.swpc.noaa.gov/json/ovation_aurora_latest.json"
MAX_BYTES = 2 * 1024 * 1024
GRID_SIZE = 360 * 181


def timestamp(raw):
    if not isinstance(raw, str) or not raw.endswith("Z"):
        raise ValueError("expected UTC timestamp")
    return datetime.fromisoformat(raw.replace("Z", "+00:00"))


def parse_aurora(raw):
    if raw["Data Format"] != "[Longitude, Latitude, Aurora]":
        raise ValueError("unexpected coordinate format")
    observed, forecast = raw["Observation Time"], raw["Forecast Time"]
    delta = timestamp(forecast) - timestamp(observed)
    if not timedelta(0) <= delta <= timedelta(hours=3):
        raise ValueError("invalid forecast lead")
    points = raw["coordinates"]
    if not isinstance(points, list) or len(points) != GRID_SIZE:
        raise ValueError("unexpected grid size")
    grid = [None] * GRID_SIZE
    for point in points:
        if not isinstance(point, list) or len(point) != 3 or any(type(v) is not int for v in point):
            raise ValueError("invalid grid point")
        lon, lat, probability = point
        if not 0 <= lon < 360 or not -90 <= lat <= 90 or not 0 <= probability <= 100:
            raise ValueError("invalid grid value")
        i = lon * 181 + lat + 90
        if grid[i] is not None:
            raise ValueError("duplicate grid point")
        grid[i] = probability
    return {"schema": 1, "observation_time": observed, "forecast_time": forecast,
            "grid": grid, "retrieved_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")}


def publish_aurora(path, fetch=request_json):
    """Failure never blocks the separate solar-wind publication."""
    path = Path(path)
    try:
        data = parse_aurora(fetch(URL, attempts=2, timeout=12))
        payload = json.dumps(data, separators=(",", ":"), allow_nan=False).encode()
        if len(payload) > MAX_BYTES:
            raise ValueError("oversized aurora export")
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_bytes(payload)
        tmp.replace(path)
        print(f"Aurora export: {len(payload)} bytes")
        return True
    except Exception as exc:
        print(f"Aurora unavailable: {type(exc).__name__}; solar-wind export unaffected")
        return False
