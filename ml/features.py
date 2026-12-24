"""Causal, per-spacecraft five-minute paired features. No imputation."""
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
import math
import numpy as np
from collector.noaa import FEEDS, number
from collector.export_dashboard import stamp

STEP = 300
FEATURES = [
    ("speed", "km/s"), ("log_density", "ln(1+n/cm³)"),
    ("log_temperature", "ln(1+T/K)"), ("field", "nT"),
    ("southward_fraction", "dimensionless"), ("speed_delta", "km/s / 5 min"),
    ("field_variability", "nT"),
]
VERSION = "0.3.0-f1"


def prepare(rows, as_of):
    if not isinstance(rows, list) or len(rows) > 60000:
        raise ValueError("ML row limit")
    groups = defaultdict(dict)
    counts = defaultdict(lambda: dict(wind=0, mag=0, duplicates=0, missing_pairs=0,
                                      invalid=0, rolling_excluded=0, gaps=0))
    for feed, source, raw_time, values in rows:
        if feed not in FEEDS or not isinstance(source, str) or not 0 < len(source) <= 64:
            raise ValueError("invalid feed/source")
        t = datetime.fromisoformat(stamp(raw_time).replace("Z", "+00:00"))
        if not as_of - timedelta(days=14) <= t < as_of:
            raise ValueError("outside observation window")
        bucket = int(t.timestamp()) // STEP * STEP
        if bucket + STEP > as_of.timestamp():
            continue
        fields = list(FEEDS[feed][1].values())
        if len(values) != len(fields):
            raise ValueError("invalid field length")
        values = [number(v, f) for v, f in zip(values, fields)]
        counts[source][feed] += 1
        key = (bucket, feed)
        old = groups[source].get(key)
        if old is not None:
            counts[source]["duplicates"] += 1
        # Latest original record; deterministic tie-break on completeness then values.
        rank = (t, sum(v is not None for v in values), tuple(-math.inf if v is None else v for v in values))
        if old is None or rank > old[0]:
            groups[source][key] = (rank, values)
    result = {}
    for source, records in groups.items():
        history = deque(maxlen=6)
        points = []
        prev = None
        for bucket in sorted({k[0] for k in records}):
            if prev is not None and bucket - prev != STEP:
                counts[source]["gaps"] += (bucket-prev)//STEP-1
                history.clear()
            prev = bucket
            if (bucket, "wind") not in records or (bucket, "mag") not in records:
                counts[source]["missing_pairs"] += 1
                history.clear()
                continue
            wind = records[bucket, "wind"][1]
            mag = records[bucket, "mag"][1]
            if any(v is None for v in wind+mag) or mag[3] <= 0:
                counts[source]["invalid"] += 1
                history.clear()
                continue
            speed, density, temp = wind
            bx, by, bz, bt = mag
            previous = history[-1][0] if history else speed
            history.append((speed, bt))
            if len(history) < 6:
                counts[source]["rolling_excluded"] += 1
                continue
            x = [speed, math.log1p(density), math.log1p(temp), bt,
                 max(-1., min(1., -bz/bt)), speed-previous,
                 float(np.std([p[1] for p in history]))]
            # Timestamp is end of the completed bin; originals are both earlier.
            points.append(dict(t=bucket+STEP, x=x, raw=wind+mag+[1.67262192369e-6*density*speed**2],
                               observed=[int(records[bucket,f][0][0].timestamp()) for f in ("wind","mag")]))
        result[source] = (points, counts[source])
    return result
