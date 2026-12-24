"""Statistical baseline and Isolation Forest. Fit strictly before validation/holdout."""
import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.decomposition import PCA
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from .features import VERSION, FEATURES, STEP

SEED = 42
MIN_TRAIN, MIN_VALID, MIN_HOLD = 288, 72, 72
STAT_THRESHOLD = 4.5
IF_QUANTILE = .98
MODEL_VERSION = "0.3.0-m1"


def matrix(points):
    return np.asarray([p["x"] for p in points], dtype=float)


def split(points):
    # Split by elapsed time, not shuffled rows.
    if not points:
        return [], [], []
    start, end = points[0]["t"], points[-1]["t"]
    a, b = start + .6*(end-start), start + .8*(end-start)
    return ([p for p in points if p["t"] <= a],
            [p for p in points if a < p["t"] <= b],
            [p for p in points if p["t"] > b])


def robust(x, model):
    return (x-model["median"])/model["scale"]


def fit(points):
    train, val, hold = split(points)
    if any(len(p)<n for p,n in zip((train,val,hold),(MIN_TRAIN,MIN_VALID,MIN_HOLD))):
        return None
    x = matrix(train)
    if not np.any(np.ptp(x, axis=0)>0):
        return None
    median = np.median(x, axis=0)
    mad = np.median(abs(x-median), axis=0)*1.4826
    sd = x.std(axis=0)
    # Constant features: small numerical floor, not division by zero.
    floor = np.maximum(abs(median)*1e-6, 1e-6)
    scale = np.maximum(np.where(mad>floor,mad,sd),floor)
    pipeline = Pipeline([("scale",StandardScaler()),("forest",IsolationForest(
        n_estimators=64, max_samples=256, random_state=SEED, n_jobs=1, contamination="auto"))])
    pipeline.fit(x)
    pca = PCA(n_components=2, svd_solver="full").fit(pipeline["scale"].transform(x))
    if not np.all(np.isfinite(pca.explained_variance_ratio_)):
        return None
    threshold = float(np.quantile(-pipeline.score_samples(matrix(val)), IF_QUANTILE))
    model = dict(version=MODEL_VERSION, features=VERSION, median=median, scale=scale,
                 mean=x.mean(axis=0), sd=np.maximum(sd,floor), pipeline=pipeline, pca=pca,
                 thresholds=[STAT_THRESHOLD,threshold],
                 periods={k:[p[0]["t"],p[-1]["t"],len(p)] for k,p in
                          zip(("train","validation","holdout"),(train,val,hold))})
    model["evaluation"] = compare(score(hold,model))
    return model


def score(points, model):
    if not points:
        return []
    x = matrix(points)
    deviations = robust(x,model)
    stats = np.max(abs(deviations),axis=1)
    forest = -model["pipeline"].score_samples(x)
    pc = model["pca"].transform(model["pipeline"]["scale"].transform(x))
    z = (x-model["mean"])/model["sd"]
    a,b = model["thresholds"]
    return [dict(**p, s=float(stats[i]), f=float(forest[i]), flags=[bool(stats[i]>=a),bool(forest[i]>=b)],
                 d=deviations[i].tolist(), z=z[i].tolist(), pc=pc[i].tolist())
            for i,p in enumerate(points)]


def intervals(points, mode=None):
    out=[]
    for p in points:
        if not (any(p["flags"]) if mode is None else p["flags"][mode]):
            continue
        t=p["t"]
        if not out or t-out[-1]["end"]!=STEP:
            out.append(dict(start=t,end=t,count=1,peak=t,score=max(p["s"],p["f"])))
        else:
            row=out[-1]
            row["end"]=t
            row["count"]+=1
            if max(p["s"],p["f"])>row["score"]:
                row.update(peak=t,score=max(p["s"],p["f"]))
    return out


def compare(points):
    counts=[sum(p["flags"][i] for p in points) for i in range(2)]
    both=sum(all(p["flags"]) for p in points)
    n=len(points)
    return dict(n=n, counts=counts, minutes=[v*5 for v in counts], both=both,
                neither=n-counts[0]-counts[1]+both, only=[v-both for v in counts],
                coverage=n/max(1, (points[-1]["t"]-points[0]["t"])//STEP+1) if n else 0,
                distributions=[[float(v) for v in np.quantile([p[k] for p in points],[0,.25,.5,.75,.95,1])]
                               for k in ("s","f")] if n else [[],[]],
                daily=[{"day":day,"n":len(group),"counts":[sum(p["flags"][i] for p in group) for i in range(2)]}
                       for day in sorted({p["t"]//86400 for p in points})
                       for group in [[p for p in points if p["t"]//86400==day]]])
