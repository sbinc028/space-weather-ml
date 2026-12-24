import json
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path
from ml.online import WARMUP, advance, replay, NAMES
from ml.online_publish import generate, encode, restore, STATE_VERSION, main
from ml.synthetic import scenario, evaluate
from ml.publish import generate as batch_generate, write_json
from test_ml import fixture,NOW


class OnlineTests(unittest.TestCase):
    def test_preprocessing_and_causality(self):
        points=scenario("stable", WARMUP+3)
        m=replay(points[:WARMUP])
        future=points[WARMUP]
        scaled=m.transform(future["x"])
        self.assertTrue(all(0 <= v <= 1 for v in scaled.values()))
        prior=m.forest.score_one(scaled)
        ref=list(m.reference)
        self.assertEqual(m.step(future)["score"],prior)
        self.assertEqual(m.journal[-1]["ref"],ref)
        self.assertIsNotNone(m.journal[-1]["flag"])
        self.assertTrue(all(p["score"] is None for p in m.journal[:WARMUP]))
        self.assertEqual(set(m.transform([1e20]*7).values()),{1.})
        self.assertEqual(list(m.transform([1e20]*7)),NAMES)

    def test_resume_exactly_and_duplicates(self):
        points=scenario("shift")
        whole=replay(points)
        prefix=replay(points[:650])
        saved=encode({"A":prefix})
        state,status=restore({"version":STATE_VERSION,"payload":saved})
        self.assertEqual(status,"restored")
        model,status,added=advance(state["A"],points,0,points[-1]["t"]+1800)
        self.assertEqual(status,"restored")
        self.assertEqual(added,len(points)-650)
        self.assertEqual(model.journal,whole.journal)
        model,status,added=advance(model,points,0,points[-1]["t"]+1800)
        self.assertEqual(added,0)
        self.assertEqual(model.journal,whole.journal)
        self.assertEqual(model.transform(points[-1]["x"]),whole.transform(points[-1]["x"]))

    def test_late_gap_and_correction(self):
        points=scenario("stable",400)
        missing=points[:100]+points[110:300]
        m=replay(missing)
        late,state,added=advance(m,points,0,points[-1]["t"]+1800)
        self.assertEqual(state,"replayed_correction")
        self.assertEqual(added,len(points))
        self.assertEqual(late.journal,replay(points).journal)
        changed=list(points)
        changed[120]={**points[120],"x":[value+1 for value in points[120]["x"]]}
        corrected,state,_=advance(late,changed,0,points[-1]["t"]+1800)
        self.assertEqual(state,"replayed_correction")
        self.assertEqual(corrected.journal,replay(changed).journal)
        # New samples after a gap don't reset unless older data actually changed.
        prefix=replay(points[:100])
        gap,state,_=advance(prefix,points[:100]+points[110:],0,points[-1]["t"]+1800)
        self.assertEqual(state,"restored")
        self.assertTrue(gap.journal[100]["gap"])

    def test_grace_and_compatibility(self):
        p=scenario("stable",40)
        model,status,added=advance(None,p,0,p[-1]["t"])
        self.assertEqual(added,34)
        self.assertEqual(model.watermark,p[-7]["t"])
        self.assertEqual(restore({"version":"wrong","payload":"bad"}),({},"incompatible_replay"))
        self.assertEqual(restore({"version":STATE_VERSION,"payload":"bad"}),({},"invalid_state_replay"))

    def test_synthetic_scenarios(self):
        results={k:evaluate(k) for k in ("stable","spike","gradual","shift","temporary","missing")}
        self.assertEqual(results["stable"]["learned"],1200)
        self.assertEqual(results["missing"]["learned"],1180)
        self.assertEqual(results["missing"]["gap_count"],1)
        self.assertTrue(any("speed" in e["features"] for e in results["shift"]["signals"]))
        self.assertTrue(any("speed" in e["features"] for e in results["gradual"]["signals"]))
        self.assertFalse(any("speed" in e["features"] for e in results["stable"]["signals"]))
        # An isolated spike need not be flagged or trigger sustained drift.
        normal=replay(scenario("stable",601)).journal[-1]
        spike=replay(scenario("spike",601)).journal[-1]
        self.assertGreater(spike["score"],normal["score"])
        self.assertFalse("speed" in spike["drift"])
        self.assertEqual(results["shift"],evaluate("shift"))

    def test_publication_replay_and_spacecraft(self):
        rows=fixture(900)+fixture(20,source="ACE")
        models={}
        batch_generate(rows,NOW,models)
        state={}
        output=generate(rows,NOW,state,models,"initialized")
        a,b=output["sources"]
        self.assertEqual(a["source"],"ACE")
        self.assertEqual(a["status"],"warming_up")
        self.assertEqual(b["status"],"ready")
        self.assertEqual(a["learned"],15)
        self.assertEqual(b["learned"],895)
        self.assertIsNot(state["ACE"],state["DSCOVR"])
        self.assertGreater(b["replay"]["comparison"]["n"],0)
        self.assertEqual(sum(b["replay"]["comparison"]["agreement"].values()),b["replay"]["comparison"]["n"])
        self.assertEqual(b["comparison"]["n"],b["replay"]["comparison"]["n"])
        self.assertLessEqual(sum(len(s["points"]) for s in output["sources"]),6000)
        with tempfile.TemporaryDirectory() as root:
            out=Path(root)/"online.json"
            write_json(out,output)
            self.assertNotIn('"sig"',out.read_text())
            self.assertNotIn('"payload"',out.read_text())
            self.assertEqual(json.loads(out.read_text())["schema"],1)

    def test_durable_store_roundtrip(self):
        rows=fixture(350)
        class FakeStore:
            base="test/"
            headers={}
            record=None
            def http(self,url,method="GET",headers=None,payload=None):
                if "rpc/" in url:
                    return rows
                if method=="POST":
                    self.record=json.loads(json.dumps(payload))
                    return None
                return [self.record] if self.record else []
        store=FakeStore()
        with tempfile.TemporaryDirectory() as root:
            out=Path(root)/"online.json"
            with patch("ml.online_publish.Store",return_value=store),patch("ml.online_publish.datetime") as clock,patch("sys.argv",["ml.online_publish",str(out)]):
                clock.now.return_value=NOW
                self.assertEqual(main(),0)
                first=json.loads(out.read_text())["sources"][0]
                self.assertEqual(first["added"],345)
                self.assertEqual(first["persistence"],"initialized")
                self.assertEqual(main(),0)
                second=json.loads(out.read_text())["sources"][0]
                self.assertEqual(second["added"],0)
                self.assertEqual(second["learned"],first["learned"])
                self.assertEqual(second["persistence"],"restored")
                self.assertNotIn(store.record["payload"],out.read_text())

    def test_failure_isolation(self):
        with tempfile.TemporaryDirectory() as root:
            out=Path(root)/"online.json"
            with patch("ml.online_publish.Store",side_effect=RuntimeError("secret")),patch("sys.argv",["ml.online_publish",str(out)]):
                self.assertEqual(main(),1)
            self.assertEqual(json.loads(out.read_text())["status"],"error")
            self.assertNotIn("secret",out.read_text())

if __name__=="__main__":
    unittest.main()
