LIV = " Recent notices may name living relatives; this catalogue lists the source, never a person."
NOTE_OPEN = "No cost is stated on the page; the notice listing opened to an unauthenticated reader with no sign-in, fee or paywall wording on the pages read."
Q_DE = "Finden Sie hier Traueranzeigen, Todesanzeigen und Beileidsbekundungen aus Ihrer Tageszeitung"
ROWS = []
DE = [
    ("az-online", "Az trauer, Traueranzeigen (Allgemeine Zeitung and partners)", "https://trauer.az-online.de/", "the regional titles served by az-online.de (Hesse and Lower Saxony)", None),
    ("moz", "Märkische Onlinezeitung Trauerportal", "https://trauer.moz.de/", "the Märkische Oderzeitung (Brandenburg)", (52.3471, 14.5506, "Frankfurt (Oder), Germany")),
    ("rp-online", "Rheinische Post Trauer, Traueranzeigen und Nachrufe", "https://trauer.rp-online.de/", "the Rheinische Post (Düsseldorf and the Lower Rhine)", (51.2277, 6.7735, "Düsseldorf, Germany")),
    ("shz", "Traueranzeigen für Schleswig-Holstein (shz.de)", "https://trauer.shz.de/", "the Schleswig-Holsteinische Zeitungsverlag titles (Schleswig-Holstein)", None),
    ("merkur", "trauer.merkur.de, Traueranzeigen (Münchner Merkur)", "https://trauer.merkur.de/", "the Münchner Merkur and partner titles (Munich and Upper Bavaria)", (48.1351, 11.5820, "Munich, Germany")),
    ("main-echo", "Main-Echo Traueranzeigen", "https://trauer.main-echo.de/", "the Main-Echo (Aschaffenburg and Lower Franconia)", (49.9807, 9.1356, "Aschaffenburg, Germany")),
    ("pnp", "Traueranzeigen der Passauer Neuen Presse", "https://trauer.pnp.de/", "the Passauer Neue Presse (Passau and Lower Bavaria)", (48.5665, 13.4312, "Passau, Germany")),
    ("donaukurier", "Traueranzeigen des Donaukurier", "https://trauer.donaukurier.de/", "the Donaukurier (Ingolstadt and the Danube region)", (48.7665, 11.4257, "Ingolstadt, Germany")),
    ("infranken", "Traueranzeigen von inFranken.de", "https://trauer.infranken.de/", "inFranken.de (Upper Franconia: Bamberg, Coburg, Kronach)", None),
    ("gea", "Traueranzeigen des Reutlinger General-Anzeigers", "https://trauer.gea.de/", "the Reutlinger General-Anzeiger (Reutlingen and the Neckar-Alb)", (48.4914, 9.2043, "Reutlingen, Germany")),
    ("mannheimer-morgen", "Trauerportal Mannheimer Morgen", "https://trauer.mannheimer-morgen.de/", "the Mannheimer Morgen (Mannheim and the Rhine-Neckar)", (49.4875, 8.4660, "Mannheim, Germany")),
    ("wz", "Traueranzeigen Westdeutsche Zeitung", "https://trauer.wz.de/", "the Westdeutsche Zeitung (Wuppertal, Krefeld and the Lower Rhine)", (51.2562, 7.1508, "Wuppertal, Germany")),
    ("neue-westfaelische", "Traueranzeigen der Neuen Westfälischen", "https://trauer.nw.de/", "the Neue Westfälische (Bielefeld and East Westphalia-Lippe)", (52.0302, 8.5325, "Bielefeld, Germany")),
    ("mindener-tageblatt", "Traueranzeigen des Mindener Tageblatts", "https://trauer.mt.de/", "the Mindener Tageblatt (Minden and the Weser)", (52.2890, 8.9166, "Minden, Germany")),
]
for suf, name, url, paper, at in DE:
    ROWS.append(dict(id="de-trauer-" + suf, name=name, url=url, kind="commercial", access="free", countries=["DE"],
        what=f"The online death-notice (Traueranzeigen) portal for {paper}, one of a family of newspaper portals that share a layout: death, thank-you and anniversary notices printed in the paper, condolence entries, and a regional directory of undertakers and stonemasons. I opened the home page only; I did not run a search or open a notice, so how far back notices stay online is not established." + LIV,
        quote=Q_DE, qsrc=url, note=NOTE_OPEN, at=at))
ROWS.append(dict(id="de-trauer-bnn", name="Badens Gedenkportal, Traueranzeigen (Badische Neueste Nachrichten)", url="https://trauer.bnn.de/", kind="commercial", access="free", countries=["DE"],
    what="The memorial portal of the Badische Neueste Nachrichten (Karlsruhe and Baden): death notices and individual memorial pages. I opened the home page only; I did not search or open a notice." + LIV,
    quote="Besuchen Sie das Badens Gedenkportal, um Traueranzeigen zu finden oder individuelle Gedenkseiten zu gestalten.", qsrc="https://trauer.bnn.de/", note=NOTE_OPEN, at=(49.0069, 8.4037, "Karlsruhe, Germany")))
ROWS.append(dict(id="au-berri-barmera-statewide-cemetery-search", name="Berri Barmera Council cemetery search (statewide option, South Australia)", url="https://www.berribarmera.sa.gov.au/council-services/cemeteries/cemetery-search", kind="memorial", access="free", countries=["AU"],
    what="A cemetery search run by the Berri Barmera Council in the Riverland, South Australia, that can search the council's own three public cemeteries or, with the 'All - Statewide' choice, the grave registers of the participating councils across South Australia. I opened the page only; the search was not run, so which councils take part is not established.",
    quote="Please list the name that you are searching for in the field below and then select the search area.", qsrc="https://www.berribarmera.sa.gov.au/council-services/cemeteries/cemetery-search",
    note="No cost is stated on the page; the search form opened with no sign-in.", at=(-34.2778, 140.6000, "Berri, South Australia, Australia")))
