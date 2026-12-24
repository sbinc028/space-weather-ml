"""Causal River model; learning is independent of batch model readiness."""
from collections import Counter
import hashlib
import json
import numpy as np
from river import anomaly, drift, preprocessing
from .features import FEATURES, VERSION, STEP

CONFIG = dict(version="0.4.0-o1", feature_version=VERSION, seed=42, trees=10,
              height=8, window=288, threshold=.99, delta=.002, grace=1800,
              reference_alpha=.02, drift_clock=16)
NAMES = [name for name, _ in FEATURES]
WARMUP = CONFIG["window"]
DRIFT_FEATURES = {"speed": (0, 250, 850), "log_density": (1, 0, 5),
                  "field": (3, 0, 30)}


def clip(x):
    return max(0., min(1., x))


def signature(p):
    return hashlib.sha256(json.dumps([p["x"], p["raw"], p["observed"]],
                                    separators=(",", ":"), allow_nan=False).encode()).hexdigest()[:24]


class OnlineModel:
    def __init__(self):
        self.scaler = preprocessing.MinMaxScaler()
        self.forest = anomaly.HalfSpaceTrees(n_trees=CONFIG["trees"], height=CONFIG["height"],
                                             window_size=WARMUP, seed=CONFIG["seed"])
        self.detectors = {k: drift.ADWIN(delta=CONFIG["delta"], clock=CONFIG["drift_clock"])
                          for k in [*DRIFT_FEATURES, "flag_rate"]}
        self.learned = 0
        self.watermark = 0
        self.reference = None
        self.journal = []
        self.updated_at = None
        self.recovery = "initialized"
        self.last_rebuild = None

    def transform(self, x):
        """Frozen prior extrema for this score; clip unseen extremes to edge."""
        result = {}
        for k, v in zip(NAMES, x):
            if not self.learned:
                result[k] = .5
                continue
            lo, hi = self.scaler.min[k].get(), self.scaler.max[k].get()
            result[k] = clip((v-lo)/(hi-lo)) if hi > lo else (0. if v < lo else 1. if v > hi else .5)
        return result

    def step(self, p):
        if p["t"] <= self.watermark:
            raise ValueError("non-increasing online timestamp")
        x = p["x"]
        scaled = self.transform(x)
        score = float(self.forest.score_one(scaled)) if self.learned >= WARMUP else None
        flagged = score >= CONFIG["threshold"] if score is not None else None
        ref = list(self.reference) if self.reference is not None else None
        signals = []
        metrics = {k: clip((x[i]-lo)/(hi-lo)) for k, (i, lo, hi) in DRIFT_FEATURES.items()}
        if flagged is not None:
            metrics["flag_rate"] = float(flagged)
        for k, v in metrics.items():
            detector = self.detectors[k]
            detector.update(v)
            if detector.drift_detected:
                signals.append(k)
        # Keep a separate descriptive EWMA; never use current x in its own reference.
        alpha = CONFIG["reference_alpha"]
        self.reference = list(x) if ref is None else [a+alpha*(b-a) for a,b in zip(ref,x)]
        # Learn all valid observations, including flagged ones: adapt to sustained conditions.
        # Train on exactly the representation used for inference, not rescaled current data.
        self.forest.learn_one(scaled)
        self.scaler.learn_one(dict(zip(NAMES, x)))
        self.learned += 1
        self.watermark = p["t"]
        result = dict(t=p["t"], score=score, flag=flagged, x=list(x), ref=ref,
                      drift=signals, sig=signature(p), gap=bool(self.journal and
                      p["t"]-self.journal[-1]["t"] > STEP))
        self.journal.append(result)
        return result


def advance(model, points, floor, now):
    """Use bounded authoritative snapshot, with a causal 30-minute boundary margin.
    Late/corrected features in the revisitable window require explicit bounded replay.
    """
    eligible = [p for p in points if p["t"] <= now-CONFIG["grace"]]
    state = "restored" if model else "initialized"
    if model is not None:
        previous = {p["t"]: p["sig"] for p in model.journal if floor <= p["t"] <= model.watermark}
        received = {p["t"]: signature(p) for p in eligible if floor <= p["t"] <= model.watermark}
        # Never interpret a completely empty/truncated snapshot as a correction.
        if eligible and eligible[-1]["t"] >= model.watermark and previous != received:
            model = None
            state = "replayed_correction"
    if model is None:
        model = OnlineModel()
        model.recovery = state
        model.last_rebuild = now
    if model.watermark and model.watermark < floor:
        state = "gap_beyond_snapshot"
    added = 0
    for p in eligible:
        if p["t"] > model.watermark:
            model.step(p)
            added += 1
    # Keep only the recoverable window. Boundary records are excluded from change checks.
    model.journal = [p for p in model.journal if p["t"] >= floor]
    if added:
        model.updated_at = now
    if state != "restored":
        model.recovery = state
    return model, state, added


def replay(points):
    model = OnlineModel()
    for p in points:
        model.step(p)
    return model


def comparison(online, batch):
    """Match only scored bins; distinguish flagged minutes from event duration."""
    by_time = {p["t"]: p for p in batch}
    common = [(p, by_time[p["t"]]) for p in online if p["flag"] is not None and p["t"] in by_time]
    if not common:
        return None
    flags = [tuple(b["flags"])+(p["flag"],) for p,b in common]
    counts = [sum(f[i] for f in flags) for i in range(3)]
    agreement = Counter("".join("1" if v else "0" for v in f) for f in flags)
    scores = [[b["s"],b["f"],p["score"]] for p,b in common]
    start,end = common[0][0]["t"],common[-1][0]["t"]
    return dict(n=len(common), start=start, end=end, coverage=len(common)/((end-start)//STEP+1),
                counts=counts, minutes=[v*5 for v in counts], agreement=dict(agreement),
                distributions=np.quantile(scores,[0,.25,.5,.75,.95,1],axis=0).T.tolist(),
                drift_events=sum(len(p["drift"]) for p,_ in common))
