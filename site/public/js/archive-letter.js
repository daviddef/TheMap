/* WRITE TO THIS ARCHIVE (roadmap 2.5, 29 Dec 2026). A short, polite first letter to an archive, in the archive's own language, built in the browser from what the reader types.
   Nothing is sent, stored or put in the address: the letter is shown, can be copied, and opens in the reader's own e-mail program when the archive has an address.
   What it asks is only what an archive can answer in a line: do you hold the registers for that place and those years, may I consult them or ask for a search, and what would it cost.
   It claims nothing about this family and nothing about what the archive holds. An empty field is written as «[the village]», never guessed.
   Classic script, no dependencies; also loadable by node for the tests (module.exports). */
(function (root) {
  "use strict";
  var LANG = { HR: "hr", BA: "hr", ME: "hr", RS: "hr", SI: "sl", IT: "it", SM: "it", AT: "de", DE: "de", CH: "de", LI: "de", LU: "de", ES: "es", AR: "es", UY: "es", CL: "es", MX: "es", PE: "es", CO: "es", VE: "es", PL: "pl", CZ: "cs", SK: "cs", HU: "hu", FR: "fr", BE: "fr", PT: "pt", BR: "pt" };
  var NAME = { en: "English", hr: "Croatian", sl: "Slovenian", it: "Italian", de: "German", es: "Spanish", pl: "Polish", cs: "Czech", hu: "Hungarian", fr: "French", pt: "Portuguese" };
  var ORDER = ["en", "hr", "sl", "it", "de", "es", "pl", "cs", "hu", "fr", "pt"];

  /* Each language: how the letter opens, what it is looking for (kinds b / m / d), the question, the offer and the close. `who(g, s)` names the person or the surname; `years` is already «1880» or «1880–1890». */
  var T = {
    en: { subject: "Genealogical enquiry", greet: "Dear Sir or Madam,", join: " and ", kinds: { b: "birth or baptism records", m: "marriage records", d: "death or burial records" },
      intro: function (p) { return "I am researching my family history, and my ancestors came from " + p + "."; },
      look: function (k, w, y) { return "I am looking for " + k + " for " + w + (y ? ", " + y : "") + "."; },
      who: function (g, s) { return g ? g + " " + s : "the surname " + s; },
      ask: function (p) { return "Could you tell me whether you hold the registers for " + p + " for those years, whether I may consult them or ask you to search, and what it would cost?"; },
      offer: "I am glad to pay any fee; please tell me how.", thanks: "Thank you very much.", sign: "Yours faithfully," },
    hr: { subject: "Genealoški upit", greet: "Poštovani,", join: " i ", kinds: { b: "zapise o rođenju ili krštenju", m: "zapise o vjenčanju", d: "zapise o smrti ili ukopu" },
      intro: function (p) { return "Istražujem povijest svoje obitelji; moji preci potječu iz mjesta " + p + "."; },
      look: function (k, w, y) { return "Tražim " + k + " za " + w + (y ? ", " + y : "") + "."; },
      who: function (g, s) { return g ? "osobu " + g + " " + s : "prezime " + s; },
      ask: function (p) { return "Možete li mi reći čuvate li matične knjige za " + p + " za te godine, mogu li ih pregledati ili zatražiti pretragu te koliko bi to stajalo?"; },
      offer: "Rado ću platiti svaku naknadu; molim da mi javite kako.", thanks: "Hvala vam puno.", sign: "S poštovanjem," },
    sl: { subject: "Rodoslovno povpraševanje", greet: "Spoštovani,", join: " in ", kinds: { b: "zapise o rojstvu ali krstu", m: "zapise o poroki", d: "zapise o smrti ali pokopu" },
      intro: function (p) { return "Raziskujem zgodovino svoje družine; moji predniki izvirajo iz kraja " + p + "."; },
      look: function (k, w, y) { return "Iščem " + k + " za " + w + (y ? ", " + y : "") + "."; },
      who: function (g, s) { return g ? "osebo " + g + " " + s : "priimek " + s; },
      ask: function (p) { return "Ali mi lahko sporočite, ali hranite matične knjige za " + p + " za ta leta, ali jih lahko pregledam ali naročim iskanje in koliko bi to stalo?"; },
      offer: "Z veseljem plačam vsak strošek; prosim, sporočite mi, kako.", thanks: "Najlepša hvala.", sign: "Lep pozdrav," },
    it: { subject: "Richiesta genealogica", greet: "Gentili Signori,", join: " e ", kinds: { b: "atti di nascita o di battesimo", m: "atti di matrimonio", d: "atti di morte o di sepoltura" },
      intro: function (p) { return "Sto ricostruendo la storia della mia famiglia; i miei antenati provenivano da " + p + "."; },
      look: function (k, w, y) { return "Cerco " + k + " per " + w + (y ? ", " + y : "") + "."; },
      who: function (g, s) { return g ? g + " " + s : "il cognome " + s; },
      ask: function (p) { return "Potete dirmi se conservate i registri di " + p + " di quegli anni, se posso consultarli o chiedere una ricerca e quanto costerebbe?"; },
      offer: "Pagherò volentieri ogni spesa; vi prego di indicarmi come.", thanks: "Vi ringrazio molto.", sign: "Cordiali saluti," },
    de: { subject: "Genealogische Anfrage", greet: "Sehr geehrte Damen und Herren,", join: " und ", kinds: { b: "Geburts- oder Taufeinträge", m: "Heiratseinträge", d: "Sterbe- oder Begräbniseinträge" },
      intro: function (p) { return "Ich erforsche meine Familiengeschichte; meine Vorfahren stammen aus " + p + "."; },
      look: function (k, w, y) { return "Ich suche " + k + " zu " + w + (y ? ", " + y : "") + "."; },
      who: function (g, s) { return g ? g + " " + s : "dem Familiennamen " + s; },
      ask: function (p) { return "Können Sie mir mitteilen, ob Sie die Register für " + p + " aus diesen Jahren verwahren, ob ich sie einsehen oder eine Recherche beauftragen kann und was das kostet?"; },
      offer: "Gebühren zahle ich gern; bitte teilen Sie mir mit, wie.", thanks: "Vielen Dank.", sign: "Mit freundlichen Grüßen," },
    es: { subject: "Consulta genealógica", greet: "Estimados señores:", join: " y ", kinds: { b: "actas de nacimiento o bautismo", m: "actas de matrimonio", d: "actas de defunción o entierro" },
      intro: function (p) { return "Estoy investigando la historia de mi familia; mis antepasados procedían de " + p + "."; },
      look: function (k, w, y) { return "Busco " + k + " " + w + (y ? ", " + y : "") + "."; },
      who: function (g, s) { return g ? "a nombre de " + g + " " + s : "con el apellido " + s; },
      ask: function (p) { return "¿Podrían decirme si conservan los registros de " + p + " de esos años, si puedo consultarlos o solicitar una búsqueda y cuánto costaría?"; },
      offer: "Pagaré con gusto cualquier tarifa; les ruego que me indiquen cómo.", thanks: "Muchas gracias.", sign: "Atentamente," },
    pl: { subject: "Zapytanie genealogiczne", greet: "Szanowni Państwo,", join: " i ", kinds: { b: "aktów urodzenia lub chrztu", m: "aktów małżeństwa", d: "aktów zgonu lub pochówku" },
      intro: function (p) { return "Badam historię mojej rodziny; moi przodkowie pochodzili z miejscowości " + p + "."; },
      look: function (k, w, y) { return "Szukam " + k + " dotyczących " + w + (y ? ", " + y : "") + "."; },
      who: function (g, s) { return g ? "osoby " + g + " " + s : "nazwiska " + s; },
      ask: function (p) { return "Czy mogliby Państwo napisać, czy przechowują księgi dla " + p + " z tych lat, czy mogę je przejrzeć lub zlecić kwerendę i ile by to kosztowało?"; },
      offer: "Chętnie pokryję wszelkie opłaty; proszę o informację, jak to zrobić.", thanks: "Serdecznie dziękuję.", sign: "Z poważaniem," },
    cs: { subject: "Genealogický dotaz", greet: "Vážení,", join: " a ", kinds: { b: "zápisy o narození nebo křtu", m: "zápisy o sňatku", d: "zápisy o úmrtí nebo pohřbu" },
      intro: function (p) { return "Zkoumám historii své rodiny; moji předkové pocházeli z obce " + p + "."; },
      look: function (k, w, y) { return "Hledám " + k + " týkající se " + w + (y ? ", " + y : "") + "."; },
      who: function (g, s) { return g ? "osoby " + g + " " + s : "příjmení " + s; },
      ask: function (p) { return "Mohli byste mi sdělit, zda uchováváte matriky obce " + p + " z těchto let, zda do nich mohu nahlédnout nebo požádat o rešerši a kolik by to stálo?"; },
      offer: "Rád(a) zaplatím jakýkoli poplatek; sdělte mi prosím, jak.", thanks: "Děkuji.", sign: "S pozdravem," },
    hu: { subject: "Családfakutatási megkeresés", greet: "Tisztelt Hölgyem/Uram!", join: " és ", kinds: { b: "születési vagy keresztelési", m: "házassági", d: "halotti vagy temetési" },
      intro: function (p) { return "A családom történetét kutatom; az őseim " + p + " településről származnak."; },
      look: function (k, w, y) { return "Keresem " + w + " " + k + " bejegyzéseket" + (y ? ", " + y : "") + "."; },
      who: function (g, s) { return g ? s + " " + g + " nevére szóló" : s + " családnévre vonatkozó"; },
      ask: function (p) { return "Meg tudnák mondani, hogy őrzik-e " + p + " anyakönyveit ezekből az évekből, megtekinthetem-e őket vagy kérhetek-e kutatást, és mennyibe kerülne?"; },
      offer: "Szívesen megfizetek minden díjat; kérem, jelezzék, hogyan.", thanks: "Köszönöm szépen.", sign: "Tisztelettel," },
    fr: { subject: "Demande généalogique", greet: "Madame, Monsieur,", join: " et ", kinds: { b: "des actes de naissance ou de baptême", m: "des actes de mariage", d: "des actes de décès ou de sépulture" },
      intro: function (p) { return "Je fais des recherches sur l'histoire de ma famille ; mes ancêtres venaient de " + p + "."; },
      look: function (k, w, y) { return "Je cherche " + k + " " + w + (y ? ", " + y : "") + "."; },
      who: function (g, s) { return g ? "au nom de " + g + " " + s : "au nom de famille " + s; },
      ask: function (p) { return "Pourriez-vous m'indiquer si vous conservez les registres de " + p + " pour ces années, si je peux les consulter ou demander une recherche, et combien cela coûterait ?"; },
      offer: "Je paierai volontiers tous frais ; merci de m'indiquer comment.", thanks: "Je vous remercie.", sign: "Cordialement," },
    pt: { subject: "Pedido genealógico", greet: "Prezados senhores,", join: " e ", kinds: { b: "registros de nascimento ou batismo", m: "registros de casamento", d: "registros de óbito ou sepultamento" },
      intro: function (p) { return "Estou pesquisando a história da minha família; meus antepassados vieram de " + p + "."; },
      look: function (k, w, y) { return "Procuro " + k + " " + w + (y ? ", " + y : "") + "."; },
      who: function (g, s) { return g ? "em nome de " + g + " " + s : "com o sobrenome " + s; },
      ask: function (p) { return "Poderiam informar se guardam os registros de " + p + " desses anos, se posso consultá-los ou solicitar uma busca e quanto custaria?"; },
      offer: "Pagarei com prazer qualquer taxa; peço que me informem como.", thanks: "Muito obrigado(a).", sign: "Atenciosamente," }
  };

  /* the years as a phrase, one year («around 1880») or a range («between 1880 and 1890»), in each language */
  var YR = {
    en: function (a, b) { return b ? "between " + a + " and " + b : "around " + a; }, hr: function (a, b) { return b ? "između " + a + ". i " + b + ". godine" : "oko " + a + ". godine"; },
    sl: function (a, b) { return b ? "med letoma " + a + " in " + b : "okoli leta " + a; }, it: function (a, b) { return b ? "tra il " + a + " e il " + b : "intorno al " + a; },
    de: function (a, b) { return b ? "zwischen " + a + " und " + b : "um das Jahr " + a; }, es: function (a, b) { return b ? "entre " + a + " y " + b : "hacia el año " + a; },
    pl: function (a, b) { return b ? "między " + a + " a " + b : "około roku " + a; }, cs: function (a, b) { return b ? "mezi lety " + a + " a " + b : "kolem roku " + a; },
    hu: function (a, b) { return b ? a + " és " + b + " között" : a + " körül"; }, fr: function (a, b) { return b ? "entre " + a + " et " + b : "vers " + a; },
    pt: function (a, b) { return b ? "entre " + a + " e " + b : "por volta de " + a; }
  };
  function clean(v) { return String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, 120); }
  function langFor(cc) { return LANG[String(cc || "").toUpperCase()] || "en"; }
  function listKinds(t, kinds) {
    var out = ["b", "m", "d"].filter(function (k) { return kinds && kinds[k]; }).map(function (k) { return t.kinds[k]; });
    if (!out.length) out = [t.kinds.b, t.kinds.m, t.kinds.d];
    return out.length === 1 ? out[0] : out.slice(0, -1).join(", ") + t.join + out[out.length - 1];
  }
  function yearsText(from, to) {
    var a = clean(from).replace(/[^\d]/g, "").slice(0, 4), b = clean(to).replace(/[^\d]/g, "").slice(0, 4);
    return a && b && a !== b ? a + "\u2013" + b : a || b;
  }
  function yearsPhrase(l, from, to) {
    var a = clean(from).replace(/[^\d]/g, "").slice(0, 4), b = clean(to).replace(/[^\d]/g, "").slice(0, 4);
    if (a && b && +a > +b) { var x = a; a = b; b = x; }
    if (!a && !b) return "";
    if (!a || a === b) return YR[l](a || b, "");
    return b ? YR[l](a, b) : YR[l](a, "");
  }
  /* The letter as {subject, body}. `f`: surname, given, place, from, to, name, kinds {b,m,d}, lang. Empty fields become bracketed prompts, in the letter's own language of the prompt «[surname]». */
  function compose(f) {
    f = f || {};
    var l = T[f.lang] ? f.lang : "en", t = T[l];
    var s = clean(f.surname) || "[surname]", g = clean(f.given), p = clean(f.place) || "[village or town]", n = clean(f.name) || "[your name]";
    var y = yearsPhrase(l, f.from, f.to);
    var body = [t.greet, "", t.intro(p), t.look(listKinds(t, f.kinds), t.who(g, s), y), t.ask(p), t.offer, "", t.thanks, "", t.sign, n].join("\n");
    return { lang: l, language: NAME[l], subject: t.subject + ": " + s + (clean(f.place) ? ", " + clean(f.place) : ""), body: body };
  }
  function mailto(email, letter) {
    if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email || "")) return "";
    return "mailto:" + email + "?subject=" + encodeURIComponent(letter.subject) + "&body=" + encodeURIComponent(letter.body);
  }

  var api = { compose: compose, mailto: mailto, langFor: langFor, LANGS: ORDER, NAME: NAME, yearsText: yearsText, yearsPhrase: yearsPhrase };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.raLetter = api;

  /* ---- the form on the page ---------------------------------------------------------------------------------------------------------------- */
  if (!root.document) return;
  function init() {
    var form = root.document.getElementById("al-form");
    if (!form) return;
    var $ = function (id) { return root.document.getElementById(id); };
    var email = form.getAttribute("data-email") || "", out = $("al-out"), send = $("al-send"), copy = $("al-copy"), sel = $("al-lang"), say = $("al-say");
    ORDER.forEach(function (c) { var o = root.document.createElement("option"); o.value = c; o.textContent = NAME[c]; sel.appendChild(o); });
    sel.value = langFor(form.getAttribute("data-cc"));
    function read() {
      return { lang: sel.value, surname: $("al-surname").value, given: $("al-given").value, place: $("al-place").value, from: $("al-from").value, to: $("al-to").value, name: $("al-name").value,
        kinds: { b: $("al-b").checked, m: $("al-m").checked, d: $("al-d").checked } };
    }
    function draw() {
      var L = compose(read()); out.value = L.body;
      var m = mailto(email, L); if (m) { send.href = m; send.hidden = false; } else send.hidden = true;
      say.textContent = L.language === "English" ? "" : "Written in " + L.language + ", the archive's own language. Check the wording before you send it.";
    }
    form.addEventListener("submit", function (e) { e.preventDefault(); });   /* Enter in a field must not reload the page and lose the letter */
    form.addEventListener("input", draw);
    copy.addEventListener("click", function () {
      var done = function () { copy.textContent = "Copied"; root.setTimeout(function () { copy.textContent = "Copy the letter"; }, 1800); };
      try { if (root.navigator.clipboard) { root.navigator.clipboard.writeText(out.value).then(done, function () { out.select(); }); return; } } catch (e) { /* fall through */ }
      out.select(); try { root.document.execCommand("copy"); done(); } catch (e2) { /* the text is selected */ }
    });
    draw();
  }
  if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", init); else init();
})(typeof window !== "undefined" ? window : globalThis);
