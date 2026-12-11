#!/usr/bin/env python3
"""The Wikidata place-name harvest, on recorded results: the join refuses what it must, the dates are exact years, and
what is written goes through scripts/place_names.py and nothing else.

    python3 scripts/test-harvest-place-names-wikidata.py
"""
import importlib.util, json, os, sys, tempfile, unittest, argparse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
spec = importlib.util.spec_from_file_location("h", os.path.join(ROOT, "scripts", "harvest-place-names-wikidata.py"))
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)
import place_names as pn  # noqa: E402

FX = json.load(open(os.path.join(ROOT, "data", "_fixtures", "wikidata-place-names.json"), encoding="utf-8"))
SETTLEMENT, ADMIN = set(FX["settlement"]) | set(FX["settlementExtra"]), set(FX["admin"])
CLASSES = {"settlement": SETTLEMENT, "admin": ADMIN, "level": {k: {"Q15284"} for k in h.LEVEL_ROOTS}}


class Harvest(unittest.TestCase):
    def setUp(self):
        self.items = h.items_from_rows(FX["labelRows"])
        self.places = {p["id"]: p for p in FX["places"]}
        self.sts = h.statements_from_rows(FX["statementRows"])

    def join(self, pid):
        return h.join_place(self.places[pid], self.items, CLASSES)

    def test_years_are_exact_or_nothing(self):
        self.assertEqual(h.year_of("1945-05-03T00:00:00Z", "11"), 1945)
        self.assertEqual(h.year_of("1945-01-01T00:00:00Z", "9"), 1945)
        self.assertIsNone(h.year_of("1700-01-01T00:00:00Z", "7"))     # a century is not a year
        self.assertIsNone(h.year_of("1940-01-01T00:00:00Z", "8"))     # nor a decade
        self.assertIsNone(h.year_of("-0100-01-01T00:00:00Z", "9"))    # nor BCE
        self.assertIsNone(h.year_of("1945-01-01T00:00:00Z", None))

    def test_join_wants_country_distance_and_type(self):
        self.assertEqual(self.join("rijeka")[0], "Q1647")             # the Slovene «Rijeka» (SI) is not the one
        self.assertEqual(self.join("rovinj")[0], "Q5316")
        self.assertEqual(self.join("motovun")[0], "Q998826")          # an administrative item is accepted
        self.assertEqual(self.join("gaj")[0], None)                   # two candidates: ambiguous, left alone
        self.assertEqual(self.join("gaj")[2], "ambiguous")

    def test_tie_break_is_by_type_only(self):
        # a settlement and an administrative item of one name at one point: an ordinary place is the settlement,
        # a level place the administrative item, and two of the same kind stay ambiguous
        rows = [dict(r) for r in FX["labelRows"] if "Rijeka" in r["lab"]["value"] and "SI" not in r["cc"]["value"]]
        twin = dict(rows[0], item={"type": "uri", "value": "http://www.wikidata.org/entity/Q9999994"}, t={"type": "uri", "value": "http://www.wikidata.org/entity/Q15284"})
        items = h.items_from_rows(rows + [twin])
        p = self.places["rijeka"]
        self.assertEqual(h.join_place(p, items, CLASSES)[0], "Q1647")
        self.assertEqual(h.join_place(dict(p, level="county"), items, CLASSES)[0], "Q9999994")      # only Q15284 is a county here
        self.assertEqual(h.join_place(dict(p, level="canton"), items, CLASSES)[0], None)            # a level we cannot class: no join
        twin2 = dict(rows[0], item={"type": "uri", "value": "http://www.wikidata.org/entity/Q9999995"})
        self.assertEqual(h.join_place(p, h.items_from_rows(rows + [twin, twin2]), CLASSES)[2], "ambiguous")

    def test_join_refuses_a_far_point(self):
        far = dict(self.places["rovinj"], lat=46.5)
        self.assertEqual(h.join_place(far, self.items, CLASSES)[0], None)

    def test_join_refuses_a_wrong_type(self):
        for it in self.items.values():
            it["types"] = {"Q5"}                                      # a person
        self.assertEqual(self.join("rijeka")[0], None)

    def test_statements(self):
        names = {(s["name"], s["lang"], s["from"], s["to"]) for s in self.sts}
        self.assertIn(("Fiume", "it", 1919, 1945), names)
        self.assertIn(("Fiume", "de", None, 1919), names)
        self.assertIn(("Cibalae", "la", 9, 441), names)
        self.assertFalse(any(s["name"] == "Vinkovac" for s in self.sts))   # century precision: dropped

    def test_plan_skips_current_and_held(self):
        fk = pn.sv.form_key
        take, skip = h.plan_rows(self.places["rijeka"], "Q1647", [s for s in self.sts if s["item"] == "Q1647"],
                                 [{"name": "Fiume", "status": "attested", "from": 1779, "to": 1945}], fk)
        self.assertEqual(take, [])                                            # both Fiume rows overlap the one held
        self.assertEqual(skip["is the current name"], 1)                      # Rijeka (hr) from 1945
        self.assertEqual(skip["already held, same period"], 2)
        take, skip = h.plan_rows(self.places["rijeka"], "Q1647", [s for s in self.sts if s["item"] == "Q1647"], [], fk)
        self.assertEqual([(t["name"], t["lang"]) for t in take], [("Fiume", "de")])   # the later Italian one overlaps it
        self.assertEqual(skip["same name twice in Wikidata"], 1)
        take, _ = h.plan_rows(self.places["rovinj"], "Q5316", [s for s in self.sts if s["item"] == "Q5316"], [], fk)
        self.assertEqual({t["kind"] for t in take if t["lang"] == "uk"}, {"exonym"})   # not a Croatian form
        self.assertEqual({t["kind"] for t in take if t["lang"] == "it"}, {"official"})

    def test_apply_goes_through_the_tool(self):
        """Write into a throwaway catalogue with place_names._add; nothing else touches the file."""
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "place-names.json")
            json.dump({"name": "t", "licence": "CC0", "note": "t", "statuses": pn.STATUSES, "kinds": pn.KINDS, "places": []}, open(path, "w"))
            old = pn.CAT
            pn.CAT = path
            try:
                take, _ = h.plan_rows(self.places["motovun"], "Q998826", [s for s in self.sts if s["item"] == "Q998826"], [], pn.sv.form_key)
                for t in take:
                    pn._add(argparse.Namespace(place="motovun", name=t["name"], from_=t["from"], to=t["to"], lang=t["lang"],
                                               kind=t["kind"], regime=None, source=h.source_for(t)))
                cat = pn.load(path)
                self.assertEqual(pn.validate(cat, pn.atlas_places()), [])
                n = cat["places"][0]["names"]
                self.assertEqual([(x["name"], x["to"], x["status"], x["sources"][0]["url"]) for x in n],
                                 [("Montona", 1945, "attested", "https://www.wikidata.org/wiki/Q998826")])
            finally:
                pn.CAT = old

    def test_a_forbidden_name_is_refused_not_forced(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "place-names.json")
            json.dump({"name": "t", "licence": "CC0", "note": "t", "statuses": pn.STATUSES, "kinds": pn.KINDS, "places": []}, open(path, "w"))
            old = pn.CAT
            pn.CAT = path
            try:
                with self.assertRaises(SystemExit):                      # a name that is the place's own current name
                    pn._add(argparse.Namespace(place="rijeka", name="Rijeka", from_=1945, to=None, lang="hr", kind="official",
                                               regime=None, source="Wikidata Q1647|https://www.wikidata.org/wiki/Q1647"))
            finally:
                pn.CAT = old


if __name__ == "__main__":
    unittest.main(verbosity=2)
