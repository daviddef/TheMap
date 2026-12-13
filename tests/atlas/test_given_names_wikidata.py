#!/usr/bin/env python3
"""Fixture test for scripts/harvest-given-names-wikidata.py. No network, nothing written. Python 3 standard library only.

    python3 tests/atlas/test_given_names_wikidata.py

It builds a small Wikidata-shaped graph (Giovanni / Joannes / Zuane / Janez ..., a Hungarian pet form that is not the Slavic
name, a one-way edge, a Cyrillic label, a clique with no anchor, a pair) and holds the planner to what the catalogue's
rules allow: a form joins a family only where one of its mutual neighbours is already held there in the same language,
Latin-script only, one form in one family, and what it writes passes the catalogue's own gate (no person, evidence on
every form, `lead` for a language fact).
"""
import importlib.util, os, sys, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
spec = importlib.util.spec_from_file_location("harvest_gn_wd", os.path.join(ROOT, "scripts", "harvest-given-names-wikidata.py"))
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)


class Harvest(unittest.TestCase):
    def test_selftest(self):
        h.selftest()

    def test_status_and_evidence(self):
        cat, nodes, edges, want = h.fixture()
        pl = h.plan(cat, nodes, edges, want)
        self.assertTrue(pl["adds"])
        m = h.wikidata_member(pl["adds"][0], "2026-12-11")
        self.assertEqual(m["status"], "lead")
        self.assertEqual(m["evidence"][0]["kind"], "source")
        self.assertTrue(m["evidence"][0]["ref"].startswith("wikidata:Q"))

    def test_latin_rule(self):
        self.assertEqual([f for f, _, _ in h.latin_case_forms("Carolus")], ["Caroli", "Carolo", "Carolum"])
        self.assertEqual(h.latin_case_forms("Joannes"), [])

    def test_no_modulo_in_queries(self):
        # SPARQL has no % operator: a chunk is chosen by the item's last digits
        self.assertNotIn("%", h.q_edges("Q12308941", "7"))
        self.assertNotIn("%", h.q_nodes("07"))


if __name__ == "__main__":
    unittest.main()
