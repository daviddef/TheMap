#!/usr/bin/env python3
"""Tests for scripts/held_by.py on a small fixture (no build, no network), and on the shipped data/jurisdictions files.
    python3 -m unittest discover -s tests/held_by
"""
import json, os, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import held_by as H  # noqa: E402


def hr_doc():
    office = lambda i, n, covers: {"id": i, "kind": "registry office", "name": n, "county": "Zagrebačka", "source_url": "https://example.invalid/nn", "covers": covers}
    return {"read": "2026-12-11", "sets": [{"id": "hr-matični-uredi", "source": {"title": "Uredba (fixture)"}, "offices": [
        office("hr-mu-a", "Matični ured A", [{"level": "matično područje", "name": "A", "within": "Z", "places": ["a1", "a2"]},
                                              {"level": "matično područje", "name": "B", "within": "Z"}]),
        office("hr-mu-c", "Matični ured C", [{"level": "matično područje", "name": "C", "within": "Z", "places": ["a1"]}])]}]}


def si_doc():
    ue = lambda slug, name, covers: {"id": "si-ue-" + slug, "kind": "administrative unit", "name": name, "slug": slug, "source_url": "https://example.invalid/ue/" + slug, "covers": covers}
    return {"read": "2026-12-11", "sets": [
        {"id": "si-archives-upravne-enote", "source": {"title": "Sklepi (fixture)"}, "offices": [
            {"id": "arh-1", "kind": "archive", "name": "Pokrajinski arhiv Uno", "act": "Uradni list RS 1/2000", "source_url": "https://example.invalid/act1",
             "covers": [{"level": "upravna enota", "name": "Šentjur pri Celju"}, {"level": "upravna enota", "name": "Brežice"}]},
            {"id": "arh-2", "kind": "archive", "name": "Pokrajinski arhiv Dos", "act": "Uradni list RS 2/2000", "source_url": "https://example.invalid/act2",
             "covers": [{"level": "upravna enota", "name": "Brežice"}]}]},
        {"id": "si-upravne-enote-obcine-naselja", "source": {"title": "gov.si (fixture)"}, "offices": [
            # the heading as the harvest kept it is not a name; the slug is the page's address
            ue("sentjur-pri-celju", "Upravna enota Občine in naselja Upravne enote UE Šentjur", [{"level": "občina", "name": "Šentjur", "places": ["s1"]}]),
            ue("brezice", "Upravna enota Občina in naselja Upravne enote Brežice", [{"level": "občina", "name": "Brežice", "places": ["s2"]}]),
            ue("trbovlje", "Upravna enota Občine in naselja", [{"level": "občina", "name": "Trbovlje", "places": ["s3"]}])]}]}


class Build(unittest.TestCase):
    def test_hr_place_gets_the_office_named_for_its_area_and_only_that(self):
        got = H.build({"HR": hr_doc()}, {"a1", "a2", "b1"})
        self.assertEqual([e["office"] for e in got["a2"]], ["Matični ured A"])
        self.assertEqual({e["office"] for e in got["a1"]}, {"Matični ured A", "Matični ured C"})
        self.assertNotIn("b1", got)       # an area with no joined place gives nothing to anyone
        e = got["a2"][0]
        self.assertEqual((e["kind"], e["read"], e["source"], e["url"]), ("register office", "2026-12-11", "Uredba (fixture)", "https://example.invalid/nn"))
        self.assertEqual(e["area"], "matično područje A")

    def test_si_unit_is_named_by_the_act_and_the_archive_comes_through_it(self):
        got = H.build({"SI": si_doc()}, {"s1", "s2", "s3"})
        self.assertEqual([e["office"] for e in got["s1"]], ["Upravna enota Šentjur pri Celju", "Pokrajinski arhiv Uno"])
        self.assertEqual(got["s1"][1]["via"], "Upravna enota Šentjur pri Celju")
        self.assertEqual(got["s1"][1]["source"], "founding act of Pokrajinski arhiv Uno, Uradni list RS 1/2000")

    def test_a_unit_two_archives_name_gets_no_line_not_a_guess(self):
        got = H.build({"SI": si_doc()}, {"s1", "s2", "s3"})
        self.assertNotIn("s2", got)       # Brežice is named by both archives: the unit's name is not settled, so no line, not a guess
        self.assertNotIn("s3", got)       # Trbovlje: no unit page named by the act, nothing is invented

    def test_a_join_to_a_place_the_atlas_lacks_stops_the_build(self):
        with self.assertRaises(SystemExit):
            H.build({"HR": hr_doc()}, {"a1"})

    def test_provider_link_and_contact_only_by_explicit_id(self):
        links = {"arh-1": {"provider": "prov-1", "reason": "x"}}
        got = H.build({"SI": si_doc()}, {"s1", "s2", "s3"}, links, {"prov-1": "own:prov-1"})
        a = got["s1"][1]
        self.assertEqual((a["provider"], a["contact"]), ("prov-1", "own:prov-1"))
        self.assertNotIn("provider", got["s1"][0])
        got = H.build({"SI": si_doc()}, {"s1", "s2", "s3"}, links, {})
        self.assertNotIn("contact", got["s1"][1])

    def test_contact_ids_need_a_way_to_write_or_ring(self):
        rows = [{"id": "own:a", "ids": ["provider:a"], "email": ["info@a.example"]}, {"id": "own:b", "ids": ["provider:b"], "web": ["https://b.example"]},
                {"id": "osm:1", "ids": ["osm:1"], "tel": ["+385 1 234 567"]}]
        self.assertEqual(H.contact_ids(rows), {"a": "own:a"})

    def test_nothing_says_nearest(self):
        got = H.build({"HR": hr_doc(), "SI": si_doc()}, {"a1", "a2", "s1", "s2"})
        self.assertEqual(H.problems({}, got), [])
        got["a1"][0]["note"] = "the nearest office"
        self.assertTrue(H.problems({}, got))


class ShippedData(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.places = {p["id"]: p for p in json.load(open(os.path.join(ROOT, "data", "places.json"), encoding="utf-8"))["places"]}
        cls.provs = {p["id"]: p for p in json.load(open(os.path.join(ROOT, "data", "providers.json"), encoding="utf-8"))["providers"]}
        cls.links = H.load_links()
        cls.got = H.build(H.load_docs(), set(cls.places), cls.links)

    def test_counts_stand_on_the_floors(self):
        floors = json.load(open(os.path.join(ROOT, "data", "_floors.json")))["floors"]
        n = H.place_counts(self.got, self.places)
        self.assertGreaterEqual(n["HR"]["places"], floors["heldByPlacesHR"])
        self.assertGreaterEqual(n["SI"]["places"], floors["heldByPlacesSI"])
        self.assertGreaterEqual(n["SI"]["archive"], floors["heldByArchivePlacesSI"])
        self.assertEqual(set(n), {"HR", "SI"})     # PL and CZ stay unwired

    def test_every_line_names_its_source_and_day_and_none_says_nearest(self):
        self.assertEqual(H.problems(H.load_docs(), self.got, self.places, set(self.provs), self.links), [])

    def test_every_place_gets_its_own_country_s_office(self):
        for pid, lst in self.got.items():
            cc = self.places[pid]["country"]
            for e in lst:
                self.assertIn(cc, ("HR", "SI"))
                self.assertEqual(e["kind"] == "register office", cc == "HR", pid)

    def test_links_point_at_the_same_institution_by_its_own_name(self):
        for oid, l in self.links.items():
            office = next(o for d in H.load_docs().values() for s in d["sets"] for o in s["offices"] if o["id"] == oid)
            self.assertTrue(self.provs[l["provider"]]["name"].startswith(office["name"]), oid)

    def test_a_slovenian_place_in_a_known_unit(self):
        e = self.got["municipality-of-vipava"]
        self.assertEqual([x["office"] for x in e], ["Upravna enota Ajdovščina", "Pokrajinski arhiv v Novi Gorici"])

    def test_a_croatian_place(self):
        self.assertEqual([x["office"] for x in self.got["lupoglav"]], ["Matični ured Dugo Selo"])


if __name__ == "__main__":
    unittest.main()
