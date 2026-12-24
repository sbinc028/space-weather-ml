import json
import tempfile
import unittest
from unittest.mock import patch
from datetime import datetime, timezone, timedelta
from pathlib import Path
import numpy as np
import joblib
from ml.features import prepare, STEP
from ml.model import fit, score, split, intervals, robust, compare
from ml.publish import generate, load_cache, CACHE_VERSION, write_json

NOW = datetime(2026,1,10,12,tzinfo=timezone.utc)


def fixture(n=900, source="DSCOVR"):
    start=NOW-timedelta(days=5)
    rows=[]
    for i in range(n):
        t=start+timedelta(minutes=5*i)
        rows.extend([["wind",source,t.isoformat(),[400+15*np.sin(i/15)+i%3,5+i%7/10,100000+i%11*1000]],
                     ["mag",source,(t+timedelta(seconds=30)).isoformat(),[2,3,np.sin(i/13)*3,5+i%5/10]]])
    return rows


class MLTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows=fixture()
        cls.points,cls.quality=prepare(cls.rows,NOW)["DSCOVR"]
        cls.model=fit(cls.points)

    def test_features(self):
        p=self.points[0]
        self.assertAlmostEqual(p["raw"][-1],1.67262192369e-6*p["raw"][1]*p["raw"][0]**2)
        self.assertEqual(p["t"],max(p["observed"])//STEP*STEP+STEP)
        self.assertAlmostEqual(p["x"][1],np.log1p(p["raw"][1]))
        self.assertAlmostEqual(p["x"][5],self.rows[10][3][0]-self.rows[8][3][0])

    def test_order_and_duplicates(self):
        rows=self.rows+[self.rows[0]]
        points,q=prepare(rows[::-1],NOW)["DSCOVR"]
        self.assertEqual(points,self.points)
        self.assertEqual(q["duplicates"],1)

    def test_spacecraft_and_missing(self):
        rows=fixture(20)
        rows[1][1]="ACE"
        rows[14][3][0]=None
        result=prepare(rows,NOW)
        self.assertEqual(result["ACE"][0],[])
        self.assertEqual(result["DSCOVR"][1]["missing_pairs"],1)
        self.assertEqual(result["DSCOVR"][1]["invalid"],1)
        self.assertEqual(len(result["DSCOVR"][0]),8)

    def test_gap_and_causality(self):
        points,_=prepare(self.rows[:120],NOW)["DSCOVR"]
        self.assertEqual(points,self.points[:len(points)])
        _,q=prepare(self.rows[:20]+self.rows[22:40],NOW)["DSCOVR"]
        self.assertEqual(q["gaps"],1)

    def test_split_and_leakage(self):
        train,val,hold=split(self.points)
        self.assertLess(train[-1]["t"],val[0]["t"])
        self.assertLess(val[-1]["t"],hold[0]["t"])
        changed=[dict(p,x=[v+100 for v in p["x"]]) for p in hold]
        other=fit(train+val+changed)
        np.testing.assert_array_equal(other["median"],self.model["median"])
        self.assertEqual(other["thresholds"],self.model["thresholds"])
        np.testing.assert_array_equal(other["pca"].components_,self.model["pca"].components_)

    def test_reproducibility_and_synthetic_injection(self):
        model=fit(self.points)
        p=self.points[-1]
        extreme=dict(p,x=[1e6]*7)
        a,b=score([p,extreme],model)
        self.assertGreater(b["s"],a["s"])
        self.assertGreater(b["f"],a["f"])
        self.assertTrue(b["flags"][0])
        self.assertEqual(score([p,extreme],model),score([p,extreme],self.model))

    def test_constant_features(self):
        points=[dict(p,x=[p["x"][0]]+[1.]*6) for p in self.points]
        model=fit(points)
        self.assertTrue(np.all(model["scale"]>0))
        self.assertTrue(np.all(np.isfinite(robust(np.asarray([points[0]["x"]]),model))))

    def test_intervals(self):
        p=dict(t=300,flags=[True,False],s=5,f=.5)
        points=[p,dict(p,t=600),dict(p,t=900,flags=[False,False]),dict(p,t=1200),dict(p,t=1800)]
        self.assertEqual([x["count"] for x in intervals(points)],[2,1,1])
        self.assertEqual(compare(points)["minutes"],[20,0])

    def test_failure_isolation(self):
        from ml.publish import main
        with tempfile.TemporaryDirectory() as root:
            out=Path(root)/"ml.json"
            with patch("ml.publish.Store",side_effect=RuntimeError("secret")), patch("sys.argv",["ml.publish",str(out),str(Path(root)/"cache")]):
                self.assertEqual(main(),1)
            self.assertEqual(json.loads(out.read_text())["status"],"error")
            self.assertNotIn("secret",out.read_text())

    def test_warmup_and_publication(self):
        result,changed=generate(fixture(20),NOW,{})
        self.assertEqual(result["status"],"warming_up")
        self.assertFalse(changed)
        models={}
        result,changed=generate(self.rows,NOW,models)
        self.assertTrue(changed)
        self.assertEqual(result["status"],"ready")
        second,changed=generate(self.rows,NOW,models)
        self.assertFalse(changed)
        self.assertEqual(result,second)
        self.assertLessEqual(len(result["sources"][0]["points"]),2016)
        with tempfile.TemporaryDirectory() as root:
            path=Path(root)/"ml.json"
            write_json(path,result)
            self.assertEqual(json.loads(path.read_text())["status"],"ready")
            self.assertNotIn("SUPABASE_KEY",path.read_text())
            cache=Path(root)/"model"
            joblib.dump({"version":CACHE_VERSION,"models":models},cache)
            self.assertEqual(generate(self.rows,NOW,load_cache(cache))[0],result)
            joblib.dump({"version":"wrong","models":models},cache)
            self.assertEqual(load_cache(cache),{})


if __name__=="__main__":
    unittest.main()
