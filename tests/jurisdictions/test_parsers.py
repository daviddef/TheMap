#!/usr/bin/env python3
"""Fixture tests for scripts/jurisdictions.py (no network): the parsers on small pieces of the real sources, and the invariants of the data files.
    python3 -m unittest discover -s tests/jurisdictions
"""
import json, os, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import jurisdictions as J  # noqa: E402


class Poland(unittest.TestCase):
    def test_powiaty_and_gminy_with_shared_powiat(self):
        c = J.pl_item("miasta: Miasteczko Śląskie, Radzionków i Tarnowskie Góry oraz gminy: Krupski Młyn, Ożarowice i Zbrosławice w powiecie tarnogórskim", "śląskie")
        self.assertEqual([x["name"] for x in c], ["Miasteczko Śląskie", "Radzionków", "Tarnowskie Góry", "Krupski Młyn", "Ożarowice", "Zbrosławice"])
        self.assertTrue(all(x["within"] == "powiat tarnogórski, województwo śląskie" for x in c))

    def test_locative_with_two_words_and_double_hyphen(self):
        c = J.pl_item("gminy: Koluszki i Tuszyn w powiecie łódzkim wschodnim", "łódzkie")
        self.assertEqual(c[0]["within"], "powiat łódzki wschodni, województwo łódzkie")
        self.assertEqual(J.pl_item("powiaty: kędzierzyńsko--kozielski i nyski", "opolskie")[0]["name"], "kędzierzyńsko-kozielski")

    def test_city_with_powiat_rights(self):
        c = J.pl_item("miasta na prawach powiatu: Gdańsk, Gdynia i Sopot", "pomorskie")
        self.assertEqual([x["level"] for x in c], ["city with powiat rights"] * 3)


class Croatia(unittest.TestCase):
    def test_rowspan_grid(self):
        t = ('<table><tr><td>ZAGREBAČKA</td><td rowspan="3">DUGO SELO</td><td>Dugo Selo</td></tr>'
             '<tr><td></td><td>Brckovljani</td></tr><tr><td></td><td>Rugvica</td></tr>'
             '<tr><td></td><td>IVANIĆ-GRAD</td><td>Ivanić-Grad</td></tr></table>')
        g = J.table_grid(t)
        self.assertEqual(g[1], ["", "DUGO SELO", "Brckovljani"])
        self.assertEqual(g[3][1], "IVANIĆ-GRAD")
        self.assertEqual(J.hr_title("SVETI IVAN ZELINA"), "Sveti Ivan Zelina")


class Czechia(unittest.TestCase):
    def test_okres_names(self):
        self.assertEqual(J.cz_okres("JABLONEC NAD NISOU"), "Jablonec nad Nisou")
        self.assertEqual(J.cz_okres("PLZEŇ - SEVER"), "Plzeň-sever")
        self.assertEqual(J.cz_okres("FRÝDEK - MÍSTEK"), "Frýdek-Místek")


class DataFiles(unittest.TestCase):
    def test_every_set_has_source_licence_and_covers(self):
        d = os.path.join(ROOT, "data", "jurisdictions")
        files = [f for f in os.listdir(d) if f.endswith(".json") and not f.startswith("_")] if os.path.isdir(d) else []
        self.assertTrue(files)
        for f in files:
            doc = json.load(open(os.path.join(d, f), encoding="utf-8"))
            self.assertEqual(doc["country"], f[:-5])
            for s in doc["sets"]:
                self.assertTrue(s["source"]["urls"] and s["source"]["licence"] and s["statement"] and s["limits"])
                ids = [o["id"] for o in s["offices"]]
                self.assertEqual(len(ids), len(set(ids)), f"duplicate office id in {f}")
                for o in s["offices"]:
                    self.assertTrue(o["covers"], o["id"])
                    # no person: an office is an institution, never a named individual
                    self.assertNotIn("@", json.dumps(o))


if __name__ == "__main__":
    unittest.main()
