/* WHO TO CONTACT, official registers (France, Italy): the adapters in scripts/contacts/harvest_fr_annuaire.py, harvest_francearchives.py and
   harvest_it_ipa.py, run on made-up records that have the shape the registers publish. No network, no real person. */
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const py = (code, input) => JSON.parse(execFileSync("python3", ["-c", `import json, sys\nsys.path.insert(0, "scripts")\nfrom contacts import core, harvest_fr_annuaire as fa, harvest_francearchives as ar, harvest_it_ipa as ipa\n${code}`],
  { cwd: ROOT, input: JSON.stringify(input ?? null), encoding: "utf8" }));

const dumps = (o) => JSON.stringify(o);
const ADDR = (lat, lon) => dumps([{ type_adresse: "Adresse", complement1: "", complement2: "", numero_voie: "1 place de la Mairie", code_postal: "18200", nom_commune: "Saint-Satur", latitude: lat, longitude: lon },
  { type_adresse: "Adresse postale", numero_voie: "BP 4", code_postal: "18200", nom_commune: "Saint-Satur", latitude: "", longitude: "" }]);
const ANNUAIRE = [
  { id: "m1", nom: "Mairie - Saint-Satur", pivot: dumps([{ type_service_local: "mairie", code_insee_commune: ["18233"] }]), adresse: ADDR("47.33", "2.86"),
    telephone: dumps([{ valeur: "+33 2 48 54 12 34", description: "" }]), adresse_courriel: "mairie@saint-satur.example;jean.dupont@saint-satur.example",
    site_internet: dumps([{ libelle: "", valeur: "https://saint-satur.example/" }]), plage_ouverture: dumps([{ nom_jour_debut: "Lundi", nom_jour_fin: "Lundi", valeur_heure_debut_1: "09:00:00", valeur_heure_fin_1: "12:00:00" }]),
    formulaire_contact: "https://saint-satur.example/contact", url_service_public: "https://lannuaire.service-public.gouv.fr/x/m1", partenaire: null, copyright: "Direction de l'information légale et administrative (Premier ministre)", version_type: "Publiable" },
  { id: "a1", nom: "Archives départementales - Cher", pivot: dumps([{ type_service_local: "ad", code_insee_commune: ["18033"] }]), adresse: ADDR("47.08", "2.39"),
    telephone: dumps([{ valeur: "02 48 55 82 82", description: "" }]), adresse_courriel: "archives@cher.example", site_internet: null,
    plage_ouverture: dumps([{ nom_jour_debut: "Mardi", nom_jour_fin: "Vendredi", valeur_heure_debut_1: "09:00:00", valeur_heure_fin_1: "12:00:00", valeur_heure_debut_2: "13:30:00", valeur_heure_fin_2: "17:00:00", commentaire: "sur rendez-vous le lundi" }]),
    formulaire_contact: null, url_service_public: "https://lannuaire.service-public.gouv.fr/x/a1", partenaire: null, copyright: "Direction de l'information légale et administrative (Premier ministre)", version_type: "Publiable" },
  { id: "p1", nom: "Mairie - Partner", pivot: dumps([{ type_service_local: "mairie", code_insee_commune: ["18000"] }]), adresse: ADDR("47", "2"), adresse_courriel: "info@partner.example", partenaire: "data_inclusion", copyright: "Ma Boussole Aidants via data.inclusion", version_type: "Publiable" },
  { id: "n1", nom: "Mairie - no position", pivot: dumps([{ type_service_local: "mairie", code_insee_commune: ["18001"] }]), adresse: dumps([{ numero_voie: "x", latitude: "", longitude: "" }]), adresse_courriel: "info@nopos.example", partenaire: null, copyright: "Direction de l'information légale et administrative (Premier ministre)", version_type: "Publiable" },
  { id: "c1", nom: "CAF - Cher", pivot: dumps([{ type_service_local: "caf" }]), adresse: ADDR("47", "2"), adresse_courriel: "info@caf.example", partenaire: null, copyright: "Direction de l'information légale et administrative (Premier ministre)", version_type: "Publiable" }];

test("France, annuaire de l'administration: a mairie and an archive become rows; a partner's record, a record with no position, other offices and a person's mailbox leave nothing", () => {
  const rows = py("print(json.dumps(sorted(fa.rows_from(json.load(sys.stdin)), key=lambda r: r['id'])))", ANNUAIRE);
  assert.deepEqual(rows.map((r) => r.id), ["fr-annuaire:a1", "fr-annuaire:m1"]);
  const [archive, hall] = rows;
  assert.equal(hall.kind, "town-hall");
  assert.deepEqual(hall.email, ["mairie@saint-satur.example"], "the second mailbox is a person's");
  assert.deepEqual(hall.tel, ["+33 2 48 54 12 34"]);
  assert.equal(hall.post, "1 place de la Mairie, 18200 Saint-Satur", "the postal-only address has no position and is not the place");
  assert.equal(hall.form, "https://saint-satur.example/contact");
  assert.equal(hall.hours, undefined, "town halls carry no opening times (size), archives and libraries do");
  assert.equal(archive.kind, "archive");
  assert.equal(archive.hours, "mar-ven 09:00-12:00 13:30-17:00 (sur rendez-vous le lundi)");
  assert.deepEqual([archive.y, archive.x], [47.08, 2.39]);
});

test("France, FranceArchives: a service becomes an archive row with its hours, a person's address and a line with no position are dropped", () => {
  const csv = `Id_FranceArchives,Nom_du_service,Identifiant_du_service,Courriel,Telephone,Adresse_postale,Adresse_du_service,Ville,Code_postal,Horaires_d_ouverture,Site_internet,Code_insee_commune,Latitude,Longitude,Lien_FranceArchives
1,Archives de Rennes,FRAC35238,archives@rennes.example,02.23.62.12.60,,18 avenue Jules-Ferry,Rennes,35000,Le lundi de 13h30 à 17h,http://www.archives.rennes.example/,35238,48.119676,-1.671044,https://francearchives.gouv.fr/fr/service/1
2,Archives de Arras,,m-morlet@ville-arras.example,03.21.50.50.50,,Hôtel de ville,Arras,62000,Sur rendez-vous,,62041,50.29,2.78,https://francearchives.gouv.fr/fr/service/2
3,Archives sans position,,archives@x.example,,,,,,,,,,,https://francearchives.gouv.fr/fr/service/3
`;
  const rows = py("print(json.dumps(sorted(ar.rows_from(json.load(sys.stdin)), key=lambda r: r['id'])))", csv);
  assert.deepEqual(rows.map((r) => r.id), ["francearchives:1", "francearchives:2"]);
  assert.deepEqual(rows[0].ids, ["fr-service:FRAC35238", "francearchives:1"]);
  assert.deepEqual(rows[0].email, ["archives@rennes.example"]);
  assert.equal(rows[0].post, "18 avenue Jules-Ferry, 35000 Rennes");
  assert.equal(rows[0].hours, "Le lundi de 13h30 à 17h");
  assert.equal(rows[1].email, undefined, "initial and surname: a person");
  assert.equal(rows[1].hours, "Sur rendez-vous");
});

test("Italy, IndicePA: a comune gets its ordinary mailbox (never the PEC), the telephone of its own AOO, and the point of its ISTAT code", () => {
  const out = py(`ente = lambda code, name, cat, istat, **kw: dict({"Codice_IPA": code, "Denominazione_ente": name, "Codice_Categoria": cat, "Codice_comune_ISTAT": istat, "CAP": "15040", "Indirizzo": "Piazza Umberto I, 1",
  "Nome_responsabile": "Mario", "Cognome_responsabile": "Rossi", "Sito_istituzionale": "www.comune.example.it"}, **kw)
enti = [ente("c_a", "Comune di Pietra Marazzi", "L6", "006123", Mail1="pietra@pec.example.it", Tipo_Mail1="Pec", Mail2="protocollo@comune.example.it", Tipo_Mail2="Altro", Mail3="mario.rossi@comune.example.it", Tipo_Mail3="Altro"),
        ente("c_b", "Comune di Solo Pec", "L6", "006124", Mail1="solopec@pec.example.it", Tipo_Mail1="Pec"),
        ente("c_c", "Comune senza punto", "L6", "999999", Mail1="x@y.example.it", Tipo_Mail1="Altro"),
        ente("c_d", "Consorzio di comuni", "L6", "006123", Mail1="c@y.example.it", Tipo_Mail1="Altro"),
        ente("u_a", "Università degli Studi di Prova", "L17", "006123", Mail1="urp@unipr.example.it", Tipo_Mail1="Altro"),
        ente("s_a", "Istituto Comprensivo 1", "L33", "006123", Mail1="s@y.example.it", Tipo_Mail1="Altro")]
aoo = "cod_amm\\tcod_aoo\\tTel\\tComune\\nc_a\\tA1\\t0131355124\\tPietra Marazzi\\nc_a\\tA2\\t099\\tAltrove\\nc_b\\tA1\\tnull\\tX\\n"
places = {"006123": ("Pietra Marazzi", 44.94265, 8.66854), "006124": ("Solo Pec", 44.5, 8.5)}
rows, counts = ipa.rows_from(enti, aoo, places)
print(json.dumps({"rows": sorted(rows, key=lambda r: r["id"]), "counts": dict(counts)}))`);
  assert.deepEqual(out.rows.map((r) => r.id), ["ipa:c_a", "ipa:c_b", "ipa:u_a"]);
  const [hall, pec, uni] = out.rows;
  assert.deepEqual(hall.email, ["protocollo@comune.example.it"], "the PEC and the named person's mailbox are not kept");
  assert.deepEqual(hall.tel, ["0131355124"], "the AOO in the comune itself");
  assert.deepEqual([hall.y, hall.x], [44.94265, 8.66854]);
  assert.equal(hall.web[0], "https://www.comune.example.it");
  assert.equal(JSON.stringify(hall).includes("Rossi"), false, "the responsabile is never read in");
  assert.equal(pec.email, undefined);
  assert.equal(pec.kind, "town-hall");
  assert.equal(uni.kind, "university");
  assert.equal(out.counts["only a PEC"], 1);
  assert.equal(out.counts["no position"], 1);
});

test("Italy, ISTAT boundaries: a comune's point is the centroid of its largest part (holes off), joined on the ISTAT code, from a shapefile read with the standard library", () => {
  const out = py(`import io, math, struct, zipfile
def shp(polys):
    recs = b""
    for i, rings in enumerate(polys, 1):
        pts = [p for r in rings for p in r]
        parts = []; n = 0
        for r in rings: parts.append(n); n += len(r)
        body = struct.pack("<i4d2i", 5, min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts), len(rings), len(pts)) + struct.pack(f"<{len(parts)}i", *parts) + b"".join(struct.pack("<2d", *p) for p in pts)
        recs += struct.pack(">2i", i, len(body) // 2) + body
    return b"\\0" * 100 + recs
def dbf(rows):
    fields = [("PRO_COM_T", 6), ("COMUNE", 30)]
    head = struct.pack("<4xIHH", len(rows), 32 + 32 * len(fields) + 1, 1 + sum(s for _, s in fields)) + b"\\0" * 20
    for name, size in fields: head += name.encode().ljust(11, b"\\0") + b"C" + b"\\0" * 4 + bytes([size]) + b"\\0" * 15
    return head + b"\\r" + b"".join(b" " + c.encode().ljust(6) + n.encode("utf-8").ljust(30) for c, n in rows)
cw = lambda x0, y0, x1, y1: [(x0, y0), (x0, y1), (x1, y1), (x1, y0), (x0, y0)]       # clockwise = outer ring
ccw = lambda x0, y0, x1, y1: [(x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0)]      # counter-clockwise = hole
L = [(500000, 5000000), (500000, 5003000), (501000, 5003000), (501000, 5001000), (503000, 5001000), (503000, 5000000), (500000, 5000000)]   # an L-shape, clockwise
polys = [[cw(500000, 5000000, 502000, 5002000), cw(600000, 5000000, 600100, 5000100)],                                                     # a big part and a speck
         [cw(500000, 5000000, 504000, 5004000), ccw(500500, 5000500, 501500, 5001500)],                                                # a square with a hole off its centre
         [L]]
z = io.BytesIO()
with zipfile.ZipFile(z, "w") as f:
    f.writestr("Com01012026_g/Com01012026_g_WGS84.shp", shp(polys))
    f.writestr("Com01012026_g/Com01012026_g_WGS84.dbf", dbf([("001001", "Agliè"), ("001002", "Ring"), ("001003", "Ell")]))
got = ipa.istat_comuni(z.getvalue())
# the same point forward-projected by an independent series must come back
def fwd(lat, lon):
    a, f, k0 = 6378137.0, 1 / 298.257223563, 0.9996; n = f / (2 - f); A = a / (1 + n) * (1 + n**2 / 4 + n**4 / 64)
    al = (n / 2 - 2 * n**2 / 3 + 5 * n**3 / 16 + 41 * n**4 / 180, 13 * n**2 / 48 - 3 * n**3 / 5 + 557 * n**4 / 1440, 61 * n**3 / 240 - 103 * n**4 / 140, 49561 * n**4 / 161280)
    phi, lam = math.radians(lat), math.radians(lon - 9.0)
    t = math.sinh(math.atanh(math.sin(phi)) - 2 * math.sqrt(n) / (1 + n) * math.atanh(2 * math.sqrt(n) / (1 + n) * math.sin(phi)))
    xi, eta = math.atan2(t, math.cos(lam)), math.atanh(math.sin(lam) / math.sqrt(1 + t * t))
    return (500000 + k0 * A * (eta + sum(c * math.cos(2 * j * xi) * math.sinh(2 * j * eta) for j, c in enumerate(al, 1))),
            k0 * A * (xi + sum(c * math.sin(2 * j * xi) * math.cosh(2 * j * eta) for j, c in enumerate(al, 1))))
back = [ipa.utm32n_to_lonlat(*fwd(la, lo)) for la, lo in ((45.07, 7.68), (41.89, 12.49), (37.5, 15.08), (46.5, 11.35))]
print(json.dumps({"got": got, "back": back, "xy": [ipa.polygon_point(p) for p in polys]}))`);
  assert.deepEqual(Object.keys(out.got).sort(), ["001001", "001002", "001003"], "joined on the code");
  assert.equal(out.got["001001"][0], "Agliè", "names read as UTF-8");
  assert.deepEqual(out.xy[0], [501000, 5001000, false], "the largest part only: the speck 100 km east does not pull the centre");
  assert.equal(out.xy[1][2], false);
  assert.ok(Math.abs(out.xy[1][0] - 502066.6667) < 1e-3 && Math.abs(out.xy[1][1] - 5002066.6667) < 1e-3, "a hole is taken off the area: the centroid moves away from it");
  assert.equal(out.xy[2][2], true, "the centroid of an L lies in its notch: the point is moved into the L");
  assert.ok(out.xy[2][0] <= 501000 || out.xy[2][1] <= 5001000);
  [[45.07, 7.68], [41.89, 12.49], [37.5, 15.08], [46.5, 11.35]].forEach(([la, lo], i) => {
    assert.ok(Math.abs(out.back[i][0] - la) < 1e-7 && Math.abs(out.back[i][1] - lo) < 1e-7, `UTM 32N back to latitude and longitude at ${la},${lo}`);
  });
});

test("Italy, ISTAT boundaries: a centroid that falls outside a crescent-shaped comune is moved onto the comune", () => {
  const out = py(`crescent = [(0, 0), (0, 10), (10, 10), (10, 9), (1, 9), (1, 1), (10, 1), (10, 0), (0, 0)]   # a C: its centroid is in the gap
print(json.dumps(ipa.polygon_point([crescent])))`);
  assert.equal(out[2], true);
  assert.ok(out[0] > 0 && out[0] < 10 && out[1] > 0 && out[1] < 10);
  assert.ok(out[0] < 1 || out[1] > 9 || out[1] < 1, "a point of the comune itself, not the gap");
});

test("the opening-times field: kept as the source words it, bounded, and it alone makes no row", () => {
  const out = py(`a = core.make_row({"id": "x:1", "kind": "archive", "name": "Archive", "y": 1, "x": 2, "email": ["archives@a.example"], "hours": "  lun   9h-12h \\n"})
b = core.make_row({"id": "x:2", "kind": "archive", "name": "Archive", "y": 1, "x": 2, "hours": "lun 9h-12h"})
c = core.make_row({"id": "x:3", "kind": "archive", "name": "Archive", "y": 1, "x": 2, "tel": ["+33 1 23 45 67 89"], "hours": "x" * 900})
print(json.dumps({"a": a, "b": b, "c": len(c["hours"])}))`);
  assert.equal(out.a.hours, "lun 9h-12h");
  assert.equal(out.b, null, "opening times are not a way to write or ring");
  assert.equal(out.c, 300);
});

/* /data/ MUST NAME EVERY LICENCE THE CONTACTS LAYER SERVES. A register whose licence is not on the page leaves a reuser unable to
   tell what they are taking on. Each licence in data/contacts/sources.json (every source that is stored) is matched here to the
   phrase /data/ uses for it; a licence this table does not know fails too, so a new kind of licence is a deliberate edit, in both
   places, and never a silent omission. */
test("/data/ names the licence of every stored source in data/contacts/sources.json", async () => {
  const { readFileSync } = await import("node:fs");
  const sources = JSON.parse(readFileSync(path.join(ROOT, "data", "contacts", "sources.json"), "utf8")).sources;
  const page = readFileSync(path.join(ROOT, "site", "src", "pages", "data.astro"), "utf8");
  const KNOWN = [
    [/ODbL/i, "ODbL 1.0"],
    [/\bCC0\b/, "CC0 1.0"],
    [/\bCC BY 4\.0\b/, "CC BY 4.0"],
    [/Licence Ouverte/i, "Licence Ouverte 2.0"],
    [/Public Domain Mark/i, "Public Domain Mark 1.0"],
    [/^Public domain/i, "Public domain, U.S. Government work"],
    [/opendata\.swiss/i, "opendata.swiss terms"],
    [/Open Government Licence - Canada/i, "Open Government Licence - Canada"],
    [/Open Government Licence v3\.0/i, "Open Government Licence v3.0"],
    [/AGE reuse conditions/i, "AGE conditions"],
    [/^Facts published by the institution about itself/, "Facts published by the institution about itself"],
  ];
  const problems = [];
  for (const [id, s] of Object.entries(sources)) {
    if (s.stored === false) continue;
    const lic = String(s.licence || "");
    const hits = KNOWN.filter(([re]) => re.test(lic));
    if (!lic) problems.push(`${id}: no licence declared`);
    else if (!hits.length) problems.push(`${id}: licence "${lic}" is not one this test knows; add it to /data/ and to KNOWN`);
    for (const [, phrase] of hits) if (!page.includes(phrase)) problems.push(`${id}: licence "${lic}" is not named on /data/ (expected the words "${phrase}")`);
  }
  assert.deepEqual(problems, []);
});

/* Wikidata's contacts are served from contacts/open/ next to the registers; /data/ must say in so many words that they are
   Wikidata facts under CC0 1.0, and this fails the moment the line goes, whatever other CC0 text the page still carries. */
test("/data/ carries the CC0 line for the Wikidata contacts", async () => {
  const { readFileSync } = await import("node:fs");
  const sources = JSON.parse(readFileSync(path.join(ROOT, "data", "contacts", "sources.json"), "utf8")).sources;
  assert.equal(sources.wikidata.stored, true, "wikidata is a stored contacts source");
  assert.match(sources.wikidata.licence, /CC0/);
  const page = readFileSync(path.join(ROOT, "site", "src", "pages", "data.astro"), "utf8");
  assert.match(page.replace(/\s+/g, " "), /contacts from Wikidata[^]*?Wikidata facts, CC0 1\.0/);
});
