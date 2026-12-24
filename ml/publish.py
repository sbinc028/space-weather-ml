"""Batch inference and safe static publication. Run after normal telemetry export."""
import json
import os
from pathlib import Path
import sys
from datetime import datetime, timezone, timedelta
import joblib
import sklearn
from collector.store import Store
from .features import prepare, FEATURES, VERSION
from .model import fit, score, compare, intervals, MODEL_VERSION

MAX_BYTES = 8*1024*1024
MAX_POINTS = 12000
CACHE_VERSION = (VERSION, MODEL_VERSION, sklearn.__version__)


def load_cache(path):
    # Only load runner-owned cache from this repository's trusted default branch.
    try:
        data = joblib.load(path)
        if data["version"] == CACHE_VERSION:
            return data["models"]
    except Exception:
        pass
    return {}


def rounded(value):
    if isinstance(value, float):
        return float(f"{value:.7g}")
    if isinstance(value, list):
        return [rounded(v) for v in value]
    if isinstance(value, dict):
        return {k:rounded(v) for k,v in value.items()}
    return value


def generate(rows, as_of, models):
    sources = prepare(rows,as_of)
    day = int(as_of.timestamp())//86400*86400
    output = dict(schema=1, status="warming_up", generated_at=as_of.isoformat(), version=MODEL_VERSION,
                  feature_version=VERSION, features=FEATURES, sources=[])
    updated = False
    # Allocate a fair, bounded tail for each spacecraft, at most seven days.
    cap = min(2016, MAX_POINTS//max(1,len(sources)))
    for source,(points,quality) in sorted(sources.items()):
        model = models.get(source)
        if not model or model["day"] != day:
            candidate = fit([p for p in points if p["t"]<=day])
            if candidate is not None:
                candidate["day"] = day
                models[source] = model = candidate
                updated = True
        item = dict(source=source, quality=quality, available=len(points), status="warming_up")
        if model:
            eligible = [p for p in points if p["t"]>model["periods"]["validation"][1]]
            recent = score([p for p in eligible if p["t"]>=as_of.timestamp()-7*86400][-cap:],model) if cap else []
            if recent:
                item.update(status="ready", points=recent, intervals=intervals(recent),
                            comparison=compare(recent), thresholds=model["thresholds"],
                            periods=model["periods"], evaluation=model["evaluation"],
                            reference=model["median"].tolist(),
                            explained=model["pca"].explained_variance_ratio_.tolist(),
                            trained_at=model["day"])
                output["status"]="ready"
        output["sources"].append(item)
    return rounded(output),updated


def write_json(path, output):
    payload=json.dumps(output,allow_nan=False,separators=(",",":")).encode()
    if len(payload)>MAX_BYTES:
        raise ValueError("ML payload exceeds limit")
    path.parent.mkdir(parents=True,exist_ok=True)
    tmp=path.with_suffix(".tmp")
    tmp.write_bytes(payload)
    tmp.replace(path)
    print(f"ML publication: {output['status']}, {len(payload)} bytes")


def main():
    path=Path(sys.argv[1] if len(sys.argv)>1 else "frontend/public/ml.json")
    cache=Path(sys.argv[2] if len(sys.argv)>2 else ".ml-cache/models.joblib")
    now=datetime.now(timezone.utc)
    try:
        store=Store(os.environ.get("SUPABASE_URL",""),os.environ.get("SUPABASE_KEY",""))
        rows=store.http(store.base+"rpc/swml_ml_snapshot",method="POST",
                        headers=store.headers,payload={"p_as_of":now.isoformat()})
        models=load_cache(cache)
        output, updated=generate(rows,now,models)
        write_json(path,output)
        if updated:
            cache.parent.mkdir(parents=True,exist_ok=True)
            tmp=cache.with_suffix(".tmp")
            joblib.dump({"version":CACHE_VERSION,"models":models},tmp,compress=3)
            tmp.replace(cache)
            if os.environ.get("GITHUB_OUTPUT"):
                with open(os.environ["GITHUB_OUTPUT"],"a") as f:
                    f.write("updated=true\n")
        for s in output["sources"]:
            print(json.dumps({k:s[k] for k in ("source","status","available","quality")}))
    except Exception as exc:
        print(f"ML unavailable: {type(exc).__name__}",file=sys.stderr)
        if not path.exists():
            write_json(path,dict(schema=1,status="error",generated_at=now.isoformat(),
                                 version=MODEL_VERSION,feature_version=VERSION,features=FEATURES,sources=[]))
        return 1
    return 0


if __name__=="__main__":
    sys.exit(main())
