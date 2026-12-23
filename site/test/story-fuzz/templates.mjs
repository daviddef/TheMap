/* THE WORDS PEOPLE USE, in four languages. Each event kind has at least six phrasings per language: the way a real post would say it, not the way the reader happens to parse it.
   A template is a PREDICATE (no subject: the renderer puts a subject in front, or drops it where the language does). Tokens:
     {P} the place of a birth/death/marriage/residence   {F} the place left   {T} the place gone to   {Y} a year with its preposition ("in 1901", "around 1910")   {y} a bare year ("1901")
     {C} a cause of death   {N} a spouse's name   {O} an occupation   {D} an organisation, church, ship, firm   {W} a war   {n} a number   {names} {pname} {parent} the children
   [a|b] picks a by the person's sex m, b for f (Croatian and Italian participles). A template needs every token it names; the renderer skips one it cannot fill.
   To add a phrasing: append it to the kind and language below; nothing else changes. */
export const T = {
  en: {
    born: ["was born in {P} {Y}", "was born {Y} in {P}", "was born in {P}, {y}", "was born in {P}", "was born {Y}", "came into the world in {P} {Y}", "was born and raised in {P}", "first saw the light of day in {P} {Y}"],
    died: ["died in {P} {Y}", "passed away in {P} {Y}", "died {Y} in {P}", "passed away in {P}", "died in {P}", "died in {P}, {y}", "died of {C} in {P} {Y}", "passed away peacefully in {P} {Y}", "died {Y}", "passed away {Y}"],
    moved: ["left {F} for {T} {Y}", "left {F} and went to {T} {Y}", "emigrated from {F} to {T} {Y}", "moved from {F} to {T} {Y}", "migrated from {F} to {T} {Y}", "came from {F} to {T} {Y}", "sailed from {F} to {T} {Y}", "left {F} for {T}"],
    movedTo: ["migrated to {T} {Y}", "emigrated to {T} {Y}", "moved to {T} {Y}", "went to {T} {Y}", "relocated to {T}", "sailed to {T} {Y}", "emigrated to {T}", "moved to {T}", "settled in {T} {Y}"],
    movedFrom: ["left {F} {Y}", "left {F}", "emigrated from {F} {Y}", "moved away from {F}", "left {F} behind {Y}", "quit {F} {Y}"],
    origin: ["came from {F}", "was from {F}", "was originally from {F}", "hailed from {F}", "was a native of {F}", "comes from {F}", "came from a village near {F}"],
    married: ["married in {P} {Y}", "got married in {P} {Y}", "was married in {P}", "married {Y} in {P}", "wed in {P} {Y}", "tied the knot in {P} {Y}", "married in {P}"],
    lived: ["lived in {P}", "settled in {P}", "worked in {P}", "lived in {P} for many years", "grew up in {P}", "was living in {P}"],
    occupation: ["worked as a {O}", "was a {O}", "was a {O} by trade", "made a living as a {O}", "became a {O}"],
    service: ["served in {D} during {W}", "served in {D}", "joined {D}", "fought with {D} in {W}", "was in {D} during {W}"],
    church: ["was baptised at {D}", "was a member of {D}", "attended {D}", "was christened at {D}"],
    ship: ["sailed on {D}", "crossed the Atlantic aboard {D}", "travelled on {D}", "came over on {D}"],
    firm: ["worked for {D}", "worked at {D}", "was employed by {D}", "got a job with {D}"],
    hospital: ["was treated at {D}", "spent time in {D}", "was a patient at {D}"],
    /* sentences with their own subject, which do not compound */
    full: {
      born: ["{S} (born {y} in {P}) came from a large family.", "{S} (b. {y}, {P}) is the one I know least about."],
      kids: ["They had {n} children: {names} and my {parent} {pname}.", "They had {n} children, {names} and my {parent} {pname}.", "Together they had {n} children, {names}, and {pname}, my {parent}.", "The couple had {n} kids: {names}, and my {parent} {pname}.", "They had {n} children, {names} and {pname} (my {parent}).", "They raised {n} children: {names} and my {parent} {pname}."],
      meet: ["My parents met in {P} {Y}.", "My parents met in {P}, {y}.", "They met in {P} {Y}."],
      adopt: ["I was adopted in {P} {Y}. I am looking for my birth mother.", "I was adopted {Y} in {P} and I am looking for my birth family."],
      faith: ["The family were {faith}.", "They were {faith}.", "Her family were {faith}.", "We are {faith}."],
    },
    ctx: { they: "They", and: " and ", then: ", then ", causes: ["lung cancer", "a stroke", "pneumonia", "old age"], num: ["two", "three", "four", "five"], yes: "yes" },
    fillerOpen: ["Hi everyone, I hope someone can help me.", "Hello all, I am new here.", "I have been researching my family for years and I am stuck.", "Sorry if this is the wrong place to ask.", "Good morning, I would love some help with my family tree."],
    fillerClose: ["Any help would be much appreciated.", "Thank you in advance.", "I would love to hear from anyone with the same name.", "Any ideas where to look next?"],
    fillerNeutral: ["Any help would be appreciated.", "Thank you for reading this far."],
  },
  hr: {
    born: ["je [rođen|rođena] u {P} {Y}", "je [rođen|rođena] {Y} u {P}", "[rođen|rođena] je u {P}, {y}", "je [rođen|rođena] u {P}", "je [rođen|rođena] {Y}", "se [rodio|rodila] u {P} {Y}", "je [rođen|rođena] i [odrastao|odrasla] u {P}", "se [rodio|rodila] u {P}"],
    died: ["je [umro|umrla] u {P} {Y}", "je [umro|umrla] {Y} u {P}", "[umro|umrla] je u {P}", "je [preminuo|preminula] u {P} {Y}", "je [preminuo|preminula] u {P}", "[umro|umrla] je {Y}", "je [umro|umrla] u {P}, {y}"],
    moved: ["je [otišao|otišla] iz {F} u {T} {Y}", "je [iselio|iselila] iz {F} u {T} {Y}", "se [preselio|preselila] iz {F} u {T} {Y}", "je [emigrirao|emigrirala] iz {F} u {T} {Y}", "je [napustio|napustila] {f} i [otišao|otišla] u {T} {Y}", "je [došao|došla] iz {F} u {T}", "je [otišao|otišla] iz {F} u {T}"],
    movedTo: ["je [emigrirao|emigrirala] u {T} {Y}", "se [preselio|preselila] u {T} {Y}", "je [otišao|otišla] u {T} {Y}", "je [iselio|iselila] u {T}", "je [otputovao|otputovala] u {T} {Y}", "se [doselio|doselila] u {T}"],
    movedFrom: ["je [napustio|napustila] {f} {Y}", "je [otišao|otišla] iz {F} {Y}", "je [napustio|napustila] {f}", "se [iselio|iselila] iz {F}"],
    origin: ["je [došao|došla] iz {F}", "je iz {F}", "potječe iz {F}", "je podrijetlom iz {F}", "je rodom iz {F}", "je [došao|došla] iz sela blizu {F}"],
    married: ["se [oženio|udala] u {P} {Y}", "se [vjenčao|vjenčala] u {P} {Y}", "se [oženio|udala] {Y} u {P}", "se [vjenčao|vjenčala] u {P}", "se [oženio|udala] u {P}", "se [vjenčao|vjenčala] {Y} u {P}"],
    lived: ["je [živio|živjela] u {P}", "[živio|živjela] je u {P}", "se [nastanio|nastanila] u {P}", "je [radio|radila] u {P}", "je [odrastao|odrasla] u {P}", "je [boravio|boravila] u {P}"],
    occupation: ["je [bio|bila] {O}", "je [radio|radila] kao {O}", "je po zanimanju [bio|bila] {O}", "je [radio|radila] kao {O} cijeli život"],
    service: ["je [služio|služila] u {D}", "[služio|služila] je u {D} za vrijeme {W}", "se [pridružio|pridružila] {D}", "je [bio|bila] u {D}"],
    church: ["je [kršten|krštena] u {D}", "je [bio|bila] član {D}", "je [pohađao|pohađala] {D}"],
    ship: ["je [putovao|putovala] brodom {D}", "je [otplovio|otplovila] na {D}", "je [došao|došla] brodom {D}"],
    firm: ["je [radio|radila] za {D}", "je [radio|radila] u {D}", "je [dobio|dobila] posao u {D}"],
    hospital: ["je [liječen|liječena] u {D}", "je [bio|bila] pacijent u {D}"],
    full: {
      born: ["{S} ([rođen|rođena] {y} u {P}) potječe iz velike obitelji.", "{S} (r. {y}, {P}) je onaj o kojem najmanje znam."],
      kids: ["Imali su {n} djece: {names} i moja {parent} {pname}.", "Imali su {n} djece, {names} i {pname} (moja {parent}).", "Zajedno su imali {n} djece, {names}, i moja {parent} {pname}.", "Njih dvoje imali su {n} djece: {names} i moja {parent} {pname}.", "Imali su {n} djece, {names} i moja {parent} {pname}.", "Odgojili su {n} djece: {names} i moja {parent} {pname}."],
      meet: ["Moji roditelji su se upoznali u {P} {Y}.", "Moji roditelji su se upoznali u {P}, {y}.", "Upoznali su se u {P} {Y}."],
      adopt: ["Posvojen sam u {P} {Y}. Tražim svoju biološku majku.", "Posvojen sam {Y} u {P} i tražim svoju biološku obitelj."],
      faith: ["Obitelj je bila {faith}.", "Bili su {faith}.", "Njezina obitelj bila je {faith}.", "Mi smo {faith}."],
    },
    ctx: { they: "Oni", and: " i ", then: ", pa ", causes: ["rak pluća", "moždani udar", "upala pluća", "starost"], num: ["dvoje", "troje", "četvero", "petero"] },
    fillerOpen: ["Pozdrav svima, nadam se da mi netko može pomoći.", "Dobar dan, novi sam ovdje.", "Već godinama istražujem svoju obitelj i zapeo sam.", "Oprostite ako ovo nije pravo mjesto za pitanje."],
    fillerClose: ["Svaka pomoć bila bi dobrodošla.", "Unaprijed hvala.", "Imate li ideju gdje dalje tražiti?"],
    fillerNeutral: ["Svaka pomoć je dobrodošla.", "Hvala što ste pročitali."],
  },
  it: {
    born: ["è [nato|nata] {P} {Y}", "è [nato|nata] {Y} {P}", "è [nato|nata] {P}, {y}", "è [nato|nata] {P}", "è [nato|nata] {Y}", "è [venuto|venuta] al mondo {P} {Y}", "è [nato|nata] e [cresciuto|cresciuta] {P}", "è [nato|nata] {P} nel {y}"],
    died: ["è [morto|morta] {P} {Y}", "è [morto|morta] {Y} {P}", "è [morto|morta] {P}, {y}", "è [mancato|mancata] {P} {Y}", "si è [spento|spenta] {P} {Y}", "è [deceduto|deceduta] {P}", "è [morto|morta] {Y}"],
    moved: ["è [partito|partita] {F} per {t} {Y}", "è [emigrato|emigrata] {F} {T} {Y}", "ha lasciato {f} per {t} {Y}", "si è [trasferito|trasferita] {F} {T} {Y}", "è [andato|andata] via {F} {T} {Y}", "è [partito|partita] {F} ed è [arrivato|arrivata] {T}", "ha lasciato {f} per {t}"],
    movedTo: ["è [emigrato|emigrata] {T} {Y}", "è [andato|andata] {T} {Y}", "è [partito|partita] per {t}", "si è [trasferito|trasferita] {T} {Y}", "è [emigrato|emigrata] {T}", "ha fatto il viaggio per {t} {Y}"],
    movedFrom: ["ha lasciato {f} {Y}", "è [partito|partita] {F}", "ha lasciato {f}", "se n'è [andato|andata] {F} {Y}"],
    origin: ["viene {F}", "è [originario|originaria] di {f}", "era di {f}", "è [venuto|venuta] {F}", "proveniva {F}", "è [originario|originaria] di un paese vicino a {f}"],
    married: ["si è [sposato|sposata] {P} {Y}", "si [sposò|sposò] {P} {Y}", "si è [sposato|sposata] {P}", "si è [sposato|sposata] {Y} {P}", "si [sposò|sposò] {P}"],
    lived: ["ha vissuto {P}", "viveva {P}", "si è [stabilito|stabilita] {P}", "ha lavorato {P}", "è [cresciuto|cresciuta] {P}", "abitava {P}"],
    occupation: ["faceva il mestiere di {O}", "era {O}", "lavorava come {O}", "è [diventato|diventata] {O}"],
    service: ["ha servito in {D}", "ha prestato servizio in {D} durante {W}", "è [entrato|entrata] in {D}", "ha combattuto con {D} durante {W}"],
    church: ["è [stato battezzato|stata battezzata] presso {D}", "era [membro|membro] di {D}", "frequentava {D}"],
    ship: ["è [partito|partita] sulla nave {D}", "ha viaggiato a bordo di {D}", "è [arrivato|arrivata] con {D}"],
    firm: ["lavorava per {D}", "lavorava presso {D}", "è [stato assunto|stata assunta] da {D}"],
    hospital: ["è [stato curato|stata curata] presso {D}", "era [ricoverato|ricoverata] presso {D}"],
    full: {
      born: ["{S} (nato {Y} {P}) veniva da una grande famiglia.", "{S} (n. {y}, {P}) è quello di cui so meno."],
      kids: ["Hanno avuto {n} figli: {names} e mio {parent} {pname}.", "Ebbero {n} figli, {names} e {pname}, mio {parent}.", "Insieme hanno avuto {n} figli, {names}, e {pname} (mio {parent}).", "La coppia ebbe {n} figli: {names}, e mio {parent} {pname}.", "Hanno avuto {n} figli, {names} e mio {parent} {pname}.", "Hanno cresciuto {n} figli: {names} e mio {parent} {pname}."],
      meet: ["I miei genitori si sono conosciuti {P} {Y}.", "I miei genitori si sono conosciuti {P}, nel {y}.", "Si sono conosciuti {P} {Y}."],
      adopt: ["Sono stato adottato {P} {Y}. Cerco la mia madre biologica.", "Sono stato adottato {Y} {P} e cerco la mia famiglia d'origine."],
      faith: ["La famiglia era {faith}.", "Erano {faith}.", "La sua famiglia era {faith}.", "Siamo {faith}."],
    },
    ctx: { they: "Loro", and: " e ", then: ", poi ", causes: ["un cancro ai polmoni", "un ictus", "una polmonite", "vecchiaia"], num: ["due", "tre", "quattro", "cinque"] },
    fillerOpen: ["Ciao a tutti, spero che qualcuno possa aiutarmi.", "Buongiorno, sono nuovo qui.", "Cerco le mie origini da anni e sono bloccato.", "Scusate se questo non è il posto giusto."],
    fillerClose: ["Ogni aiuto sarebbe molto apprezzato.", "Grazie in anticipo.", "Avete idee su dove cercare?"],
    fillerNeutral: ["Ogni aiuto è apprezzato.", "Grazie per aver letto."],
  },
  de: {
    born: ["wurde {Y} in {P} geboren", "wurde in {P} {Y} geboren", "wurde in {P} geboren", "wurde {y} in {P} geboren", "kam {Y} in {P} zur Welt", "ist in {P} geboren", "wurde {Y} geboren", "erblickte {Y} in {P} das Licht der Welt", "wurde in {P} geboren und wuchs dort auf"],
    died: ["starb {Y} in {P}", "starb in {P} {Y}", "ist {Y} in {P} gestorben", "ist in {P} gestorben", "verstarb in {P} {Y}", "starb in {P}", "starb {Y}", "ist in {P} verstorben"],
    moved: ["verließ {f} und ging {Y} nach {T}", "wanderte {Y} von {F} nach {T} aus", "zog {Y} von {F} nach {T}", "ist {Y} von {F} nach {T} ausgewandert", "wanderte von {F} nach {T} aus", "ging von {F} nach {T}", "verließ {f} und zog nach {T}"],
    movedTo: ["wanderte {Y} nach {T} aus", "zog {Y} nach {T}", "ging {Y} nach {T}", "ist nach {T} ausgewandert", "zog nach {T}", "siedelte {Y} nach {T} über"],
    movedFrom: ["verließ {f} {Y}", "verließ {f}", "zog {Y} von {F} weg", "wanderte aus {F} aus"],
    origin: ["stammte aus {F}", "kam aus {F}", "war aus {F}", "stammt aus {F}", "war gebürtig aus {F}", "kam ursprünglich aus {F}"],
    married: ["heiratete {Y} in {P}", "heiratete in {P}", "hat {Y} in {P} geheiratet", "heiratete in {P} {Y}", "heiratete {Y}", "hat in {P} geheiratet"],
    lived: ["lebte in {P}", "wohnte in {P}", "ließ sich in {P} nieder", "arbeitete in {P}", "wuchs in {P} auf", "lebte lange in {P}"],
    occupation: ["arbeitete als {O}", "war {O}", "war von Beruf {O}", "verdiente sein Brot als {O}"],
    service: ["diente in {D}", "diente in {D} während {W}", "trat in {D} ein", "kämpfte in {D}"],
    church: ["wurde in {D} getauft", "war Mitglied von {D}", "besuchte {D}"],
    ship: ["fuhr mit {D}", "reiste auf {D}", "kam mit {D} an"],
    firm: ["arbeitete bei {D}", "war bei {D} angestellt", "bekam eine Stelle bei {D}"],
    hospital: ["wurde in {D} behandelt", "lag in {D}"],
    full: {
      born: ["{S} (geboren {y} in {P}) stammte aus einer großen Familie.", "{S} (geb. {y}, {P}) ist der, über den ich am wenigsten weiß."],
      kids: ["Sie hatten {n} Kinder: {names} und meine {parent} {pname}.", "Sie hatten {n} Kinder, {names} und {pname}, meine {parent}.", "Zusammen hatten sie {n} Kinder, {names}, und meine {parent} {pname}.", "Das Paar hatte {n} Kinder: {names} und meine {parent} {pname}.", "Sie hatten {n} Kinder, {names} und meine {parent} {pname}.", "Sie zogen {n} Kinder groß: {names} und meine {parent} {pname}."],
      meet: ["Meine Eltern lernten sich {Y} in {P} kennen.", "Meine Eltern haben sich in {P} kennengelernt, {y}.", "Sie lernten sich in {P} kennen {Y}."],
      adopt: ["Ich wurde {Y} in {P} adoptiert. Ich suche meine leibliche Mutter.", "Ich wurde in {P} adoptiert und suche meine Herkunftsfamilie."],
      faith: ["Die Familie war {faith}.", "Sie waren {faith}.", "Ihre Familie war {faith}.", "Wir sind {faith}."],
    },
    ctx: { they: "Sie", and: " und ", then: ", dann ", causes: ["Lungenkrebs", "einem Schlaganfall", "einer Lungenentzündung", "Altersschwäche"], num: ["zwei", "drei", "vier", "fünf"] },
    fillerOpen: ["Hallo zusammen, ich hoffe, jemand kann mir helfen.", "Guten Tag, ich bin neu hier.", "Ich forsche seit Jahren nach meiner Familie und komme nicht weiter.", "Entschuldigung, falls das hier nicht der richtige Ort ist."],
    fillerClose: ["Über jede Hilfe wäre ich sehr dankbar.", "Vielen Dank im Voraus.", "Hat jemand eine Idee, wo ich weitersuchen kann?"],
    fillerNeutral: ["Jede Hilfe ist willkommen.", "Danke fürs Lesen."],
  },
};

/* how a person is called, by language: [role -> the words after "my"], with the sex for the participles. Side forms are written out. */
export const ROLEWORDS = {
  en: { grandfather: ["grandfather", "grandfather", "grandad", "grandpa"], grandmother: ["grandmother", "grandmother", "grandma", "nana"], "great-grandfather": ["great-grandfather", "great grandfather"], father: ["father", "dad"], mother: ["mother", "mum"], uncle: ["uncle"], aunt: ["aunt"], sister: ["sister"], brother: ["brother"], wife: ["wife"], husband: ["husband"], stepfather: ["stepfather"], stepmother: ["stepmother"], "half-sister": ["half-sister"], "half-brother": ["half-brother"] },
  hr: { grandfather: ["djed", "djed", "djed"], grandmother: ["baka", "baka"], "great-grandfather": ["pradjed", "prađed"], father: ["otac", "tata"], mother: ["majka", "mama"], uncle: ["stric", "ujak"], aunt: ["teta"], sister: ["sestra"], brother: ["brat"], wife: ["supruga", "žena"], husband: ["suprug", "muž"], stepfather: ["očuh"], stepmother: ["maćeha"], "half-sister": ["polusestra"], "half-brother": ["polubrat"] },
  it: { grandfather: ["nonno"], grandmother: ["nonna"], "great-grandfather": ["bisnonno"], father: ["padre", "papà"], mother: ["madre", "mamma"], uncle: ["zio"], aunt: ["zia"], sister: ["sorella"], brother: ["fratello"], wife: ["moglie"], husband: ["marito"], stepfather: ["patrigno"], stepmother: ["matrigna"], "half-sister": ["sorellastra"], "half-brother": ["fratellastro"] },
  de: { grandfather: ["Großvater", "Opa"], grandmother: ["Großmutter", "Oma"], "great-grandfather": ["Urgroßvater"], father: ["Vater"], mother: ["Mutter"], uncle: ["Onkel"], aunt: ["Tante"], sister: ["Schwester"], brother: ["Bruder"], wife: ["Frau"], husband: ["Mann"], stepfather: ["Stiefvater"], stepmother: ["Stiefmutter"], "half-sister": ["Halbschwester"], "half-brother": ["Halbbruder"] },
};
/* the possessive and the "late" word, by language and sex */
export const POSS = {
  en: { m: "My", f: "My", late: "late", pron: { m: "He", f: "She" } },
  hr: { m: "Moj", f: "Moja", late: { m: "pokojni", f: "pokojna" }, pron: null },
  it: { m: "Mio", f: "Mia", late: { m: "defunto", f: "defunta" }, pron: null },
  de: { m: "Mein", f: "Meine", late: { m: "verstorbener", f: "verstorbene" }, pron: { m: "Er", f: "Sie" } },
};
/* side forms: a grandparent through the mother or the father (the "two-sided" family) */
export const SIDE = {
  en: { mother: (g) => `my mother's ${g === "m" ? "father" : "mother"}`, father: (g) => `my father's ${g === "m" ? "father" : "mother"}` },
  hr: { mother: (g) => `${g === "m" ? "djed" : "baka"} s majčine strane`, father: (g) => `${g === "m" ? "djed" : "baka"} s očeve strane` },
  it: { mother: (g) => `${g === "m" ? "il padre" : "la madre"} di mia madre`, father: (g) => `${g === "m" ? "il padre" : "la madre"} di mio padre` },
  de: { mother: (g) => `${g === "m" ? "der Vater" : "die Mutter"} meiner Mutter`, father: (g) => `${g === "m" ? "der Vater" : "die Mutter"} meines Vaters` },
};
export const OCC = {
  en: ["baker", "fisherman", "carpenter", "teacher", "miner", "tailor", "farmer", "dockworker"],
  hr: ["pekar", "ribar", "stolar", "učitelj", "rudar", "krojač", "poljoprivrednik", "lučki radnik"],
  it: ["panettiere", "pescatore", "falegname", "insegnante", "minatore", "sarto", "contadino", "scaricatore di porto"],
  de: ["Bäcker", "Fischer", "Tischler", "Lehrer", "Bergmann", "Schneider", "Bauer", "Hafenarbeiter"],
};
export const WARS = { en: ["World War I", "the Second World War", "the Civil War"], hr: ["Prvog svjetskog rata", "Drugog svjetskog rata", "građanskog rata"], it: ["la prima guerra mondiale", "la seconda guerra mondiale", "la guerra civile"], de: ["des Ersten Weltkriegs", "des Zweiten Weltkriegs", "des Bürgerkriegs"] };
export const FAITH = {
  en: { Catholic: "Catholic", Orthodox: "Serbian Orthodox", Jewish: "Jewish", Protestant: "Lutheran" },
  hr: { Catholic: "katolici", Orthodox: "pravoslavci", Jewish: "Židovi", Protestant: "protestanti" },
  it: { Catholic: "cattolici", Orthodox: "ortodossi", Jewish: "ebrei", Protestant: "protestanti" },
  de: { Catholic: "katholisch", Orthodox: "orthodox", Jewish: "jüdisch", Protestant: "evangelisch" },
};

/* ======================= THE WIDE PHRASES (English only) =======================
   The constructions the old templates never wrote. Tokens: {S} the subject («My father Osric»), {n} the number of children, {names} «A, B and C», {X} the place stayed in, {Y} the year,
   {Z} {W} the places moved to, {P} a place, {sp} the spouse's name, {he} {his} the pronouns, {ky} the kind of child («sons»). A phrase needs every token it names. */
export const WIDE = {
  stay: ["remained in", "stayed in", "lived in", "stayed on in", "were in", "remained in"],
  until: ["until", "till", "up to", "until", "up until"],
  move: ["moved to", "went to", "emigrated to", "left for", "moved to", "sailed to"],
  later: [" and later to {W}", ", later to {W}", ", and then to {W}", " and later moved to {W}", ", then {W}", " and afterwards to {W}"],
  who: ["who all", "who all", "and they all", "and they", "all of whom"],
  kids: ["{S} had {n} children, {names}.", "{S} had {n} children: {names}.", "{S} left behind {n} children, {names}.", "{S} was survived by {n} children, {names}.", "The children of {S} were {names}.", "{S} had {n} kids, {names}.", "{S} had {n} children. They were {names}.", "{S} had {n} children - {names}."],
  kidsKind: ["{S} had {n} {ky} {names}.", "{S} had {n} {ky}, {names}.", "{S} had {n} {ky}: {names}.", "{S} left {n} {ky}, {names}."],
  /* the clause that joins the children to «who all remained …»: {kids} is «{n} children, {names}» */
  kidsRel: ["{S} had {kids} {who} {stay} {X} {until} {Y} when they {move} {Z}{later}.", "{S} left behind {kids} {who} {stay} {X} {until} {Y} when they {move} {Z}{later}."],
  deathNoPlace: [
    { t: "{S} was shot by the partisans.", cause: "shot", decoy: "the partisans" }, { t: "{S} was killed in the war.", cause: "killed in the war" }, { t: "{S} was shot dead.", cause: "shot" },
    { t: "{S} was executed.", cause: "executed" }, { t: "{S} was killed by the Germans.", cause: "killed", decoy: "the Germans" }, { t: "{S} was shot as a deserter.", cause: "shot" },
    { t: "{S} died in the war.", cause: "the war" }, { t: "{S} was killed in a mining accident.", cause: "accident" }, { t: "{S} drowned.", cause: "drowning" },
  ],
  deathYear: [
    { t: "{S} was shot by the partisans in {Y}.", cause: "shot", decoy: "the partisans" }, { t: "{S} was killed in the war in {Y}.", cause: "killed in the war" }, { t: "{S} was executed in {Y}.", cause: "executed" },
    { t: "{S} was shot dead in {Y}.", cause: "shot" }, { t: "{S} was killed by the Germans in {Y}.", cause: "killed", decoy: "the Germans" }, { t: "{S} drowned in {Y}.", cause: "drowning" },
    { t: "In {Y} {S} was shot by the partisans.", cause: "shot", decoy: "the partisans" },
  ],
  deathPlace: [{ t: "{S} was shot dead in {P} in {Y}.", cause: "shot" }, { t: "{S} was killed in {P} in {Y}.", cause: "killed" }, { t: "{S} was executed in {P} in {Y}.", cause: "executed" }, { t: "{S} was killed in the war in {P}.", cause: "killed in the war" }],
  warThenShot: ["{S} was in the war in {Y} and was shot by the partisans.", "{S} went to the war in {Y} and was shot by the partisans.", "{S} was in the war in {Y} and was killed."],
  wife: ["{His} wife was {sp} and {he} left behind {kids}", "{He} was married to {sp} and left behind {kids}", "{He} leaves a wife, {sp}, and {kids}"],
  disappear: [{ t: "{S} disappeared in {Y}." }, { t: "{S} went missing in {Y} and was never seen again." }, { t: "{S} disappeared one night in {Y}." }, { t: "{S} disappeared and nobody ever found out what happened." }, { t: "{S} never came back from the war." }],
  disappearGoing: "{He} told my {mum} {he} was going to {P} and never came back.",
};
