/* THE PLACES THE GENERATOR MAY TELL. Real places (every one was checked against the Atlas by calibrate.mjs: told alone, in "My grandfather was born in X in 1901.", the reader gives
   a card for X in the right country), the countries people emigrate to, a few AMBIGUOUS names (told with a qualifier, so the right answer is knowable), invented hamlets
   the Atlas cannot hold, and the words that are NOT places (organisations, regiments, churches, ships, firms) which a reader must leave alone.
   Fields: id, cc (ISO country), en (always), hr/it/de (the local form when it differs), kind city|country|region, q (qualifier phrases told after the name, for the ambiguous ones).
   Croatian declension: the generic rule in render.mjs (consonant: -u / -a; -o/-e: -u / -a); an -a ending city lists its own forms in `hrx` = [locative, genitive, accusative]. */
export const PLACES = [
  { id: "cork", cc: "IE", en: "Cork", hrx: ["Corku", "Corka", "Cork"] }, { id: "galway", cc: "IE", en: "Galway" }, { id: "limerick", cc: "IE", en: "Limerick" }, { id: "dublin", cc: "IE", en: "Dublin" },
  { id: "leeds", cc: "GB", en: "Leeds" }, { id: "bristol", cc: "GB", en: "Bristol" }, { id: "glasgow", cc: "GB", en: "Glasgow" }, { id: "liverpool", cc: "GB", en: "Liverpool" }, { id: "sheffield", cc: "GB", en: "Sheffield" },
  { id: "senj", cc: "HR", en: "Senj" }, { id: "zadar", cc: "HR", en: "Zadar", hrx: ["Zadru", "Zadra", "Zadar"] }, { id: "split", cc: "HR", en: "Split" }, { id: "osijek", cc: "HR", en: "Osijek" },
  { id: "pula", cc: "HR", en: "Pula", hrx: ["Puli", "Pule", "Pulu"] }, { id: "rijeka", cc: "HR", en: "Rijeka", hrx: ["Rijeci", "Rijeke", "Rijeku"] }, { id: "dubrovnik", cc: "HR", en: "Dubrovnik" },
  { id: "zagreb", cc: "HR", en: "Zagreb" }, { id: "knin", cc: "HR", en: "Knin" }, { id: "sibenik", cc: "HR", en: "Šibenik" },
  { id: "udine", cc: "IT", en: "Udine" }, { id: "naples", cc: "IT", en: "Naples", it: "Napoli", de: "Neapel" }, { id: "bari", cc: "IT", en: "Bari" }, { id: "turin", cc: "IT", en: "Turin", it: "Torino", de: "Turin" },
  { id: "genoa", cc: "IT", en: "Genoa", it: "Genova", de: "Genua" }, { id: "verona", cc: "IT", en: "Verona" },
  { id: "hamburg", cc: "DE", en: "Hamburg" }, { id: "cologne", cc: "DE", en: "Cologne", de: "Köln", it: "Colonia" }, { id: "munich", cc: "DE", en: "Munich", de: "München", it: "Monaco di Baviera" },
  { id: "dresden", cc: "DE", en: "Dresden" },
  { id: "graz", cc: "AT", en: "Graz" }, { id: "vienna", cc: "AT", en: "Vienna", de: "Wien", hr: "Beč", it: "Vienna" }, { id: "linz", cc: "AT", en: "Linz" },
  { id: "krakow", cc: "PL", en: "Krakow", de: "Krakau", it: "Cracovia" }, { id: "gdansk", cc: "PL", en: "Gdansk", de: "Danzig" }, { id: "poznan", cc: "PL", en: "Poznan", de: "Posen" },
  { id: "lviv", cc: "UA", en: "Lviv", de: "Lemberg" },
  { id: "chicago", cc: "US", en: "Chicago" }, { id: "pittsburgh", cc: "US", en: "Pittsburgh" }, { id: "boston", cc: "US", en: "Boston" }, { id: "cleveland", cc: "US", en: "Cleveland" }, { id: "detroit", cc: "US", en: "Detroit" },
  { id: "toronto", cc: "CA", en: "Toronto" }, { id: "winnipeg", cc: "CA", en: "Winnipeg" },
  { id: "sydney", cc: "AU", en: "Sydney" }, { id: "brisbane", cc: "AU", en: "Brisbane" }, { id: "melbourne", cc: "AU", en: "Melbourne" },
  { id: "buenosaires", cc: "AR", en: "Buenos Aires" }, { id: "rosario", cc: "AR", en: "Rosario" }, { id: "valparaiso", cc: "CL", en: "Valparaiso" }, { id: "durban", cc: "ZA", en: "Durban" },
  { id: "wellington", cc: "NZ", en: "Wellington" },
  /* countries and regions people say instead of a town */
  { id: "america", cc: "US", en: "America", kind: "country", hr: "Amerika", hrx: ["Americi", "Amerike", "Ameriku"], it: "America", de: "Amerika", alias: ["United States of America", "United States", "USA"] },
  { id: "australia", cc: "AU", en: "Australia", kind: "country", hr: "Australija", hrx: ["Australiji", "Australije", "Australiju"], it: "Australia", de: "Australien" },
  { id: "argentina", cc: "AR", en: "Argentina", kind: "country", hr: "Argentina", hrx: ["Argentini", "Argentine", "Argentinu"], it: "Argentina", de: "Argentinien" },
  { id: "canada", cc: "CA", en: "Canada", kind: "country", hr: "Kanada", hrx: ["Kanadi", "Kanade", "Kanadu"], it: "Canada", de: "Kanada" },
  { id: "ireland", cc: "IE", en: "Ireland", kind: "country", hr: "Irska", hrx: ["Irskoj", "Irske", "Irsku"], it: "Irlanda", de: "Irland" },
  { id: "chile", cc: "CL", en: "Chile", kind: "country", hr: "Čile", hrx: ["Čileu", "Čilea", "Čile"], it: "Cile", de: "Chile" },
  { id: "dalmatia", cc: "HR", en: "Dalmatia", kind: "region", ambig: true, hr: "Dalmacija", hrx: ["Dalmaciji", "Dalmacije", "Dalmaciju"], it: "Dalmazia", de: "Dalmatien", q: ["Croatia"] },
  /* the same name in two countries: told with its qualifier, the right country is knowable */
  { id: "perth-au", cc: "AU", en: "Perth", ambig: true, q: ["Western Australia", "Australia"] },
  { id: "perth-gb", cc: "GB", en: "Perth", ambig: true, q: ["Scotland"] },
  { id: "hamilton-ca", cc: "CA", en: "Hamilton", ambig: true, q: ["Ontario", "Canada"] },
  { id: "hamilton-nz", cc: "NZ", en: "Hamilton", ambig: true, q: ["New Zealand"] },
  { id: "birmingham-gb", cc: "GB", en: "Birmingham", ambig: true, q: ["England"] },
  { id: "birmingham-us", cc: "US", en: "Birmingham", ambig: true, q: ["Alabama"] },
  { id: "london-gb", cc: "GB", en: "London", ambig: true, q: ["England"] },
  { id: "london-ca", cc: "CA", en: "London", ambig: true, q: ["Ontario"] },
  { id: "springfield-il", cc: "US", en: "Springfield", ambig: true, q: ["Illinois"] },
  { id: "springfield-mo", cc: "US", en: "Springfield", ambig: true, q: ["Missouri"] },
];
/* places the Atlas does not hold, told as places */
export const HAMLETS = ["Xyzzyville", "Zorblatt", "Quillmoor", "Vrindlewick", "Plonkerton", "Grobnitzky Vrh", "Tamplehaven", "Oskerby", "Brindlecombe", "Vorzenburg"];
/* words that are NOT places: what a reader must not flag as one or put on the map. kind: org, regiment, church, ship, firm, hospital */
export const DECOYS = {
  org: ["the Royal Navy", "the Union Army", "the Red Cross", "the Salvation Army", "the Royal Air Force", "the Imperial Army", "the Royal Australian Navy", "the Marine Corps", "the Merchant Navy"],
  regiment: ["the Royal Munster Fusiliers", "the Black Watch", "the Coldstream Guards", "the Irish Guards", "the 5th Infantry Regiment", "the Rifle Brigade"],
  church: ["St Mary's Church", "St Nicholas Orthodox Church", "the Methodist chapel", "the Holy Trinity parish", "St Anthony's Cathedral"],
  ship: ["the SS Columbia", "the RMS Lucania", "the SS Zeeland", "the SS Normandie"],
  firm: ["Bethlehem Steel", "the Ford Motor Company", "the Cunard Line", "the Singer factory"],
  hospital: ["Mercy Hospital", "St Luke's Hospital"],
};
/* a surname or a given name that is also a place; the person is not the place */
export const PLACE_SURNAMES = ["Stirling", "Preston", "Lancaster", "Chester", "Warwick", "Carlisle", "Windsor", "Bradford"];
export const PLACE_GIVEN = { f: ["Florence", "Victoria", "Adelaide", "Georgia"], m: ["Lincoln", "Chester"] };

/* every name a card for this place may carry */
export const accepted = (pl) => [pl.en, pl.hr, pl.it, pl.de].concat(pl.alias || []).filter(Boolean);
