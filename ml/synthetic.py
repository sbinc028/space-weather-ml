"""Small deterministic feature-level scenarios, not simulated NOAA instrument data."""
import json
import math
from .online import replay


def scenario(kind, n=1200):
    points=[]
    for i in range(n):
        if kind=="missing" and 600<=i<620:
            continue
        change = (200 if kind=="shift" and i>=600 else
                  (i-600)*.5 if kind=="gradual" and i>=600 else
                  400 if kind=="spike" and i==600 else
                  200 if kind=="temporary" and 600<=i<650 else 0)
        x=[400+3*math.sin(i/9)+change,1.8+.05*math.sin(i/8),11.5+.05*math.sin(i/11),
           5+.1*math.sin(i/10),.3*math.sin(i/13),change if i==600 else .3*math.sin(i/7),
           .15+.01*math.sin(i/17)]
        points.append(dict(t=300*(i+1),x=x,raw=x,observed=[i*300,i*300+30]))
    return points


def evaluate(kind):
    model=replay(scenario(kind))
    scored=[p for p in model.journal if p["score"] is not None]
    return dict(scenario=kind,learned=model.learned,scored=len(scored),
                flagged=sum(p["flag"] for p in scored),
                gap_count=sum(p["gap"] for p in model.journal),
                signals=[dict(sample=p["t"]//300-1,features=p["drift"]) for p in scored if p["drift"]])


if __name__=="__main__":
    for kind in ("stable","spike","gradual","shift","temporary","missing"):
        print(json.dumps(evaluate(kind)))
