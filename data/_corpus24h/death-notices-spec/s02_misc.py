LIV = " Recent notices may name living relatives; this catalogue lists the source, never a person."
OPEN = "No cost is stated on the page; the search or listing opened to an unauthenticated reader with no sign-in, fee or paywall wording on the pages read."
R = []
def add(**k): R.append(k)

# ------------------------------------------------------------------ obituary / death-notice portals
add(id="ie-rip-ie", name="RIP.ie (Irish death notices)", url="https://www.rip.ie/", kind="aggregator", access="free", countries=["IE"],
    what="Ireland's main online death-notice site, searchable by name, née name, county, town and date. Its FAQ says a notice is published through the family's funeral director for a fee of €100 excl. VAT paid by the family to the funeral director; reading notices asks nothing of the visitor on the pages opened. Recent notices may name living relatives; this catalogue lists the source, never a person.",
    quote="Discover the most recent death notices from Ireland.", qsrc="https://www.rip.ie/", at=(53.3498, -6.2603, "Dublin, Ireland"),
    note="Cost to publish stated on https://rip.ie/faq: a fee of €100 excl. VAT payable to the funeral director. No cost to read is stated; the listing and search form opened with no sign-in.")
add(id="us-echovita", name="Echovita (obituaries and public death notices)", url="https://www.echovita.com/", kind="aggregator", access="free", countries=["US", "CA", "AU", "NZ"],
    what="An obituary aggregator with editions for the United States, Canada (English and French), Australia and New Zealand: public death notices and obituaries to search, with optional free e-mail alerts. I opened the home page only and did not search or open an obituary." + LIV,
    quote="Echovita is an archive of obituaries and public death notices to keep you informed about people who have passed away.", qsrc="https://www.echovita.com/",
    note="The page offers a free subscription for daily obituary e-mails and free creation of obituaries; the listing and search opened with no sign-in.")
add(id="gb-muchloved", name="MuchLoved (UK online tributes)", url="https://www.muchloved.com/", kind="memorial", access="free", countries=["GB"],
    what="A UK platform for online memorial tribute pages and funeral announcements: a tribute page for someone who has died, with candles, messages and donations in their memory, and a search for funerals. I opened the home page and the About page only." + LIV,
    quote="Tribute pages are free to use. There are no tips or subscription charges for bereaved families.", qsrc="https://www.muchloved.com/gateway/about-muchloved/",
    note="Cost stated on the About page: tribute pages are free to use; a small fee applies to donations. Reading a tribute needs no sign-in on the pages opened.")
add(id="nl-mensenlinq", name="Mensenlinq (Dutch death notices)", url="https://www.mensenlinq.nl/", kind="aggregator", access="free", countries=["NL"],
    what="A Dutch site for death notices and online memorial pages, searchable by name, newspaper and place, with saved searches that e-mail matching notices. I opened the home page only and did not search or open a notice, so the years covered are not established." + LIV,
    quote="Zoek naar een overledene, deel een herinnering en houd verhalen levend.", qsrc="https://www.mensenlinq.nl/", note=OPEN)
add(id="nl-memori", name="Memori (Dutch death notices and memorial places)", url="https://memori.nl/", kind="aggregator", access="free", countries=["NL"],
    what="A Dutch site that calls itself the largest online memorial place in the Netherlands: death notices, a condolence register and memorial pages. I opened the home page only." + LIV,
    quote="Online overlijdensberichten en gedenkplaatsen.", qsrc="https://www.memori.nl/", note=OPEN)
add(id="be-ingedachten", name="Ingedachten.be (Belgian online condolence register)", url="https://www.ingedachten.be/", kind="aggregator", access="free", countries=["BE"],
    what="A Belgian online condolence register run with undertakers (the page names DELA among partner undertakers): the visitor signs the register or orders funeral flowers. I opened the home page only; whether a searchable archive of past notices exists is not established." + LIV,
    quote="Op Ingedachten.be kan u nabestaanden online condoleren.", qsrc="https://www.rip.be/", note=OPEN)
add(id="pl-nekrologi-wyborcza", name="Nekrologi.Wyborcza.pl (Polish death notices)", url="https://nekrologi.wyborcza.pl/", kind="commercial", access="free", countries=["PL"],
    what="The death-notice, condolence and farewell service of the Gazeta Wyborcza group, which describes itself as the largest Polish obituary service. I opened the home page only and did not search or open a notice." + LIV,
    quote="Nekrologi, kondolencje, pożegnania - największy polski serwis nekrologów", qsrc="https://nekrologi.wyborcza.pl/", note=OPEN)
add(id="si-osmrtnica-com", name="Osmrtnica.com (Slovenian death notices)", url="https://www.osmrtnica.com/", kind="aggregator", access="free", countries=["SI"],
    what="A Slovenian overview of death notices, funerals and memorial pages, with a free memorial page for the family. I opened the home page only." + LIV,
    quote="Pregled osmrtnic, pogrebov in spominskih strani po Sloveniji.", qsrc="https://www.osmrtnica.com/", note="The page offers a free memorial page ('Brezplačna spominska stran'); the listings opened with no sign-in.")
add(id="fr-avisdeces-fr", name="Avisdeces.fr (French death notices and archive)", url="https://avisdeces.fr/", kind="aggregator", access="free", countries=["FR"],
    what="A French site that gathers death notices published by undertakers and the press, with an archive; search is by the name of the person or the funeral agency, and each result links to the undertaker's own page. I opened the home page only." + LIV,
    quote="Avis de décès et archives : recherche gratuite par nom ou ville.", qsrc="https://www.avisdeces.fr/", note="Cost stated on the page: search is free by name or town.")
add(id="fr-libra-memoria", name="Libra Memoria (EBRA group avis de décès)", url="https://www.libramemoria.com/", kind="commercial", access="free", countries=["FR"],
    what="The death-notice site of the EBRA press group, covering the notices printed in L'Alsace, Le Bien Public, Le Dauphiné Libéré, Les Dernières Nouvelles d'Alsace and its other eastern-France titles. The page offers a paid alert service for a commune or a family name; browsing the notices asked for no sign-in on the pages opened." + LIV,
    quote="Libra Memoria est le site des avis de décès de l’Alsace, du Bien Public, du Dauphiné Libéré, des Dernières Nouvelles d’Alsace", qsrc="https://www.libramemoria.com/",
    note="The page offers alerts 'dès 15€/an'; no cost to read notices is stated and the listing opened with no sign-in.", at=(48.5734, 7.7521, "Strasbourg, France"))
add(id="fr-avis-de-deces-net", name="Avis-de-deces.net (registre des avis de décès)", url="https://www.avis-de-deces.net/", kind="aggregator", access="free", countries=["FR"],
    what="A French registry of death and funeral notices that calls itself the first national register of avis de décès and obsèques, with funeral services and after-death guidance beside it. I opened the home page only." + LIV,
    quote="Le 1 er registre national des avis de décès obsèques", qsrc="https://www.avis-de-deces.net/", note=OPEN)
add(id="es-esquelas-es", name="Esquelas.es (Spanish online esquelas)", url="https://www.esquelas.es/", kind="aggregator", access="free", countries=["ES"],
    what="A Spanish site that publishes esquelas, anniversaries, condolences and tributes online for undertakers and families, with the day's esquelas listed on the home page. I opened the home page only." + LIV,
    quote="Ahora puedes encender tus velas virtuales y enviar pésames gratis en las esquelas", qsrc="https://www.esquelas.es/", note="Cost stated on the page: virtual candles and condolences are free; the day's listing opened with no sign-in.")
add(id="ar-diario-de-cuyo-avisos-funebres", name="Avisos Fúnebres, Diario de Cuyo (San Juan)", url="https://funebres.diariodecuyo.com.ar/WebApp/Busqueda.php", kind="commercial", access="free", countries=["AR"],
    what="The funeral-notice search of the San Juan daily Diario de Cuyo: notices of death, burial and condolence from families, searchable by the name of the deceased. I opened the search page only." + LIV,
    quote="Avisos Funebres - Diario de Cuyo", qsrc="https://funebres.diariodecuyo.com.ar/WebApp/Busqueda.php", note=OPEN, at=(-31.5375, -68.5364, "San Juan, Argentina"))

# ------------------------------------------------------------------ cemetery / burial databases
add(id="ie-buried-in-fingal", name="Buried in Fingal (Fingal County Council burial grounds)", url="https://buried.fingal.ie/", kind="memorial", access="free", countries=["IE"],
    what="A searchable database of interments up to 2013 in the burial grounds managed by Fingal County Council (north County Dublin): first name, surname, last residence, interment date and grave location, plus downloads and flipbooks of the full interment record books, plans and maps. I opened the home page and the FAQ.",
    quote="Search our extensive database consisting of first name, surname, last place of residence, interment date and grave location.", qsrc="https://buried.fingal.ie/", at=(53.4597, -6.2181, "Swords, Ireland"),
    note="No cost is stated on the pages read; the search form and downloads opened with no sign-in.")
add(id="us-mount-auburn-burial-search", name="Mount Auburn Cemetery burial search", url="https://mountauburn.org/", kind="memorial", access="free", countries=["US"],
    what="The online burial search of Mount Auburn Cemetery, the 1831 rural cemetery between Cambridge and Watertown, Massachusetts: a search to locate those buried there. I opened the home page only; the search form itself was not run.",
    quote="Our online burial search allows you to locate all of those now buried here.", qsrc="https://www.mountauburn.org/", at=(42.3737, -71.1451, "Cambridge, Massachusetts, United States"),
    note="No cost is stated on the page; the home page links the burial search with no sign-in wording.")
add(id="us-green-wood-burial-search", name="Green-Wood Cemetery burial search (Brooklyn)", url="https://www.green-wood.com/burial_search/", kind="memorial", access="free", countries=["US"],
    what="The burial search of Green-Wood Cemetery, Brooklyn, New York. The page warns that the database of those interred is not complete, that early names may be missing and that the date shown may not be the first burial; the cemetery says its own records are complete and can be asked.",
    quote="Please note that this database of those interred at Green-Wood is not complete; some names, particularly of those interred in the earliest years of the cemetery, may be missing from it.", qsrc="https://www.green-wood.com/burial_search/",
    at=(40.6527, -73.9946, "Brooklyn, New York, United States"), note="No cost is stated on the page; the search page opened with no sign-in.")
add(id="us-congressional-cemetery-records", name="Congressional Cemetery, Locate a Loved One (Washington, D.C.)", url="https://congressionalcemetery.org/records-search/", kind="memorial", access="free", countries=["US"],
    what="The records search of Congressional Cemetery on Capitol Hill, Washington, D.C.: a search for interred persons, a records-request form, and a search of historical obituaries compiled by a volunteer. I opened the search page only.",
    quote="Search for your loved one or others at Congressional Cemetery", qsrc="https://congressionalcemetery.org/records-search/", at=(38.8827, -76.9770, "Washington, D.C., United States"),
    note="No cost is stated on the page; the search and the historical-obituary search opened with no sign-in.")
add(id="us-sd-cemetery-records", name="South Dakota cemetery records search", url="https://apps.sd.gov/dt58cemetery/", kind="memorial", access="free", countries=["US"],
    what="A South Dakota state search of cemetery records drawn from the WPA Cemetery Project (before the 1940s) plus updates the office has received; the page says it is not a complete list of burials in the state.",
    quote="It is not a complete listing of all the burials in South Dakota.", qsrc="https://apps.sd.gov/dt58cemetery/", note=OPEN)
add(id="nz-chbdc-cemetery-database", name="Central Hawke's Bay District Council cemetery database", url="https://chbdc.govt.nz/services/cemeteries/cemetery-database", kind="memorial", access="free", countries=["NZ"],
    what="The council's online cemetery database for Central Hawke's Bay, giving interment details, inscriptions and photos with an interactive map. I opened the page only.",
    quote="You can access all of our cemetery records using this easy online search database.", qsrc="https://chbdc.govt.nz/services/cemeteries/cemetery-database", at=(-39.9420, 176.5900, "Waipawa, New Zealand"), note=OPEN)
add(id="nz-christchurch-city-council-cemetery-records", name="Christchurch City Council cemetery records", url="https://ccc.govt.nz/services/cemeteries/cemetery-records", kind="memorial", access="free", countries=["NZ"],
    what="Christchurch City Council's page on its cemetery records and the database of interments for Addington, Akaroa, Avonhead, Barbadoes Street, Bromley, Linwood, Lyttelton and other cemeteries; it also says where else the records are held (Council Archives, Christchurch City Libraries, Archives New Zealand).",
    quote="Cemetery records are held in several places, including the Council Archives, Christchurch City Libraries and Archives New Zealand.", qsrc="https://ccc.govt.nz/services/cemeteries/cemetery-records", at=(-43.5321, 172.6362, "Christchurch, New Zealand"), note=OPEN)
add(id="nz-gisborne-cemetery-records", name="Gisborne District Council cemetery records search", url="https://gdc.govt.nz/services/cemeteries/search-burial-records", kind="memorial", access="free", countries=["NZ"],
    what="Gisborne District Council's cemetery database for the Taruheru, Makaraka, Ormond, Patutahi, Rakauroa, Motu, Tolaga Bay, Tokomaru Bay and Te Puia Springs cemeteries: burial details, plot locations, headstone inscriptions and photographs where available, by name, inscription or map.",
    quote="Search cemetery records for burial details, plot locations, headstone inscriptions and photographs where available.", qsrc="https://gdc.govt.nz/services/cemeteries/search-burial-records", at=(-38.6623, 178.0176, "Gisborne, New Zealand"), note=OPEN)
add(id="nz-thames-coromandel-cemetery-search", name="Thames-Coromandel District Council online cemetery search", url="https://tcdc.govt.nz/Our-Services/Cemeteries/Online-Cemetery-Search", kind="memorial", access="free", countries=["NZ"],
    what="The council's SMART Maps tool for finding cemetery locations and records on the Coromandel Peninsula. I opened the page only; the map tool itself was not run.",
    quote="Find cemetery locations and records using our SMART Maps tool.", qsrc="https://tcdc.govt.nz/Our-Services/Cemeteries/Online-Cemetery-Search", at=(-37.1383, 175.5400, "Thames, New Zealand"), note=OPEN)
add(id="au-moreton-bay-cemetery-records", name="City of Moreton Bay cemetery records search", url="https://moretonbay.qld.gov.au/Services/Cemeteries/Records", kind="memorial", access="free", countries=["AU"],
    what="The council's search of burial records for the cemeteries it runs in the Moreton Bay region, Queensland, to find grave locations and help family-history research. I opened the page only.",
    quote="Council keeps records of local cemetery burials. Search these records to find grave locations and help with family history research.", qsrc="https://moretonbay.qld.gov.au/Services/Cemeteries/Records", at=(-27.0847, 152.9511, "Caboolture, Queensland, Australia"), note=OPEN)
add(id="au-lake-macquarie-cemeteries-search", name="Lake Macquarie City Council cemeteries search", url="https://lakemac.com.au/For-residents/Cemeteries/Cemeteries-search", kind="memorial", access="free", countries=["AU"],
    what="A search of people interred or memorialised at the cemeteries run by Lake Macquarie City Council, New South Wales. I opened the page only.",
    quote="Search individuals interred or memorialised at our cemeteries", qsrc="https://lakemac.com.au/For-residents/Cemeteries/Cemeteries-search", at=(-32.9500, 151.6270, "Speers Point, New South Wales, Australia"), note=OPEN)
add(id="au-toowoomba-deceased-search", name="Toowoomba Regional Council deceased search / grave location tool", url="https://www.tr.qld.gov.au/Places-and-activities/Cemeteries-and-memorials/Deceased-search-grave-location-tool", kind="memorial", access="free", countries=["AU"],
    what="Toowoomba Regional Council's online deceased search and grave-location tool for its cemeteries in Queensland, for locating a resting place or researching family history. I opened the page only.",
    quote="Our online search tool makes it easy to locate the resting place of a loved one or to research family history and genealogy.", qsrc="https://www.tr.qld.gov.au/Places-and-activities/Cemeteries-and-memorials/Deceased-search-grave-location-tool", at=(-27.5598, 151.9507, "Toowoomba, Queensland, Australia"), note=OPEN)
add(id="is-gardur-kirkjugardasamband", name="Garður.is (Icelandic cemeteries database)", url="https://www.gardur.is/", kind="memorial", access="free", countries=["IS"],
    what="The website of the Icelandic Cemeteries Association, with a database of deceased people and their burial places in Iceland's cemeteries: where in the cemetery a person lies, with dates of birth and death, plus maps, text and pictures of the cemeteries. I opened the home page only.",
    quote="Hér er hægt að nálgast opinberar upplýsingar um hvar í kirkjugarði látnir hvíla, ásamt fæðingar- og dánardægri.", qsrc="https://www.gardur.is/", at=(64.1466, -21.9426, "Reykjavik, Iceland"), note=OPEN)
add(id="de-hamburger-friedhoefe-grabsuche", name="Hamburger Friedhöfe (Ohlsdorf, Öjendorf, Volksdorf, Wohldorf)", url="https://www.friedhof-hamburg.de/", kind="memorial", access="free", countries=["DE"],
    what="The site of the Hamburg cemetery company, which runs Ohlsdorf, one of the largest park cemeteries in the world, and three others; the home page offers a search for the graves of more than 400,000 people. I opened the home page only; the grave search was not run.",
    quote="Gräber von über 400.000 Verstorbenen auf den Friedhöfen Ohlsdorf, Öjendorf, Volksdorf und Wohldorf finden", qsrc="https://www.friedhof-hamburg.de/", at=(53.5511, 9.9937, "Hamburg, Germany"), note=OPEN)
add(id="rs-beogradska-groblja", name="Beogradska groblja (Belgrade cemeteries), search of the deceased", url="https://www.beogradskagroblja.rs/", kind="memorial", access="free", countries=["RS"],
    what="The public utility that runs the Belgrade cemeteries (Novo groblje and others), with a 'Pretraga preminulih' (search of the deceased), funeral schedules and notices. I opened the home page only; the search was not run.",
    quote="Pretraga preminulih", qsrc="https://www.beogradskagroblja.rs/", at=(44.8125, 20.4612, "Belgrade, Serbia"), note=OPEN)
add(id="ee-kalmistud-ee", name="Eesti Kalmistuveeb (Estonian cemeteries web)", url="https://www.kalmistud.ee/", kind="memorial", access="free", countries=["EE"],
    what="The Estonian cemeteries web, whose own text says it lets a visitor look up information on a person's last resting place and contact each cemetery. I opened the home page only; the search was not run, so the years and cemeteries covered are not established.",
    quote="Kalmistute kodulehe abil on sul võimalik otsida informatsiooni sind huvitava kalmulise ning tema viimse puhkepaiga kohta.", qsrc="https://www.kalmistud.ee/", at=(59.4370, 24.7536, "Tallinn, Estonia"), note=OPEN)
add(id="fr-appl-pere-lachaise", name="APPL, Amis et Passionnés du Père Lachaise", url="https://www.appl-lachaise.net/", kind="memorial", access="free", countries=["FR"],
    what="A volunteer association's site on Père Lachaise cemetery in Paris: notices on monuments and the people buried there, searchable by name, word or date, with plans and a bibliography. I opened the home page only.",
    quote="Bienvenue sur le site des Amis et Passionnés du Père Lachaise (APPL)", qsrc="https://www.appl-lachaise.net/", at=(48.8614, 2.3933, "Paris, France"), note=OPEN)

# ------------------------------------------------------------------ national indexes, war graves and memorial registers
add(id="fr-matchid-deces", name="matchID, moteur de recherche des décès (INSEE death files)", url="https://deces.matchid.io/", kind="index", access="index", countries=["FR"],
    what="A free search engine over the French INSEE file of deceased persons (published by INSEE; the page gives the span 1970 to the present). It returns an index of deaths (name, dates and places), not images of records; INSEE's file does not hold persons still living.",
    quote="Moteur de recherche gratuit des décès en France, basé sur la source des fichiers des personnes décédées INSEE", qsrc="https://deces.matchid.io/", note="Cost stated on the page: the search engine is free.")
add(id="gb-iwm-war-memorials-register", name="IWM War Memorials Register", url="https://memorials.iwm.org.uk/", kind="memorial", access="free", countries=["GB"],
    what="The Imperial War Museums' register of war memorials in the UK and the people they commemorate, searchable by memorial and by name. I opened the home page only.",
    quote="IWM's War Memorials Register documents war memorials in the UK and the people they commemorate.", qsrc="https://memorials.iwm.org.uk/", note=OPEN, at=(51.4958, -0.1088, "London, United Kingdom"))
add(id="gb-war-memorials-online", name="War Memorials Online (UK)", url="https://www.warmemorialsonline.org.uk/", kind="memorial", access="free", countries=["GB"],
    what="A UK charity's public record of war memorials and their condition, built from contributors' photographs and reports (over 80,000 memorials). Anyone may browse; contributing needs a login. I opened the home page only.",
    quote="Together, we can build a complete picture of the whereabouts, type and condition of all war memorials in the UK.", qsrc="https://www.warmemorialsonline.org.uk/", note="The page invites contributors to register; browsing and the keyword search opened with no sign-in.")
add(id="ie-historic-graves", name="Historic Graves (Ireland)", url="https://www.historicgraves.com/", kind="memorial", access="free", countries=["IE"],
    what="A community heritage project that trains local groups to survey historic graveyards and builds an online record of graveyards, headstone inscriptions and local stories; the site has an Explore Graveyards map and a Names search. I opened the home page only.",
    quote="Building a multi-media, online record of the historic graveyards in local areas that unite to form a national resource", qsrc="https://www.historicgraves.com/", note="An account is offered for contributors; browsing opened with no sign-in.")
add(id="nz-war-graves-project", name="New Zealand War Graves Project (Trust)", url="https://www.nzwargraves.org.nz/", kind="memorial", access="free", countries=["NZ"],
    what="The website of the New Zealand War Graves Trust, where the photographs, research and background on New Zealand war graves are lodged; visitors are invited to send stories. I opened the home page only.",
    quote="This is the site where the photographs, research and background information from the Trust's project are lodged.", qsrc="https://www.nzwargraves.org.nz/", note=OPEN)
add(id="ee-estonian-war-museum-war-graves", name="Estonian War Museum databases (war graves)", url="https://esm.ee/en/collections/databases/", kind="memorial", access="free", countries=["EE"],
    what="The Estonian War Museum's databases open to researchers: a list of war graves registered in Estonia (mainly the War of Independence and communal graves of Second World War soldiers, still being compiled) and a database of graves and war monuments erected in Estonia between 1944 and 1991.",
    quote="The War Museum maintains a number of databases open for researchers to use.", qsrc="https://esm.ee/en/collections/databases/", at=(59.4370, 24.7536, "Tallinn, Estonia"), note=OPEN)

# ------------------------------------------------------------------ council burial records that go through Deceased Online (cost stated on the council page)
def doc(i, name, url, cc, what, quote, access, note, at=None):
    add(id=i, name=name, url=url, kind="memorial", access=access, countries=[cc], what=what, quote=quote, qsrc=url, note=note, at=at)
doc("gb-royal-greenwich-burial-records", "Royal Borough of Greenwich burial and cremation records", "https://www.royalgreenwich.gov.uk/births-deaths-marriages-and-british-citizenship/deaths/burials-graves-and-memorials/search-burial", "GB",
    "The borough's page on its burial and cremation records, searched through the Deceased Online service: records of burials and cremations (where registers are not available) and cemetery maps showing each grave's area.",
    "We manage nearly 500,000 burial and cremation records, which you can search online for free.", "free", "Cost stated on the page: the search is free.", (51.4826, -0.0077, "Greenwich, London, United Kingdom"))
doc("gb-lincoln-burial-records", "City of Lincoln Council: find a grave or burial record", "https://www.lincoln.gov.uk/crematorium-1/find-grave-burial-site-lincoln", "GB",
    "Lincoln's search of nearly 140,000 burial and cremation records dating back to 1856, with cemetery maps; the page asks for the date range of death to search.",
    "You can search the records for free and any relevant document may be downloaded or printed for a small fee.", "mixed", "Cost stated on the page: search free, documents for a small fee.", (53.2307, -0.5406, "Lincoln, United Kingdom"))
doc("gb-southwark-burial-records", "Southwark Council burial and cremation records", "https://www.southwark.gov.uk/historical-birth-marriage-and-death-certificates/burial-and-cremation-records", "GB",
    "Southwark's about 770,000 searchable online burial and cremation records, with electronic records where registers are not present; the council will also search for a fee.",
    "We have about 770,000 searchable online records. You can search through these for free. If you locate a document you need, there is a fee to download or print it.", "mixed", "Cost stated on the page: search free, a fee to download or print a document.", (51.5035, -0.0804, "Southwark, London, United Kingdom"))
doc("gb-nuneaton-and-bedworth-burial-records", "Nuneaton and Bedworth Borough Council historical burial and cremation records", "https://www.nuneatonandbedworth.gov.uk/burial-cremation-records", "GB",
    "Historical burial and cremation records for the borough's five council cemeteries (from 1875 to 2002) and Nuneaton crematorium (1957 to 1994), reached through Deceased Online; the council also takes chargeable search requests.",
    "Simple searching is free, this provides a basic name, date of death and location of the deceased", "mixed", "Cost stated on the page: simple search free; advanced searching to registered subscribers or pay-per-view.", (52.5230, -1.4650, "Nuneaton, United Kingdom"))
doc("gb-salford-grave-searches", "Salford City Council grave searches", "https://www.salford.gov.uk/births-marriages-and-deaths/dealing-with-a-death/grave-searches/", "GB",
    "Historical burial and cremation records from Salford's cemeteries and crematorium, made available through Deceased Online with cemetery maps and computerised records where registers are not held.",
    "Historical burial and cremation records from Salford City Cemeteries and Crematorium are now available online, making viewing records and downloading documents easy and affordable.", "mixed", "Cost stated on the page: the information is available to download or print 'for a small fee'.", (53.4875, -2.2901, "Salford, United Kingdom"))
doc("gb-nottingham-burial-records", "Nottingham City Council cemetery, burial and cremation records", "https://nottinghamcity.gov.uk/1983", "GB",
    "Nottingham's historical burial and cremation records, where the council traces an entry for a fee and older (pre-2000) entries are digitised on Deceased Online.",
    "A fee of £6.00 will be charged for each person/ per cemetery being traced.", "paid", "Cost stated on the page: £6.00 per person per cemetery traced.", (52.9548, -1.1581, "Nottingham, United Kingdom"))
doc("gb-merton-burial-and-cremation-registers", "Merton Council burial and cremation registers", "https://www.merton.gov.uk/births-marriages-and-deaths/deaths/burial-and-cremation-registers", "GB",
    "Nearly 100,000 Merton burial and cremation records (the oldest, Church Road Cemetery, from 1883 to January 2010) searchable at Deceased Online; the council does manual searches for a fee.",
    "Please be aware that the fee is not refundable for both successful and unsuccessful searches, and that it must be paid in advance.", "mixed", "Cost stated on the page: a non-refundable advance fee for the council's manual search; the Deceased Online lists are a separate service.", (51.4098, -0.1975, "Merton, London, United Kingdom"))
doc("gb-ford-park-cemetery-grave-searches", "Ford Park Cemetery Trust grave searches (Plymouth)", "https://www.ford-park-cemetery.org/cemetery-services/grave-searches", "GB",
    "The Plymouth cemetery trust's search service of its burial registers from December 1848, which needs the correct year of death; the trust transcribes the register entry and can supply images of grave or register entries.",
    "Our search fee is £16.00 for one search and for this fee we will transcribe for you the entry in the Burial Register.", "paid", "Cost stated on the page: £16.00 per search, non-refundable if unsuccessful.", (50.3755, -4.1427, "Plymouth, United Kingdom"))
doc("gb-wirral-search-burial-records", "Wirral Council search burial records", "https://www.wirral.gov.uk/burials-and-cremations/search-burial-records", "GB",
    "Wirral's burial records for the cemeteries and crematoria the council manages, searched by the council on request using a form sent with payment; records start at each site's opening and do not cover burial grounds the council does not run.",
    "It costs £64.00 to ask us to search for a burial record and you will receive a reply within 10 working days.", "paid", "Cost stated on the page: £64.00 per search request; no charge for stillborn babies.", (53.3934, -3.0148, "Birkenhead, United Kingdom"))
doc("gb-lambeth-burial-and-cremation-records", "Lambeth Council burial and cremation records", "https://www.lambeth.gov.uk/bereavement-services/our-cemeteries-crematoria/burial-cremation-records", "GB",
    "Records of burials and cremations at the cemeteries and crematoria Lambeth owns, held at West Norwood Cemetery office; registers over 75 years old may be searched in person by appointment, or the office searches on request.",
    "You may be able to make a personal search of the register by attending our offices. This is strictly by appointment only.", "onsite", "Cost stated on the page: the office-conducted search is paid (by cheque, phone or in person); personal searches are by appointment.", (51.4607, -0.1163, "Lambeth, London, United Kingdom"))
ROWS = R
