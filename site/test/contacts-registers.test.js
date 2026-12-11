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

test("Italy, IndicePA: a comune gets its ordinary mailbox (never the PEC), the telephone of its own AOO, and the GeoNames point of its ISTAT code", () => {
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

test("the opening-times field: kept as the source words it, bounded, and it alone makes no row", () => {
  const out = py(`a = core.make_row({"id": "x:1", "kind": "archive", "name": "Archive", "y": 1, "x": 2, "email": ["archives@a.example"], "hours": "  lun   9h-12h \\n"})
b = core.make_row({"id": "x:2", "kind": "archive", "name": "Archive", "y": 1, "x": 2, "hours": "lun 9h-12h"})
c = core.make_row({"id": "x:3", "kind": "archive", "name": "Archive", "y": 1, "x": 2, "tel": ["+33 1 23 45 67 89"], "hours": "x" * 900})
print(json.dumps({"a": a, "b": b, "c": len(c["hours"])}))`);
  assert.equal(out.a.hours, "lun 9h-12h");
  assert.equal(out.b, null, "opening times are not a way to write or ring");
  assert.equal(out.c, 300);
});
