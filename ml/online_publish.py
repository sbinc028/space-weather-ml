"""Private durable state in Supabase; only bounded numeric diagnostics reach Pages."""
import base64
import json
import os
import pickle
import sys
import time
import zlib
from datetime import datetime, timezone
from pathlib import Path
import numpy as np
import river
from collector.store import Store
from .features import prepare, FEATURES, STEP
from .model import score
from .online import CONFIG, WARMUP, OnlineModel, advance, replay, comparison
from .publish import load_cache, rounded, write_json

STATE_VERSION = dict(config=CONFIG, river=river.__version__, python=list(sys.version_info[:2]),
                     numpy=np.__version__, format=1)
MAX_STATE_BYTES = 6*1024*1024
MAX_POINTS = 6000


def encode(state):
    data = zlib.compress(pickle.dumps(state, protocol=5), 3)
    if len(data) > MAX_STATE_BYTES:
        raise ValueError("private state size limit")
    return base64.b64encode(data).decode("ascii")


def restore(row):
    if not row:
        return {}, "initialized"
    if row["version"] != STATE_VERSION:
        return {}, "incompatible_replay"
    # Only the service-role restricted table in the configured trusted database
    # may supply this Python pickle. Never accept model state from a public file.
    try:
        compressed = base64.b64decode(row["payload"], validate=True)
        if len(compressed) > MAX_STATE_BYTES:
            raise ValueError("state size limit")
        state = pickle.loads(zlib.decompress(compressed))
        if not isinstance(state, dict) or any(
            not isinstance(source, str) or not isinstance(model, OnlineModel)
            or not isinstance(model.learned, int) or model.learned < len(model.journal)
            or not isinstance(model.watermark, int)
            or (model.journal and model.journal[-1]["t"] != model.watermark)
            for source,model in state.items()
        ):
            raise ValueError("invalid state")
        return state, "restored"
    except Exception:
        return {}, "invalid_state_replay"


def generate(rows, as_of, state, batch_models, recovery):
    start = time.perf_counter()
    now = int(as_of.timestamp())
    floor = now-14*86400+7*STEP
    sources = prepare(rows, as_of)
    out = dict(schema=1, status="warming_up", generated_at=as_of.isoformat(), version=CONFIG["version"],
               config=CONFIG, features=FEATURES, sources=[])
    cap = min(2016, MAX_POINTS//max(1,len(sources)))
    for source,(points,quality) in sorted(sources.items()):
        since = time.perf_counter()
        old = state.get(source)
        model, status, added = advance(old, points, floor, now)
        if old is None and recovery != "restored":
            status = model.recovery = recovery
        state[source] = model
        ready = model.learned >= WARMUP
        entries = [p for p in model.journal if p["t"] >= now-7*86400]
        published = entries[-cap:] if cap else []
        # Daily independent replay from the available window, with the exact same
        # causal process. Compare ONLY batch chronological holdout bins.
        batch = batch_models.get(source)
        # Full replay only once per UTC day / when historical corrections occur,
        # or when batch training cutoff changes.
        replay_key = (now//86400, batch["day"] if batch else None, model.last_rebuild)
        if getattr(model,"replay_key",None) != replay_key:
            replay_start = time.perf_counter()
            historical = replay([p for p in points if p["t"] <= now-CONFIG["grace"]])
            fixed = score([p for p in points if batch and batch["periods"]["validation"][1] <
                           p["t"] <= batch["periods"]["holdout"][1]], batch) if batch else []
            model.replay_result = dict(samples=historical.learned,
                                       comparison=comparison(historical.journal, fixed),
                                       first=historical.journal[0]["t"] if historical.journal else None,
                                       last=historical.watermark or None,
                                       drift_events=sum(len(p["drift"]) for p in historical.journal),
                                       seconds=time.perf_counter()-replay_start,
                                       state_bytes=len(encode(historical)))
            model.replay_key = replay_key
        fixed_recent = score([p for p in points if batch and p["t"] > batch["periods"]["validation"][1]
                              and p["t"] >= now-7*86400],batch) if batch else []
        item = dict(source=source, status="ready" if ready else "warming_up",
                    available=len(points), quality=quality, learned=model.learned, added=added,
                    watermark=model.watermark or None, updated_at=model.updated_at, persistence=status,
                    recovery=model.recovery, last_rebuild=model.last_rebuild,
                    coverage=[points[0]["t"],points[-1]["t"]] if points else None,
                    points=[{k:v for k,v in p.items() if k!="sig"} for p in published],
                    latest_drift=next((dict(t=p["t"],signals=p["drift"])
                                      for p in reversed(model.journal) if p["drift"]),None),
                    comparison=comparison(published,fixed_recent),
                    replay=model.replay_result, seconds=time.perf_counter()-since)
        out["sources"].append(item)
        if ready:
            out["status"]="ready"
    out["seconds"]=time.perf_counter()-start
    return out


def main():
    path=Path(sys.argv[1] if len(sys.argv)>1 else "frontend/public/online.json")
    now=datetime.now(timezone.utc)
    try:
        store=Store(os.environ.get("SUPABASE_URL",""),os.environ.get("SUPABASE_KEY",""))
        records=store.http(store.base+"swml_online_state?id=eq.1&select=version,payload",headers=store.headers)
        state,recovery=restore(records[0] if records else None)
        rows=store.http(store.base+"rpc/swml_ml_snapshot",method="POST",headers=store.headers,
                        payload={"p_as_of":now.isoformat()})
        models=load_cache(Path(".ml-cache/models.joblib"))
        output=generate(rows,now,state,models,recovery)
        payload=encode(state)
        output["state_bytes"]=len(payload.encode("ascii"))
        # Upsert state as one object (watermark, model, diagnostic journal together).
        # Existing workflow concurrency serializes all writers.
        store.http(store.base+"swml_online_state?on_conflict=id",method="POST",
                   headers={**store.headers,"Prefer":"resolution=merge-duplicates,return=minimal"},
                   payload={"id":1,"version":STATE_VERSION,"payload":payload,"updated_at":now.isoformat()})
        write_json(path,rounded(output))
        for s in output["sources"]:
            print(json.dumps({k:s[k] for k in ("source","available","learned","added","persistence","quality","coverage")}))
        return 0
    except Exception as exc:
        print(f"Online ML unavailable: {type(exc).__name__}",file=sys.stderr)
        write_json(path,dict(schema=1,status="error",generated_at=now.isoformat(),
                             version=CONFIG["version"],config=CONFIG,features=FEATURES,sources=[]))
        return 1


if __name__=="__main__":
    sys.exit(main())
