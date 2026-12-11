# German-language regional newspaper Traueranzeigen portals, French carnet/avis de décès portals, Spanish esquelas, Italian necrologie.
LIV = " Recent notices may name living relatives; this catalogue lists the source, never a person."
NOTE_OPEN = "No cost is stated on the page; the notice listing opened to an unauthenticated reader with no sign-in, fee or paywall wording on the pages read."

ROWS = []

# ---- Germany / Austria: one regional-newspaper portal family ("Traueranzeigen Ihrer Region")
Q_DE = "Finden Sie hier Traueranzeigen, Todesanzeigen und Beileidsbekundungen aus Ihrer Tageszeitung"
DE = [
    # id-suffix, name, url (as opened), paper/region text, country, at
    ("sueddeutsche", "SZ-Gedenken, Traueranzeigen der Süddeutschen Zeitung", "https://trauer.sueddeutsche.de/", "the Süddeutsche Zeitung (Munich and Bavaria)", "DE", (48.1351, 11.5820, "Munich, Germany")),
    ("ruhrnachrichten", "Traueranzeigen Ruhr Nachrichten (sich-erinnern.de)", "https://trauer.ruhrnachrichten.de/", "the Ruhr Nachrichten (Dortmund and the Ruhr area)", "DE", (51.5136, 7.4653, "Dortmund, Germany")),
    ("hna", "Trauer.HNA.de, Traueranzeigen der Hessischen/Niedersächsischen Allgemeinen", "https://trauer.hna.de/", "the Hessische/Niedersächsische Allgemeine (Kassel and northern Hesse)", "DE", (51.3127, 9.4797, "Kassel, Germany")),
    ("ovb", "Traueranzeigen Oberbayerisches Volksblatt (trauer.ovb-online.de)", "https://trauer.ovb-online.de/", "the Oberbayerisches Volksblatt group (Rosenheim and Upper Bavaria)", "DE", (47.8561, 12.1289, "Rosenheim, Germany")),
    ("abendblatt", "Hamburger Trauer, Traueranzeigen des Hamburger Abendblatts", "https://trauer.abendblatt.de/", "the Hamburger Abendblatt (Hamburg)", "DE", (53.5511, 9.9937, "Hamburg, Germany")),
    ("tagesspiegel", "Tagesspiegel Trauer, Traueranzeigen", "https://trauer.tagesspiegel.de/", "the Tagesspiegel (Berlin)", "DE", (52.5200, 13.4050, "Berlin, Germany")),
    ("nordkurier", "Trauer Nordkurier, Traueranzeigen", "https://trauer.nordkurier.de/", "the Nordkurier (Mecklenburg-Vorpommern)", "DE", None),
    ("mainpost", "Main-Post Traueranzeigen", "https://trauer.mainpost.de/", "the Main-Post (Würzburg and Lower Franconia)", "DE", (49.7913, 9.9534, "Würzburg, Germany")),
    ("augsburger-allgemeine", "Traueranzeigen Augsburger Allgemeine", "https://trauer.augsburger-allgemeine.de/", "the Augsburger Allgemeine and its local editions (Augsburg and Bavarian Swabia)", "DE", (48.3705, 10.8978, "Augsburg, Germany")),
    ("schwarzwaelder-bote", "Traueranzeigen des Schwarzwälder Boten", "https://trauer.schwarzwaelder-bote.de/", "the Schwarzwälder Bote (Black Forest)", "DE", None),
    ("weser-kurier", "Weser-Kurier Trauer & Gedenken", "https://trauer.weser-kurier.de/", "the Weser-Kurier (Bremen)", "DE", (53.0793, 8.8017, "Bremen, Germany")),
    ("noz", "noz Trauerportal, Traueranzeigen der Neuen Osnabrücker Zeitung", "https://trauer.noz.de/", "the Neue Osnabrücker Zeitung (Osnabrück and the Emsland)", "DE", (52.2799, 8.0472, "Osnabrück, Germany")),
    ("general-anzeiger-bonn", "Traueranzeigen des Bonner General-Anzeigers", "https://trauer.general-anzeiger-bonn.de/", "the General-Anzeiger (Bonn)", "DE", (50.7374, 7.0982, "Bonn, Germany")),
    ("hildesheimer-allgemeine", "Trauerportal Hildesheimer Allgemeine Zeitung", "https://trauer.hildesheimer-allgemeine.de/", "the Hildesheimer Allgemeine Zeitung (Hildesheim)", "DE", (52.1508, 9.9511, "Hildesheim, Germany")),
    ("kreiszeitung", "trauer.kreiszeitung.de, Traueranzeigen", "https://trauer.kreiszeitung.de/", "the Kreiszeitung (south of Bremen)", "DE", None),
    ("op-online", "trauer-rheinmain.de, Traueranzeigen (Offenbach-Post and partners)", "https://trauer.op-online.de/", "the Offenbach-Post and partner titles (Rhine-Main)", "DE", (50.0956, 8.7761, "Offenbach am Main, Germany")),
    ("echo-online", "vrm-trauer.de, Traueranzeigen (Darmstädter Echo and partners)", "https://trauer.echo-online.de/", "the Darmstädter Echo and partner titles (Rhine-Main and Rhineland-Palatinate)", "DE", (49.8728, 8.6512, "Darmstadt, Germany")),
    ("schwaebische", "schwaebische.de Trauerportal, Traueranzeigen", "https://trauer.schwaebische.de/", "the Schwäbische Zeitung (Upper Swabia and Lake Constance)", "DE", (47.7819, 9.6117, "Ravensburg, Germany")),
    ("swp", "Südwest Presse Trauer, Traueranzeigen", "https://trauer.swp.de/", "the Südwest Presse (Ulm and eastern Württemberg)", "DE", (48.4011, 9.9876, "Ulm, Germany")),
    ("suedkurier", "SÜDKURIER Trauerportal, Traueranzeigen", "https://trauer.suedkurier.de/", "the SÜDKURIER (Konstanz, Lake Constance and the High Rhine)", "DE", (47.6779, 9.1732, "Konstanz, Germany")),
    ("rhein-zeitung", "rz-trauer.de, Traueranzeigen der Rhein-Zeitung", "https://trauer.rhein-zeitung.de/", "the Rhein-Zeitung (Koblenz and northern Rhineland-Palatinate)", "DE", (50.3569, 7.5890, "Koblenz, Germany")),
    ("kleinezeitung", "trauer.kleinezeitung.at, Traueranzeigen der Kleinen Zeitung", "https://trauer.kleinezeitung.at/", "the Kleine Zeitung (Styria and Carinthia)", "AT", (47.0707, 15.4395, "Graz, Austria")),
]
for suf, name, url, paper, cc, at in DE:
    ROWS.append(dict(
        id=("at-" if cc == "AT" else "de-") + "trauer-" + suf, name=name, url=url, kind="commercial", access="free", countries=[cc],
        what=f"The online death-notice (Traueranzeigen) portal for {paper}, one of a family of newspaper portals that share a layout: death notices and expressions of condolence from the paper's region, with memorial pages. I opened the home page only; I did not run a search or open a notice, so how far back notices stay online is not established." + LIV,
        quote=Q_DE, qsrc=url, note=NOTE_OPEN, at=at))

for r in ROWS:
    if r["id"] == "de-trauer-suedkurier":
        r["what"] = "The online death-notice portal of the SÜDKURIER (Konstanz, Lake Constance, the High Rhine and the Black Forest): death notices, obituaries (Nachrufe) and thank-you notices, which the page puts at over 50,000, with memorial pages. I opened the home page only; I did not search or open a notice." + LIV
        r["quote"] = "Finden Sie tagesaktuell über 50.000 Traueranzeigen, Nachrufe und Danksagungen aus dem Kreis Konstanz, Bodenseekreis, Linzgau, Schwarzwald und vom Hochrhein."

# ---- France: regional-newspaper carnet / avis-de-décès portals
Q_FR_A = "Consultez tous les avis de décès de votre région."
Q_FR_B = "Vous pouvez consulter les avis récents ou rechercher des hommages plus anciens en indiquant le nom d'un défunt ou le nom d'une commune proche dans le moteur de recherche ci-dessous."
Q_FR_C = "Souvenez-vous de la vie des amis et de la famille grâce à notre archive de nécrologies"
FR = [
    ("ouest-france", "Avis de décès Ouest-France", "https://avis-de-deces.ouest-france.fr/", "Ouest-France, Le Courrier de l'Ouest, Le Maine Libre and Presse Océan (Brittany, Pays de la Loire, Normandy)", "Et les avis d’obsèques plus anciens sont en libre consultation.", (48.1173, -1.6778, "Rennes, France"), "Cost stated on the page: older notices are in free consultation."),
    ("la-depeche", "Avis de décès La Dépêche du Midi", "https://avis-deces.ladepeche.fr/", "La Dépêche du Midi (Occitanie)", Q_FR_A, (43.6047, 1.4442, "Toulouse, France"), None),
    ("l-independant", "Avis de décès L'Indépendant", "https://avis-deces.lindependant.fr/", "L'Indépendant (Pyrénées-Orientales, Aude)", Q_FR_A, (42.6887, 2.8948, "Perpignan, France"), None),
    ("midi-libre", "Avis de décès Midi Libre", "https://avis-deces.midilibre.fr/", "Midi Libre (Languedoc)", Q_FR_A, (43.6108, 3.8767, "Montpellier, France"), None),
    ("centre-presse-aveyron", "Avis de décès Centre Presse Aveyron", "https://avis-deces.centrepresseaveyron.fr/", "Centre Presse Aveyron", Q_FR_A, (44.3500, 2.5750, "Rodez, France"), None),
    ("l-union", "Carnet L'Union, avis de décès", "https://carnet.lunion.fr/", "L'Union (Marne, Ardennes, Aisne)", Q_FR_B, (49.2583, 4.0317, "Reims, France"), None),
    ("la-voix-du-nord", "Carnet La Voix du Nord, avis de décès", "https://carnet.lavoixdunord.fr/", "La Voix du Nord (Nord and Pas-de-Calais)", Q_FR_B, (50.6292, 3.0573, "Lille, France"), None),
    ("courrier-picard", "Carnet Courrier picard, avis de décès", "https://carnet.courrier-picard.fr/", "Le Courrier picard (Somme, Oise, Aisne)", Q_FR_B, (49.8942, 2.2957, "Amiens, France"), None),
    ("paris-normandie", "Carnet Paris Normandie, avis de décès", "https://carnet.paris-normandie.fr/", "Paris-Normandie (Seine-Maritime, Eure)", Q_FR_B, (49.4432, 1.0993, "Rouen, France"), None),
    ("l-ardennais", "Carnet L'Ardennais, avis de décès", "https://carnet.lardennais.fr/", "L'Ardennais (Ardennes)", Q_FR_B, (49.7733, 4.7195, "Charleville-Mézières, France"), None),
    ("charente-libre", "Carnet Charente Libre, nécrologies et avis de décès", "https://carnet.charentelibre.fr/", "Charente Libre (Charente)", Q_FR_C, (45.6484, 0.1562, "Angoulême, France"), None),
    ("republique-des-pyrenees", "Carnet La République des Pyrénées, nécrologies et avis de décès", "https://carnet.larepubliquedespyrenees.fr/", "La République des Pyrénées (Béarn)", Q_FR_C, (43.2951, -0.3708, "Pau, France"), None),
]
for suf, name, url, paper, q, at, explicit in FR:
    ROWS.append(dict(
        id="fr-carnet-" + suf, name=name, url=url, kind="commercial", access="free", countries=["FR"],
        what=f"The newspaper's online death-notice portal (avis de décès, nécrologies) for {paper}. I opened the home page only; I did not run a search or open a notice, so how far back the archive runs is not established." + LIV,
        quote=q, qsrc=url, note=explicit or NOTE_OPEN, at=at))

# ---- Spain: esquelas sections of regional dailies
ES = [
    ("la-rioja", "Esquelas La Rioja", "https://esquelas.larioja.com/", "La Rioja (Logroño)", "Esquelas de La Rioja: Toda la información sobre defunciones, aniversarios y obituarios. Actualizado diariamente.", (42.4627, -2.4450, "Logroño, Spain")),
    ("el-correo", "Esquelas El Correo", "https://esquelas.elcorreo.com/", "El Correo (Bizkaia and Álava)", "Esquelas de El Correo: Toda la información sobre defunciones, aniversarios y obituarios. Actualizado diariamente.", (43.2630, -2.9350, "Bilbao, Spain")),
    ("la-verdad", "Esquelas La Verdad", "https://esquelas.laverdad.es/", "La Verdad (Murcia)", "Esquelas de La Verdad: Toda la información sobre defunciones, aniversarios y obituarios. Actualizado diariamente.", (37.9922, -1.1307, "Murcia, Spain")),
    ("diario-sur", "Esquelas Diario Sur", "https://esquelas.diariosur.es/", "Diario Sur (Málaga)", "Esquelas de Diario Sur: Toda la información sobre defunciones, aniversarios y obituarios. Actualizado diariamente.", (36.7213, -4.4214, "Málaga, Spain")),
    ("ideal", "Esquelas Ideal", "https://esquelas.ideal.es/", "Ideal (Granada)", "Esquelas de Ideal: Toda la información sobre defunciones, aniversarios y obituarios. Actualizado diariamente.", (37.1773, -3.5986, "Granada, Spain")),
    ("las-provincias", "Esquelas Las Provincias", "https://esquelas.lasprovincias.es/", "Las Provincias (Valencia)", None, (39.4699, -0.3763, "Valencia, Spain")),
    ("hoy", "Esquelas Hoy", "https://esquelas.hoy.es/", "Hoy, Diario de Extremadura (Badajoz)", "Esquelas de Hoy: Toda la información sobre defunciones, aniversarios y obituarios. Actualizado diariamente.", (38.8794, -6.9707, "Badajoz, Spain")),
    ("diario-vasco", "Esquelas El Diario Vasco", "https://esquelas.diariovasco.com/", "El Diario Vasco (Gipuzkoa)", "Esquelas y necrologicas de los fallecimientos ocurridos en Gipuzkoa en la sección de Esquelas de El Diario Vasco", (43.3183, -1.9812, "San Sebastián, Spain")),
    ("la-nueva-espana", "Esquelas La Nueva España", "https://esquelas.lne.es/", "La Nueva España (Asturias)", "Esquelas de Asturias publicadas en LA NUEVA ESPAÑA", (43.3614, -5.8593, "Oviedo, Spain")),
]
for suf, name, url, paper, q, at in ES:
    if q is None:
        continue
    ROWS.append(dict(
        id="es-esquelas-" + suf, name=name, url=url, kind="commercial", access="free", countries=["ES"],
        what=f"The esquelas (death notices, anniversaries, obituaries) section of {paper}. The listing page shows the day's notices; I opened it only and did not search or open a notice, so the years covered are not established." + LIV,
        quote=q, qsrc=url, note=NOTE_OPEN, at=at))

# ---- Italy
ROWS += [
    dict(id="it-necrologie-quotidiano-net", name="QN Necrologie (Il Resto del Carlino, La Nazione, Il Giorno)", url="https://www.quotidiano.net/necro/", kind="commercial", access="free", countries=["IT"],
         what="The necrologie section of the QN newspaper group (Il Resto del Carlino, La Nazione, Il Giorno): death announcements, condolence notices and anniversaries by place and date. I opened the section home page only; I did not search or open an announcement, so the years covered are not established." + LIV,
         quote="Consulta gli annunci funebri, le partecipazioni al lutto e gli anniversari.", qsrc="https://www.quotidiano.net/necro/", note=NOTE_OPEN, at=None),
    dict(id="it-necrologie-gazzetta-di-mantova", name="Necrologi Gazzetta di Mantova", url="https://necrologie.gazzettadimantova.it/", kind="commercial", access="free", countries=["IT"],
         what="The newspaper's necrologi page for Mantua and its province, with the notices of the day. I opened it only and did not search or open a notice, so the years covered are not established." + LIV,
         quote="Necrologi del giorno", qsrc="https://necrologie.gazzettadimantova.it/", note=NOTE_OPEN, at=(45.1564, 10.7914, "Mantua, Italy")),
    dict(id="it-necrologie-il-secolo-xix", name="Necrologie Il Secolo XIX", url="https://necrologie.ilsecoloxix.it/", kind="commercial", access="free", countries=["IT"],
         what="The newspaper's necrologie page for Genoa and Liguria, with the announcements of the day. I opened it only and did not search or open an announcement, so the years covered are not established." + LIV,
         quote="Necrologie - Il Secolo XIX", qsrc="https://necrologie.ilsecoloxix.it/", note=NOTE_OPEN, at=(44.4056, 8.9463, "Genoa, Italy")),
]
