/* WHO IS WHOSE PARENT, SAID THE WAY PEOPLE SAY IT. David, with a story told as a post tells it:
     «my father mirko comes from senj, croatia. he married my mother in 1980. he was born in 1951 to mirko and milica. milica was from senj, but mirko was from crikvenica.
      my grandfather mirko was born in 1925.»
   The story reader (story-engine.js) understands «his father mirko was from crikvenica», and does not understand «he was born in 1951 to mirko and milica»: it read «to mirko» as a
   journey to a village called Mirko, lost the grandparents, and gave the father his grandfather's birth year. This turns the loose ways of naming parents into the explicit
   wording the reader already handles, before it reads, and the page shows the writer exactly how their words were read, so nothing is hidden:

     «he was born in 1951 to mirko and milica»                   ->  «he was born in 1951.» and «his father mirko ...», «his mother milica ...»
     «milica was from senj, but mirko was from crikvenica»       ->  what is said of each parent is joined to that parent
     «my grandfather mirko was born in 1925» (his father is Mirko)  ->  the same parent, not a third Mirko

   Rules, not AI: a pattern on the words, nothing looked up, no fact added. A name is never given a fact the writer did not say about it; where this cannot tell who is meant it
   changes nothing. A classic script: window.raStoryKin, and module.exports for the tests. */
(function (root) {
  "use strict";
  var KIN = "father|mother|grandfather|grandmother|uncle|aunt|brother|sister|husband|wife|son|daughter|great-grandfather|great-grandmother|great grandfather|great grandmother";
  var MALE = /^(?:father|grandfather|uncle|brother|husband|son|great[- ]grandfather)$/i;
  var NOTNAME = /^(?:the|a|an|his|her|my|our|their|two|three|four|parents|wife|husband|mother|father|him|them|us|me|and|or|but|to|of|in|at|on|from|who|whom|that|this|one|each|both|all|go|see|be|have|do|get)$/i;
  /* three-letter names are not in the given-name map the page loads (names under four letters are left out of it); these are common enough, after a word like wife or sister, to be names */
  var SHORT = /^(?:ada|ann|amy|eva|ina|ida|ema|ivo|ivy|joe|tom|tim|sam|ben|dan|jim|bob|ted|ray|roy|ian|leo|max|pat|kim|sue|zoe|una|mia|ela|eli|rob|ana|ivi|jan|jon|kay|liz|meg|nan|pam|ron|stu|viv|win|lou|abe|ned|hal|gus|les|len|bea|dot|flo|fay|joy|mae|may|ola|ora|ria|sia|tea|tia|uma|vic|zan|zac)$/i;
  var NOTVERB = /^(?:born|died|came|left|lived|moved|married|was|were|had|has|have|still|also|then|later|too|now|ever|never|never|always|stayed|went|sailed|arrived|worked|passed|raised|brought|said|told|says|did|does|got|would|could|will|can|may|just|only|very|really|here|there|where|when|while|after|before|since|until|because|though|although|about|around|over|under|into|onto|with|without|for|by|as|if|so|not|no|yes|old|young|dead|alive|gone|well|good|sick|ill|poor|rich)$/i;
  /* THE WORDS FOR A RELATION, IN ONE TABLE. Family words the page rewrites to its plain ones (grandfather, grandmother): a word added here is understood by every rule below.
     (Nan, Nana, Pop, Gran, Granny, Opa, Oma, Opi, Omi, Nonno, Nonna, Nono, Nona, Baba, Deda, Baka, Grandad, Granddad ...) */
  var KIN_WORDS = {
    grandmother: ["nan", "nana", "nanna", "nanny", "gran", "granny", "grannie", "grandma", "nonna", "nona", "oma", "omi", "baba", "baka"],
    grandfather: ["grandad", "granddad", "grandpa", "gramps", "nonno", "nono", "opa", "opi", "dida", "deda", "dedo", "pop", "pops", "poppy"]
  };
  /* what stands after «my» for one person: the plain words the reader knows (everyday() has already turned nan, opa ... into these) */
  var KINS = "(?:(?:great[- ]*)*grand(?:father|mother)|(?:step|half)[- ]?(?:father|mother|brother|sister|son|daughter)|(?:father|mother|brother|sister|son|daughter)[- ]in[- ]law|father|mother|dad|mum|mom|mam|uncle|aunt|aunty|auntie|brother|sister|husband|wife|son|daughter|cousin|niece|nephew)";
  /* a word that starts what is SAID of someone: after «my father Osric» one of these means Osric is a name and a new sentence's subject */
  /* the relatives of the person a story is about, said «his brother», «her sister»: told in a sentence of their own they are collateral kin, not the person's own journey */
  var SIBKINS = "(?:(?:older|elder|younger|little|big|eldest|youngest|twin|half|step)[- ]*)?(?:brother|sister|uncle|aunt|aunty|auntie|cousin|wife|husband|son|daughter|niece|nephew)";
  var SAYS = "was|were|is|are|came|comes|had|has|took|moved|left|lived|died|married|worked|went|emigrated|migrated|settled|stayed|remained|sailed|fled|arrived|returned|travelled|traveled|born|never|also|still|later|then|always|got|gave|brought|passed|served|fought|joined|grew|raised|ran|built|owned|kept|stayed|disappeared|vanished|survived|escaped|retired|loved|hated|met|wed|took";
  var NAME = "([\\p{L}][\\p{L}'\\u2019-]{1,})";
  var SHE = /^(?:margaret|elizabeth|mary|helen|susan|jane|anne?|catherine|katherine|ruth|joan|edith|ethel|harriet|alice|dorothy|frances|agnes|ellen|margery|rose|grace|joyce|florence|jean|irene|doris|muriel|gladys|mabel|violet|lilian|evelyn|marjorie|christine|janet|isabel|isobel|rachel|esther|sarah|hannah|judith|charlotte|louise|claire|julie|marie|sophie|ingrid|astrid|bridget|kathleen|eileen|maureen|doreen|aoife|ivy|beatrice|phyllis|winifred)$/i;
  /* names that end in a and are men's (Croatian and neighbours): the common ones; any other name in -a, -e, -ica, -ina, -ka is taken as a woman's */
  var MASC_A = /^(?:luka|nikola|ilija|toma|sava|jura|andrija|mirza|kosta|bora|vuka|jovica|kuzma|žarko|zarko|joša|josa|ante|tonći|tonci|matija|mate|jure|stipe|dane|ive)$/i;
  function fem(n) { n = String(n || "").toLowerCase(); return !MASC_A.test(n) && /(?:a|e|ica|ina|ka)$/.test(n); }
  /* the same name, allowing one slipped letter in a name of five or more ("milca" for Milica): typing is not spelling */
  function same(a, b) {
    a = String(a).toLowerCase(); b = String(b).toLowerCase(); if (a === b) return true;
    if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1 || a.charAt(0) !== b.charAt(0)) return false;
    var i = 0; while (i < a.length && i < b.length && a.charAt(i) === b.charAt(i)) i++;
    if (i >= Math.min(a.length, b.length) - (a.length === b.length ? 1 : 0)) return false;   /* a different last letter is a different name (Josip, Josipa; Marko, Marka) */
    if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);                 /* one letter changed */
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);   /* one letter missing */
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /* A SLIPPED KEY IN «FATHER» OR «MOTHER», straight after my, his, her or their: two letters swapped, one dropped, or a stray «e» or «h» put in. Real words that close
     are not in the list («farther», «fatter», «mouther»), and nothing is changed anywhere else in a sentence. */
  var TYPOS = {};
  ["father", "mother"].forEach(function (w) {
    for (var i = 0; i < w.length - 1; i++) TYPOS[w.slice(0, i) + w.charAt(i + 1) + w.charAt(i) + w.slice(i + 2)] = w;
    for (var j = 1; j < w.length; j++) TYPOS[w.slice(0, j) + w.slice(j + 1)] = w;
    for (var k = 2; k < w.length; k++) { TYPOS[w.slice(0, k) + "e" + w.slice(k)] = w; TYPOS[w.slice(0, k) + "h" + w.slice(k)] = w; }
  });
  ["father", "mother", "mater", "fathe", "mothe", "moter", "faher", "ather", "other"].forEach(function (w) { delete TYPOS[w]; });
  /* «myfe Cristina», «my wfie», «mywife»: the word for a wife with a key slipped, or run into «my». Read as «my wife»; only straight after my, so no other word is touched. */
  function mendWife(text, notes) {
    return text.replace(/\bmy(?:\s+)?(?:fe|wfe|wfie|wief|wiffe|wife)\b|\bmy\s+(?:wfe|wfie|wief|wiffe|wif)\b/gi, function (all) {
      if (/^my\s+wife$/i.test(all)) return all;
      notes.push("«" + all + "» read as «my wife».");
      return all.charAt(0) === "M" ? "My wife" : "my wife";
    });
  }
  function mendKin(text, notes) {
    text = mendWife(text, notes);
    return text.replace(/\b((?:my|his|her|their)\s+(?:(?:grand|great[- ]grand)?(?:father|mother|dad|mum|mom)(?:'|’)?s?\s+)?(?:grand|great[- ]grand)?)([a-z]{5,8}?)((?:'|’)?s)?(?![\p{L}'’-])/giu, function (all, lead, word, s) {
      var right = Object.prototype.hasOwnProperty.call(TYPOS, word.toLowerCase()) ? TYPOS[word.toLowerCase()] : null; if (!right) return all;
      notes.push("«" + word + (s || "") + "» read as «" + right + (s || "") + "».");
      return lead + right + (s || "");
    });
  }

  /* A NAME BETWEEN COMMAS, as a tidier or a careful writer puts it: «My father, Marko Horvat, died in 2021», «my mother, Rosa, in 1971». The reader took the commas to end
     the person and lost the name, so they are taken out. Only straight after the word for what the person is, when the first word is a given name, and never when another
     name follows the closing comma (that is a list: «with my mother, Anna, Peter and Luka»). */
  var ROLE = "(?:(?:grand|great[- ]grand)?(?:father|mother)|dad|mum|mom|grandpa|grandma|wife|husband|brother|sister|uncle|aunt|son|daughter)";
  var NOTPART = /^(?:and|or|but|who|whom|whose|the|a|an|in|on|at|of|to|from|with|for|by|is|was|are|were|had|has|born|died|married|my|his|her|their|when|where|which|that|then|also|too)$/i;
  function appose(text, isGiven) {
    var re = new RegExp("\\b((?:my|his|her|their)\\s+(?:" + ROLE + "(?:'|\u2019)?s?\\s+)?" + ROLE + ")\\s*,[ \\t]*([\\p{L}'\u2019-]{2,}(?:[ \\t]+[\\p{L}'\u2019-]{2,}){0,4})(?:[ \\t]*(,)|(?=[ \\t]*(?:[.!?\\n]|$)))", "giu");
    return text.replace(re, function (all, lead, name, comma, at, whole) {
      var w = name.split(/\s+/), given = function (x) { return !NOTPART.test(x) && !NOTNAME.test(x) && !NOTVERB.test(x) && (isGiven(x) || SHORT.test(x)); };
      if (!given(w[0]) || w.some(function (x) { return NOTPART.test(x); })) return all;
      if (comma) { var next = /^\s*([\p{L}'\u2019-]+)/u.exec(whole.slice(at + all.length)); if (next && given(next[1])) return all; }
      return lead + " " + name;
    });
  }
  /* «MY PARENTS HEDDA AND ANSEL AND MY TWO BROTHERS AND I MOVED TO TORONTO IN 1964», «We came to Australia in 1966, my parents A and B and my two brothers and I, from Rijeka», «My father Brand,
     my two sisters and I left Senj for Winnipeg in 1951»: the story is about the parents, and the teller and the brothers and sisters went with them. The «and I» in the subject broke the pair of
     names (the page said it did not place the mother); said plainly, the parents move, the teller has two brothers, and both of them moved the same way (the page gives each brother or sister
     a journey of their own). A single parent and «I» is left as it is: the reader already takes it. */
  var WE_VERB = "(?:moved|came|left|emigrated|migrated|went|sailed|travelled|traveled|settled|arrived|returned|fled|escaped|relocated|flew|immigrated|crossed)";
  var WE_NUM = "(two|three|four|five|six|seven|eight|nine|ten|\\d{1,2})";
  function weLists(text, notes) {
    var SUBJ_REL = "(?:my|our)[ \\t]+(?:late[ \\t]+)?(?:(?:great[- ]*)?grandparents|parents|(?:(?:great[- ]*)*grand)?(?:father|mother)|dad|mum|mom)";
    function siblings(num, noun, vp, tail) {
      var n = /^\d/.test(num) ? +num : { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }[num.toLowerCase()];
      return ". I have " + num + " " + noun + ". " + (n === 2 ? "Both" : "All") + " of them " + vp + tail;
    }
    var A = new RegExp("(^|[.!?\\n][ \\t]*)((?:(?:in|by|around|during)[ \\t]+\\d{4}[ \\t]*,?[ \\t]*)?)(" + SUBJ_REL + "\\b[^.!?;\\n]*?)[ \\t]*(?:,|\\band\\b)[ \\t]*(?:(?:my|our)[ \\t]+)?(?:" + WE_NUM + "[ \\t]+(?:(?:older|elder|younger|little|big)[ \\t]+)?(brothers|sisters|siblings)[ \\t]*(?:,|\\band\\b)[ \\t]*)?I[ \\t]+(" + WE_VERB + "\\b[^.!?\\n]*)", "gimu");
    text = text.replace(A, function (all, start, pre, subj, num, noun, vp) {
      if (!num && !/\bparents\b/i.test(subj) && !/\b\p{Lu}[\p{L}'\u2019-]+[ \t]+(?:and|&)[ \t]+\p{Lu}[\p{L}'\u2019-]+\b/u.test(subj)) return all;
      if (/\b(?:and|,)[ \t]*$/i.test(subj)) return all;
      notes.push("«" + subj.trim() + (num ? " and my " + num + " " + noun : "") + " and I» is said of your family: the parents and the brothers and sisters went with you.");
      return start + pre + subj.trim() + " " + vp + (num ? siblings(num, noun, vp, "") : "");
    });
    var B = new RegExp("(^|[.!?\\n][ \\t]*)We[ \\t]+(" + WE_VERB + "\\b[^,.!?;\\n]*?)[ \\t]*,[ \\t]*(" + SUBJ_REL + "\\b[^.!?;\\n]*?)[ \\t]*(?:,|\\band\\b)[ \\t]*(?:(?:my|our)[ \\t]+)?(?:" + WE_NUM + "[ \\t]+(?:(?:older|elder|younger|little|big)[ \\t]+)?(brothers|sisters|siblings)[ \\t]*(?:,|\\band\\b)[ \\t]*)?I\\b([ \\t]*,[^.!?\\n]*)?", "gimu");
    return text.replace(B, function (all, start, vp, subj, num, noun, tail) {
      if (!num && !/\bparents\b/i.test(subj) && !/\b\p{Lu}[\p{L}'\u2019-]+[ \t]+(?:and|&)[ \t]+\p{Lu}[\p{L}'\u2019-]+\b/u.test(subj)) return all;
      tail = (tail || "").replace(/[ \t]+$/, "");
      notes.push("«We " + vp.trim() + ", " + subj.trim() + (num ? " and my " + num + " " + noun : "") + " and I» is said of your family: the parents and the brothers and sisters went with you.");
      return start + cap(subj.trim()) + " " + vp.trim() + tail + (num ? siblings(num, noun, vp.trim(), tail) : "");
    });
  }
  /* «MY FATHER AND MOTHER MOVED TO PERTH», «my parents moved»: said of both, so it is said of each. Only at the start of a sentence, of moving or living somewhere. */
  function bothParents(text, notes) {
    return text.replace(/(^|[.!?\n][ \t]*)(?:(?:and|then|later|so)[ \t]+)?(my[ \t]+(?:(?:father|dad)[ \t]+and[ \t]+(?:my[ \t]+)?(?:mother|mum|mom)|(?:mother|mum|mom)[ \t]+and[ \t]+(?:my[ \t]+)?(?:father|dad)|parents))[ \t]+((?:(?:then|later|both|all)[ \t]+)*(?:(?:are|were)[ \t]+(?:both[ \t]+)?from|come[ \t]+from|moved|emigrated|migrated|relocated|went|came|lived|settled|travelled|traveled|sailed|arrived|returned|left)\b[^.!?\n]*)/giu, function (all, start, who, rest) {
      if (/\b(?:children|kids|sons?|daughters?)\b/i.test(rest)) return all;
      var said = rest.replace(/^((?:(?:then|later)[ \t]+)*)(?:(?:both|all)[ \t]+)/i, "$1").replace(/\s+$/, "");
      said = said.replace(/^are\b/i, "is").replace(/^were\b/i, "was").replace(/^come\b/i, "comes");
      notes.push("«" + who + "» is said of your father and of your mother.");
      return start + "My father " + said + ". My mother " + said;
    });
  }

  /* «MY GRANDFATHER OTTOKAR AND MY GRANDMOTHER HANNELORE CAME FROM GRAZ», «my Opa Ottokar and Oma Hannelore settled in Chicago», «my Grandad Ezekiel and Granny Isolde were from Galway»: two named grandparents, said of
     together, are «my grandparents Ottokar and Hannelore», the form the reader already reads as two people (the second name was lost). The grandfather's name goes first, whichever way the couple was written. */
  function coupleNamed(text, notes) {
    var M = "grand(?:father|pa|dad|ad)|abuelo|" + KIN_WORDS.grandfather.join("|"), F = "grand(?:mother|ma|mom|mum)|abuela|" + KIN_WORDS.grandmother.join("|"), NAME = "(\\p{Lu}[\\p{L}'\u2019-]+)", V = "(?:came|come|were|are|moved|emigrated|migrated|relocated|lived|settled|went|left|sailed|arrived|returned|travelled|traveled|fled|escaped|stayed|remained|from|both)";
    var re = new RegExp("(^|[.!?\\n][ \\t]*)((?:(?:and|then|later|so)[ \\t]+)?)my[ \\t]+(?:(" + M + ")[ \\t]+" + NAME + "[ \\t]+and[ \\t]+(?:my[ \\t]+)?(?:" + F + ")|(" + F + ")[ \\t]+" + NAME + "[ \\t]+and[ \\t]+(?:my[ \\t]+)?(?:" + M + "))[ \\t]+" + NAME + "(?=[ \\t]+" + V + "\\b)", "giu");
    return text.replace(re, function (all, start, lead, m1, n1, f2, n2, tail) {
      var grandfather = m1 ? n1 : tail, grandmother = m1 ? tail : n2;
      if (!m1) { grandfather = tail; grandmother = n2; }
      notes.push("\u00ab" + all.replace(/^[.!?\s]+/, "").trim() + "\u00bb is said of both: your grandfather " + grandfather + " and your grandmother " + grandmother + ".");
      return start + lead + "My grandparents " + grandfather + " and " + grandmother;
    });
  }

  /* «dob 1924», «b. 1924», «my grandfather's date of birth is 1924»: said as «born», which is the word the reader knows (and the full stop of «b.» no longer ends the sentence) */
  function birthWords(text, notes) {
    var DOB = "(?:date\\s+of\\s+birth|d\\.o\\.b\\.?|dob\\b|birth\\s*date|birth\\s+year|year\\s+of\\s+birth)";
    var DATE = "(?=(?:\\d{1,2}(?:st|nd|rd|th)?[ ./-]+(?:(?:of[ ]+)?\\p{L}+[ ./-]+|\\d{1,2}[ ./-]+))?(?:1[5-9]|20)\\d\\d\\b)";
    function say(all, to) { notes.push("«" + all.replace(/^[\s,(]+|[\s:,-]+$/g, "") + "» read as «born»."); return to; }
    return text
      .replace(new RegExp("(?:'|’)s[ \\t]+" + DOB + "[ \\t]*(?:is|was|:|-)?[ \\t]*(?:in[ \\t]+)?" + DATE, "giu"), function (all) { return say(all.replace(/^['’]s\s+/, ""), " was born "); })
      .replace(new RegExp(",?[ \\t]*\\b" + DOB + "[ \\t]*(?:is|was|:|-)?[ \\t]*" + DATE, "giu"), function (all) { return say(all, " born "); })
      .replace(/(^|[\s,(])b\.[ \t]*(?=(?:1[5-9]|20)\d\d\b)/g, function (all, lead) { return say("b.", lead + "born "); })
      .replace(/(^|[\s,(])d\.[ \t]*(?=(?:1[5-9]|20)\d\d\b)/g, function (all, lead) { notes.push("«d.» read as «died»."); return lead + "died "; });
  }

  /* THE WORDS FAMILIES USE. «my nonna», «me mum n dad», «my mothers mothers name», «(1921-1991)», «NZ», «the states»: each is turned into the plain words the reader knows,
     and the page says so. Nothing is added: only the same thing said another way. */
  var GRANS = KIN_WORDS.grandmother.join("|"), GRANDADS = KIN_WORDS.grandfather.join("|");
  function everyday(text, isGiven, notes) {
    function note(was, now) { var n = "«" + was + "» read as «" + now + "»."; if (notes.indexOf(n) < 0) notes.push(n); }
    function swap(t, re, fn) { return t.replace(re, function () { var a = arguments, out = fn.apply(null, a); if (out !== a[0]) note(a[0].trim(), out.trim()); return out; }); }
    var t = text;
    t = swap(t, /(^|\n)[ \t]*generation[ \t]+\d+[ \t]*[:.\-\u2013][ \t]*/gi, function (all, lead) { return lead; });
    t = swap(t, /(^|[.!?\n][ \t]*)on[ \t]+my[ \t]+(?:mum|mom|mother|dad|father)['\u2019]?s[ \t]+side[ \t]*:[ \t]*(?=(?:my[ \t]+)?(?:dad|mum|mom|father|mother)\b)/gi, function (all, lead) { return lead; });
    t = swap(t, /(^|[.!?\n][ \t]*)(?:i[ \t]+(?:think|believe|reckon)|apparently|supposedly|as[ \t]+far[ \t]+as[ \t]+i[ \t]+know)[ \t]*,?[ \t]+(?=(?:that[ \t]+)?(?:my|he|she)\b)/gi, function (all, lead) { return lead; });
    t = swap(t, /\bc(?:irc|c)?a?\.[ \t]*(?=(?:1[5-9]|20)\d\d)/gi, function () { return "about "; });
    t = swap(t, /\bme[ \t]+(?=(?:mum|mom|dad|nan|nanna|grandad|granddad|gran|folks|parents)\b)/gi, function () { return "my "; });
    t = swap(t, /\bmy[ \t]+folks\b/gi, function () { return "my parents"; });
    t = swap(t, /\b(mum|mom|dad)[ \t]+(?:n|'n'|&)[ \t]+(mum|mom|dad)\b/gi, function (all, a, b) { return a + " and " + b; });
    t = swap(t, new RegExp("\\b(my[ \\t]+(?:(?:other|late|dear|old|own)[ \\t]+)?(?:(?:great[- ]*)*)?)(" + GRANS + ")(?![\\p{L}'\\u2019-])", "giu"), function (all, lead, w) { return lead.replace(/\b(?:other|late|dear|old|own)[ \t]+/i, "") + "grandmother"; });
    t = swap(t, new RegExp("\\b(my[ \\t]+(?:(?:other|late|dear|old|own)[ \\t]+)?(?:(?:great[- ]*)*)?)(" + GRANDADS + ")(?![\\p{L}'\\u2019-])", "giu"), function (all, lead, w) { return lead.replace(/\b(?:other|late|dear|old|own)[ \t]+/i, "") + "grandfather"; });
    /* «my mothers mothers name», «my dads side»: the apostrophe left out */
    t = swap(t, /\b(my[ \t]+(?:mother|father|mum|mom|dad))s(?=[ \t]+(?:mother|father|mum|mom|dad|side|family)s?\b)/gi, function (all, a) { return a + "'s"; });
    t = swap(t, /\b((?:mother|father|mum|mom|dad)'s[ \t]+(?:mother|father|mum|mom|dad))s(?=[ \t]+name\b)/gi, function (all, a) { return a + "'s"; });
    /* «paternal grandfather» and «maternal grandmother», when more than one grandparent is told: each side said as it is */
    if ((t.match(/\bmy[ \t]+(?:(?:paternal|maternal)[ \t]+)?grand(?:father|mother)\b/gi) || []).length > 1)
      t = swap(t, /\bmy[ \t]+(paternal|maternal)[ \t]+grand(father|mother)\b/gi, function (all, side, g) { return "my " + (side.toLowerCase() === "paternal" ? "father's " : "mother's ") + g.toLowerCase(); });
    /* «Dad was Carmelo and mum was Dolores», in a story told as «my» */
    if (/\bmy[ \t]+(?:parents|mum|mom|dad|mother|father)\b/i.test(t)) {
      t = swap(t, /\bborn[ \t]+(in[ \t]+)?((?:1[89]|20)\d\d)[ \t]+and[ \t]+(?:my[ \t]+)?(mum|mom|dad)[ \t]+(?:in[ \t]+)?((?:1[89]|20)\d\d)\b/gi, function (all, i, y1, who, y2) { return "born " + (i || "") + y1 + ". My " + who.toLowerCase() + " was born in " + y2; });
      t = swap(t, /[ \t]+and[ \t]+(mum|mom|dad)(?=[ \t]+(?:was|is|came|died|moved)\b)/gi, function (all, who) { return ". My " + who.toLowerCase(); });
      t = swap(t, /(^|[.!?\n][ \t]*)(dad|mum|mom)(?=[ \t]+(?:was|is|came|died|moved|born|had|worked|left)\b)/gi, function (all, lead, who) { return lead + "My " + who.toLowerCase(); });
    }
    /* «my mother took us to Graz», «brought the children from Split to Chicago»: the one who took them went too */
    t = swap(t, /\b(?:took|brought|moved|carried|shipped)[ \t]+(?:us|the[ \t]+(?:family|children|kids))(?:[ \t]+(?:children|kids|all))?[ \t]+(?=(?:from|to|back|across|over|out|away)\b)/gi, function () { return "moved "; });
    /* «Pavo (1921-1991)» */
    t = swap(t, /(\p{Lu}[\p{L}'\u2019-]+(?:[ \t]+\p{Lu}[\p{L}'\u2019-]+){0,3})[ \t]*\([ \t]*((?:1[5-9]|20)\d\d)[ \t]*[-\u2013\u2014][ \t]*((?:1[5-9]|20)\d\d)[ \t]*\)/gu, function (all, name, a, b) { return name.split(/[ \t]+/).some(function (w) { return isGiven(w); }) && +b >= +a ? name + " born " + a + ", died " + b + "," : all; });
    t = swap(t, /\bNZ\b/g, function () { return "New Zealand"; });
    t = swap(t, /\b(to|in|from|for)[ \t]+the[ \t]+states\b/gi, function (all, prep) { return prep + " the United States"; });
    return t;
  }

  /* SHORTHAND FOR SEVERAL PEOPLE AT ONCE: labelled lines, «my mum's parents were A and B», «my grandparents A and B came ...», «my uncles A and B», «son of C, son of D».
     Each is written out one person to a sentence, the way the reader takes them. */
  var PN = "(\\p{Lu}[\\p{L}'\u2019-]+)";
  function listed(text, isGiven, notes) {
    var t = text;
    function note(n) { if (notes.indexOf(n) < 0) notes.push(n); }
    function cased(n) { return n.charAt(0).toUpperCase() + n.slice(1).toLowerCase(); }
    function upper(w) { return w.charAt(0).toUpperCase() + w.slice(1); }
    var K = "(?:(?:great[- ]*)*grand(?:father|mother)|father|mother|dad|mum|mom)";
    /* «my nan Vi was born in Hull, my grandad Len was born 1926»: one person to a sentence */
    t = t.replace(new RegExp(",[ \\t]+(?:and[ \\t]+)?((?:my|his|her|\\p{Lu}[\\p{L}'\u2019-]+['\u2019]s)[ \\t]+" + K + "[ \\t]+\\p{Lu}[\\p{L}'\u2019-]+[ \\t]+(?:was|is|born|came|died|arrived|in[ \\t]+\\d{4})(?![\\p{L}]))", "gu"), function (all, next) { return ". " + upper(next); });
    /* «..., my dad Col in 1947», after a «born»: the same verb */
    if (/\bborn\b/i.test(t)) t = t.replace(new RegExp("((?:^|[.!?\\n][ \\t]*)(?:[Mm]y|[Hh]is|[Hh]er|\\p{Lu}[\\p{L}'\u2019-]+['\u2019]s)[ \\t]+" + K + "[ \\t]+\\p{Lu}[\\p{L}'\u2019-]+)([ \\t]+in[ \\t]+(?:1[5-9]|20)\\d\\d)(?=[ \\t]*(?:[.,;!?]|$))", "gmu"), function (all, who, when) { return who + " was born" + when; });
    t = t.replace(/[ \t]*,[ \t]*(?:and[ \t]+)?(?:me|myself|I)[ \t]+in[ \t]+(?:1[5-9]|20)\d\d(?=[ \t]*(?:[.;!?]|$))/gm, "");
    /* «She was born in 1953 and he was born in 1950» */
    t = t.replace(/[ \t]+and[ \t]+(he|she)(?=[ \t]+(?:was|is)[ \t]+born\b)/g, function (all, w) { return ". " + upper(w); });
    /* «his father, Chen, was born» */
    t = t.replace(/\b([Hh]is|[Hh]er)[ \t]+(father|mother|dad|mum|mom)[ \t]*,[ \t]*(\p{Lu}[\p{L}'\u2019-]+)[ \t]*,[ \t]*(?=(?:was|is|born|came|died|had)\b)/gu, "$1 $2 $3 ");
    /* «on my mother's side, my grandfather was Emil» is your mother's father */
    t = t.replace(/(^|[.!?\n][ \t]*)[Oo]n[ \t]+my[ \t]+(mum|mom|mother|dad|father)['\u2019]?s[ \t]+side[ \t]*,?[ \t]+my[ \t]+grand(father|mother)(?![\p{L}])/gu, function (all, lead, side, g) { note("«on my " + side.toLowerCase() + "'s side, my grand" + g + "» is your " + side.toLowerCase() + "'s " + g + "."); return lead + "My " + side.toLowerCase() + "'s " + g; });
    /* «my parents are Frank and Rose», beside a husband or wife: said one at a time, so they are not taken for the partner's */
    if (/\bmy[ \t]+(?:husband|wife|partner)\b/i.test(t)) t = t.replace(/\b[Mm]y[ \t]+parents[ \t]+(?:are|were)[ \t]+(\p{Lu}[\p{L}'\u2019-]+)[ \t]+(?:and|&)[ \t]+(\p{Lu}[\p{L}'\u2019-]+)/gu, function (all, a, b) { if (fem(a) && !fem(b) || SHE.test(a) && !SHE.test(b)) { var x = a; a = b; b = x; } return "My father is " + a + ". My mother is " + b; });
    /* «Father: ...; mother: ...» on one line */
    if ((t.match(/(?:^|;)[ \t]*(?:(?:paternal|maternal|great)[- \t]+)*(?:grand[- ]?)?(?:father|mother|dad|mum|mom)[ \t]*:/gim) || []).length > 1) t = t.replace(/;[ \t]*(?=(?:(?:paternal|maternal|great)[- \t]+)*(?:grand[- ]?)?(?:father|mother|dad|mum|mom)[ \t]*:)/gi, "\n");
    /* «- Grandad: Pavo Horvat, born 1932 Omis», one to a line */
    var LINE = /^[ \t]*(?:[-*\u2022][ \t]*)?((?:great[- \t]*)*(?:grand[- ]?(?:dad|father|pa|ma|mother)|grandad|dad|father|mum|mom|mother|nan))[ \t]*:[ \t]*(\p{Lu}[\p{L}'\u2019-]+(?:[ \t]+\p{Lu}[\p{L}'\u2019-]+){0,2})[ \t]*,?[ \t]*(.*?)[ \t]*[.;]?[ \t]*$/gimu;
    var lines = t.match(LINE) || [];
    if (lines.length > 1 && /grand|\bnan\b/i.test(t)) {
      t = t.replace(LINE, function (all, kin, name, rest) {
        var k = kin.toLowerCase().replace(/grandad|grand[- ]?(?:dad|pa)\b/, "grandfather").replace(/grand[- ]?ma\b|\bnan\b/, "grandmother").replace(/-/g, " ");
        var born = /born[ \t]+((?:\d{1,2}[ \t]+\p{L}+[ \t]+)?(?:1[5-9]|20)\d\d)/iu.exec(rest), died = /died[ \t]+((?:\d{1,2}[ \t]+\p{L}+[ \t]+)?(?:1[5-9]|20)\d\d)/iu.exec(rest);
        var place = rest.replace(born ? born[0] : "", "").replace(died ? died[0] : "", "").replace(/\bwas\b|\bin\b|\bfrom\b|[(),;]/gi, " ").replace(/\s+/g, " ").trim();
        var out = "My " + k + " " + name + (born ? " was born " + born[1] + (place ? " in " + place : "") : place ? " was from " + place : "");
        if (died) out += (born || place ? " and" : "") + " died " + died[1];
        return out + ".";
      });
      note("Each labelled line is read as a sentence about that person.");
    }
    /* «Father: Erik, born 1958; mother: Ingrid, born 1961»: one label to a line */
    t = t.replace(/^[ \t]*(paternal|maternal)[ \t]+grand(father|mother)[ \t]*:[ \t]*(\p{Lu}[\p{L}'\u2019-]+(?:[ \t]+\p{Lu}[\p{L}'\u2019-]+){0,2})[ \t]*,?[ \t]*(.*?)[ \t]*[.;]?[ \t]*$/gimu, function (all, side, g, name, rest) {
      return "My " + (side.toLowerCase() === "paternal" ? "father" : "mother") + "'s " + g.toLowerCase() + " was " + name + (rest ? ", " + rest : "") + ".";
    });
    /* «..., with his wife Hedviga, and his 3 children, ivan, robert and ada.» Told in the breath of the move, the list is read as the move's company and the story turns into the
       grandfather's own (David, 27 Dec 2026: the writer became the grandfather and the mother his wife). As a sentence of its own it is what it says: his children. */
    t = t.replace(/(?:[ \t]*,[ \t]*(?:and[ \t]+)?|[ \t]+(?:and|with)[ \t]+)(his|her|their)[ \t]+(\d+|two|three|four|five|six|seven|eight|nine|ten)[ \t]+(children|kids|sons|daughters)[ \t]*[,:][ \t]*((?:\p{L}[\p{L}'\u2019-]*(?:[ \t]*,[ \t]*(?:and[ \t]+)?|[ \t]+and[ \t]+|[ \t]*&[ \t]*))+\p{L}[\p{L}'\u2019-]*)/giu, function (all, pos, n, kids, list, off, whole) {
      var names = list.split(/[ \t]*,[ \t]*(?:and[ \t]+)?|[ \t]+and[ \t]+|[ \t]*&[ \t]*/).filter(Boolean);
      if (names.length < 2 || !names.every(function (w) { return !NOTNAME.test(w) && (/^\p{Lu}/u.test(w) || isGiven(w) || SHORT.test(w)); })) return all;
      var before = whole.slice(Math.max(0, off - 240), off), cut = Math.max(before.lastIndexOf("."), before.lastIndexOf("!"), before.lastIndexOf("?"), before.lastIndexOf("\n")), sent = before.slice(cut + 1);
      var who = /\b(?:wife|husband|partner)\b/i.test(sent) ? "They" : /^their$/i.test(pos) ? "They" : /^his$/i.test(pos) ? "He" : "She", cap = names.map(upper), shown = cap.length > 1 ? cap.slice(0, -1).join(", ") + " and " + cap[cap.length - 1] : cap[0];
      /* the writer's own parent is one of the children, said further on («ivan was my father», «my father was Ivan»): the others are that parent's brothers and sisters, and the
         grandfather's wife is the grandmother. Said that way the reader draws a father with his brothers and sister, not a second «father» or a list of nameless «children». */
      var low = names.map(function (w) { return w.toLowerCase(); }), par = null, pm;
      var rp = /(?:^|[^\p{L}])(\p{L}[\p{L}'\u2019-]*)[ \t]+(?:was|is)[ \t]+my[ \t]+(father|mother|dad|mum|mom)(?![\p{L}])|(?:^|[^\p{L}])my[ \t]+(father|mother|dad|mum|mom)[ \t]+(?:was|is|called|named)[ \t]+(\p{L}[\p{L}'\u2019-]*)/giu;
      while ((pm = rp.exec(whole))) { var nm = (pm[1] || pm[4] || "").toLowerCase(), kn = (pm[2] || pm[3]).toLowerCase(); if (low.indexOf(nm) > -1) { par = { name: nm, kin: /^(?:mother|mum|mom)$/.test(kn) ? "mother" : "father" }; break; } }
      if (par && /\bmy[ \t]+grandfather\b/i.test(sent) && !/\bmy[ \t]+grand(?:father|mother)[ \t]+(?:and|&)\b/i.test(sent)) {
        var wife = /\bhis[ \t]+wife[ \t]+(\p{L}[\p{L}'\u2019-]*)/iu.exec(sent), out = "";
        if (wife) out += ". My grandmother was " + upper(wife[1]);
        cap.forEach(function (w, i) { if (low[i] === par.name) return; out += ". My " + par.kin + "'s " + (fem(w) ? "sister" : "brother") + " was " + w; });
        /* «he moved to chicago in 1938 with his wife hedviga, and his 3 children, ...»: the move is told of all of them (28 Dec 2026, David: «why is there still only Ivan»). The wife and the children
           named in the breath of the move came too, so each is said to have moved, and the reader gives each of them the place and the year instead of leaving them nameless in the family. */
        var mv = /\b(?:moved|emigrated|migrated|went|came|travelled|traveled|sailed|relocated)[ \t]+to[ \t]+(\p{L}[\p{L}'\u2019. -]*?)(?:[ \t]+in[ \t]+(\d{4}))?(?=[ \t]*(?:,|\band\b|\bwith\b|$))/iu.exec(sent);
        if (mv && mv[2]) {
          var go = " moved to " + mv[1].trim() + " in " + mv[2];
          if (wife) out += ". My grandmother " + upper(wife[1]) + go;
          out += ". My " + par.kin + go;
        }
        note("«" + pos.toLowerCase() + " " + n + " " + kids.toLowerCase() + ", " + list + "», one of them your " + par.kin + ": the others are your " + par.kin + "'s brothers and sisters" + (wife ? ", and " + upper(wife[1]) + " is your grandmother" : "") + (mv && mv[2] ? ". They all moved with him to " + mv[1].trim() + " in " + mv[2] : "") + ".");
        return out;
      }
      note("«" + pos.toLowerCase() + " " + n + " " + kids.toLowerCase() + ", " + list + "» is read as a sentence of its own: «" + who + " had " + n + " " + kids.toLowerCase() + ": " + shown + "».");
      return ". " + who + " had " + n + " " + kids.toLowerCase() + ": " + shown;
    });
    /* «my grandmother Ana, who died in 1990, was born in Cork» and «my father Josip, who was born in Zadar, died in 1949»: two things told of the one person, the verb of the sentence last. The reader took the year
       of the aside for the year of the birth (28 Dec 2026: a stop «born 1990» for a woman who DIED in 1990). Said as one sentence («was born in Cork and died in 1990») each year is its own. */
    t = t.replace(/,[ \t]*who[ \t]+(died|passed[ \t]+away)((?:[ \t]+in)?[ \t]+\d{4})[ \t]*,[ \t]*(was[ \t]+born[ \t]+[^.,;!?\n]+)/gi, function (all, v, yr, born) {
      note("«who " + v + yr + ", " + born + "» is read as one sentence: «" + born + " and " + v + yr + "».");
      return " " + born + " and " + v + yr;
    });
    t = t.replace(/,[ \t]*who[ \t]+(was[ \t]+born[ \t]+[^.,;!?\n]+?)[ \t]*,[ \t]+((?:died|passed[ \t]+away)[ \t]+[^.,;!?\n]+)/gi, function (all, born, died) {
      note("«who " + born + ", " + died + "» is read as one sentence: «" + born + " and " + died + "».");
      return " " + born + " and " + died;
    });
    /* «my mother Ana's father Josip was born in Zadar»: two steps back. The name Ana is the mother's, not a word «Ana's» glued to the front of a person. */
    t = t.replace(/\b([Mm]y[ \t]+)(father|mother|dad|mum|mom)[ \t]+(\p{Lu}[\p{L}-]+)['\u2019]s[ \t]+(father|mother|dad|mum|mom)[ \t]+(?=\p{Lu})/gu, function (all, my, rel, name, rel2) {
      note("«" + my + rel + " " + name + "'s " + rel2 + "» is read as «" + my + rel + " was " + name + "» and «" + my + rel + "'s " + rel2 + "».");
      return my + rel + " was " + name + ". " + my + rel + "'s " + rel2 + " ";
    });
    /* «my grandfather ivan moved to chicago with his wife hedviga who was born in crikvenica in 1921»: what is said of the wife is hers. Left in the sentence it was read as the grandfather's,
       and the grandfather was born in her town (David, 27 Dec 2026). Said as a sentence about the grandmother (or grandfather) it is read as hers. */
    t = t.replace(/\b([Mm]y[ \t]+grand(?:father|mother)\b[^.!?\n]*?\b(?:his[ \t]+wife|her[ \t]+husband)[ \t]+)(\p{L}[\p{L}'\u2019-]*)[ \t]+who[ \t]+((?:was|is|came|died|lived|grew)\b[^,.;!?\n]*)/gu, function (all, lead, name, said) {
      var gm = /^[Mm]y[ \t]+grand(father|mother)\b/.exec(lead), spouse = gm && gm[1] === "father" ? "grandmother" : "grandfather", nm = upper(name);
      note("«" + name + " who " + said + "» is said of " + nm + ", your " + spouse + ".");
      return lead + nm + ". My " + spouse + " " + nm + " " + said;
    });
    /* «Salvatore was my grandfather», «ivan was my father, and i have a brother called anton»: a name typed small is still a name when it is a given name, and the clause may run on after a comma */
    t = t.replace(/(^|[.!?\n][ \t]*|,[ \t]*(?:and[ \t]+)?)(\p{L}[\p{L}'\u2019-]+(?:[ \t]+\p{Lu}[\p{L}'\u2019-]+)?)[ \t]+(?:was|is)[ \t]+my[ \t]+((?:(?:great[- ]*)*grand)?(?:father|mother)|dad|mum|mom)(?=[ \t]*[.!?\n,;]|[ \t]*$)/gmu, function (all, lead, name, kin) {
      var first = name.split(/[ \t]+/)[0];
      if (NOTNAME.test(first) || /^(?:he|she|it|that|this|who|which|there|what|one|everyone|someone|nobody)$/i.test(first) || !(/^\p{Lu}/u.test(first) || isGiven(first) || SHORT.test(first))) return all;
      var shown = name.split(/[ \t]+/).map(upper).join(" ");
      note("«" + name + " was my " + kin + "» is the same as «my " + kin + " was " + shown + "».");
      return (/^[ \t]*,/.test(lead) ? ". " : lead) + "My " + kin + " was " + shown;
    });
    /* «my father Luis is the grandson of Esteban Ortiz, who was born ...» */
    t = t.replace(/\b([Mm]y[ \t]+(?:father|dad|mother|mum|mom))[ \t]+(\p{Lu}[\p{L}'\u2019-]+)[ \t]+(?:is|was)[ \t]+(?:the[ \t]+|a[ \t]+)?grand(?:son|daughter)[ \t]+of[ \t]+(\p{Lu}[\p{L}'\u2019-]+(?:[ \t]+\p{Lu}[\p{L}'\u2019-]+)?)(?:[ \t]*,[ \t]*who\b([^.!?\n]*))?/gu, function (all, lead, name, anc, rest) {
      note("A grandson of " + anc + " through your " + lead.replace(/^my[ \t]+/i, "") + ": your great-grandparent.");
      return lead + " is " + name + (rest ? ". My great grandfather " + anc + rest : ". My great grandfather was " + anc);
    });
    /* «William's daughter, my grandmother Ethel, was born ...»: said of the grandmother */
    t = t.replace(/(^|[.!?\n][ \t]*)\p{Lu}[\p{L}'\u2019-]+['\u2019]s[ \t]+(?:son|daughter)[ \t]*,[ \t]*my[ \t]+((?:(?:great[- ]*)*grand)?(?:father|mother|dad|mum|mom))[ \t]+(\p{Lu}[\p{L}'\u2019-]+)[ \t]*,/gu, function (all, lead, kin, name) { return lead + "My " + kin + " " + name; });
    /* «After Alice died in 1960 he married Doris» */
    t = t.replace(/(^|[.!?\n][ \t]*)after[ \t]+(\p{Lu}[\p{L}'\u2019-]+)[ \t]+(died(?:[ \t]+in[ \t]+\d{4})?)[ \t]*,?[ \t]*(he|she)[ \t]+(?=married|remarried)/giu, function (all, lead, name, died, pro) { return lead + name + " " + died + ". " + cased(pro) + " later "; });
    /* «My cousins are Gianni, born 1992, and Silvia, born 1995» */
    t = t.replace(/\b[Mm]y[ \t]+(cousin|uncle|aunt)s[ \t]+(?:are|were)[ \t]+(\p{Lu}[\p{L}'\u2019-]+)([ \t]*,[ \t]*born[ \t]+(?:in[ \t]+)?\d{4}[ \t]*,?)?[ \t]*(?:,|and|&)[ \t]*(?:and[ \t]+)?(\p{Lu}[\p{L}'\u2019-]+)([ \t]*,[ \t]*born[ \t]+(?:in[ \t]+)?\d{4})?/gu, function (all, kin, a, ay, b, by) {
      function one(n, y) { return "My " + kin + " " + n + (y ? " was " + y.replace(/^[ \t,]+|[ \t,]+$/g, "") : ""); }
      note("«my " + kin + "s are " + a + " and " + b + "» is written out one at a time."); return "My family has " + kin + "s. " + one(a, ay) + ". " + one(b, by);
    });
    /* «my mum's parents were Anton and Julia from Vienna» */
    t = t.replace(new RegExp("\\b[Mm]y[ \\t]+(mum|mom|mother|dad|father)(?:'|\u2019)?s[ \\t]+parents[ \\t]+(?:were|are)[ \\t]+" + PN + "[ \\t]+and[ \\t]+" + PN + "([ \\t]+(?:from|of)[ \\t]+[^.;!?\\n]+)?", "gu"), function (all, side, a, b, from) {
      if (fem(a) && !fem(b)) { var x = a; a = b; b = x; }
      note("«" + all.trim() + "» is your " + side.toLowerCase() + "'s father " + a + " and mother " + b + ".");
      return "My " + side.toLowerCase() + "'s father was " + a + (from || "") + ". My " + side.toLowerCase() + "'s mother was " + b + (from || "");
    });
    /* «my grandparents on dad's side are Pavo and Barbara; on mum's side Petar and Julia» */
    t = t.replace(new RegExp("\\b[Mm]y[ \\t]+grandparents[ \\t]+on[ \\t]+(?:my[ \\t]+)?(mum|mom|dad)(?:'|\u2019)?s[ \\t]+side[ \\t]+(?:are|were)[ \\t]+" + PN + "[ \\t]+and[ \\t]+" + PN + "(?:[ \\t]*[;,][ \\t]*(?:and[ \\t]+)?on[ \\t]+(?:my[ \\t]+)?(mum|mom|dad)(?:'|\u2019)?s(?:[ \\t]+side)?(?:[ \\t]+(?:are|were|it(?:'|\u2019)s))?[ \\t]+" + PN + "[ \\t]+and[ \\t]+" + PN + ")?", "gu"), function (all, s1, a, b, s2, c, d) {
      function pair(side, x, y) { if (fem(x) && !fem(y)) { var z = x; x = y; y = z; } return "My " + side + "'s father was " + x + ". My " + side + "'s mother was " + y; }
      note("«" + all.trim() + "» is written out one grandparent at a time.");
      return pair(s1.toLowerCase(), a, b) + (s2 ? ". " + pair(s2.toLowerCase(), c, d) : "");
    });
    /* «my grandparents Pavo and Barbara came from Split», «my great grandparents were Anton and Mara from Sinj» */
    t = t.replace(new RegExp("\\b[Mm]y[ \\t]+((?:great[- \\t]*)*)grandparents[ \\t]*,?[ \\t]*(?:(?:were|are)[ \\t]+)?" + PN + "[ \\t]+and[ \\t]+" + PN + "[ \\t]*,?[ \\t]*((?:came|moved|were|lived|left|emigrated|arrived|from|married|went|sailed)\\b[^.;!?\\n]*)?", "gu"), function (all, greats, a, b, rest) {
      if (fem(a) && !fem(b)) { var x = a; a = b; b = x; }
      var g = greats.replace(/[- \t]+/g, " "), r = rest ? " " + (/^from\b/i.test(rest) ? "was " : /^were\b/i.test(rest) ? "" : "") + rest.replace(/^were\b/i, "was") : "";
      note("«" + all.trim().slice(0, 60) + "» is your grandfather " + a + " and your grandmother " + b + ".");
      return "My " + g + "grandfather " + (r ? a + r : "was " + a) + ". My " + g + "grandmother " + (r ? b + r : "was " + b);
    });
    /* «my uncles Petar born 1962 and Ante born 1965» */
    t = t.replace(new RegExp(",?[ \\t]*\\bmy[ \\t]+(uncle|aunt|cousin)s[ \\t]+" + PN + "([ \\t]+born[ \\t]+(?:in[ \\t]+)?\\d{4})?[ \\t]+and[ \\t]+" + PN + "([ \\t]+born[ \\t]+(?:in[ \\t]+)?\\d{4})?", "giu"), function (all, kin, a, ay, b, by) {
      note("«" + all.replace(/^[ ,]+/, "") + "» is written out one at a time.");
      return ". My " + kin.toLowerCase() + " " + a + (ay ? " was" + ay : "") + ". My " + kin.toLowerCase() + " " + b + (by ? " was" + by : "");
    });
    /* «my father is Marko, son of Pavo, son of Anton» */
    t = t.replace(new RegExp("\\b([Mm]y[ \\t]+(?:father|dad|mother|mum|mom))[ \\t]+(?:is|was)[ \\t]+" + PN + "((?:[ \\t]*,?[ \\t]*(?:who[ \\t]+(?:is|was)[ \\t]+)?(?:the[ \\t]+)?(?:son|daughter)[ \\t]+of[ \\t]+\\p{Lu}[\\p{L}'\u2019-]+)+)", "gu"), function (all, lead, name, chain) {
      var out = lead + " is " + name, who = lead;
      (chain.match(/of[ \t]+\p{Lu}[\p{L}'\u2019-]+/gu) || []).forEach(function (c) { var n = c.replace(/^of\s+/, ""), word = (fem(n) && /a$/i.test(n)) || SHE.test(n) ? "mother" : "father"; who += "'s " + word; out += ". " + cased(who) + " is " + n; });
      note("«son of» is read as a line of parents, one generation at a time.");
      return out;
    });
    /* «his son, my grandfather Pavo, was born ...»: said of the grandfather */
    t = t.replace(/(^|[.!?\n][ \t]*)(?:His|Her|Their)[ \t]+(?:son|daughter)[ \t]*,[ \t]*my[ \t]+((?:(?:great[- ]*)*grand)?(?:father|mother|dad|mum|mom))[ \t]+(\p{Lu}[\p{L}'\u2019-]+)[ \t]*,/gu, function (all, lead, kin, name) { note("«" + all.replace(/^[.!?\n \t]+/, "") + "» is said of your " + kin + " " + name + "."); return lead + "My " + kin + " " + name; });
    /* «my niece Zoe was born in 2014 and my nephew Max in 2018»: two people, two sentences */
    t = t.replace(/(\b[Mm]y[ \t]+(?:uncle|aunt|aunty|cousin|niece|nephew)\b[^.!?\n]*?)[ \t]*,?[ \t]+and[ \t]+my[ \t]+(uncle|aunt|aunty|cousin|niece|nephew)[ \t]+(\p{Lu}[\p{L}'\u2019-]+)([ \t]+in[ \t]+(?:1[5-9]|20)\d\d)?/gu, function (all, first, kin, name, when) {
      note("«my " + kin + " " + name + "» is read as a sentence of its own.");
      return first + ". My " + kin + " " + name + (when && /\bborn\b/i.test(first) ? " was born" + when : when || "");
    });
    /* «Pavo married twice, first Kata in 1921 who died in 1926, then Mara in 1928»: two weddings, and the death is hers */
    t = t.replace(/((?:\b[Mm]y[ \t]+(?:(?:great[- ]*)*grand(?:father|mother)|father|mother|dad|mum|mom)[ \t]+)?\p{Lu}[\p{L}'\u2019-]+)[ \t]+(?:was[ \t]+)?married[ \t]+twice[ \t]*[,:;]?[ \t]*(?:first(?:ly)?[ \t]+)(?:to[ \t]+)?(\p{Lu}[\p{L}'\u2019-]+)([ \t]+in[ \t]+\d{4})?(?:[ \t]*,?[ \t]*who[ \t]+died([ \t]+in[ \t]+\d{4}))?[ \t]*,?[ \t]*(?:and[ \t]+)?(?:then|second(?:ly)?|later)[ \t]+(?:to[ \t]+)?(\p{Lu}[\p{L}'\u2019-]+)([ \t]+in[ \t]+\d{4})?/gu, function (all, who, a, ay, died, b, by) {
      var bare = who.replace(/^.*[ \t]/, "");
      note("«married twice» is read as two weddings" + (died ? ", and the death as " + a + "'s" : "") + ".");
      return who + " married " + a + (ay || "") + ". " + bare + " later married " + b + (by || "") + (died ? ". " + a + " died" + died : "");
    });
    return t;
  }

  /* A CHAIN OF PARENTS, EVERY LINK SAID THE SAME WAY. «Paolo's parents were Luigi and Rina», «Karl's dad was Johann», «rays dad was alf», «Mum's parents were ...», and a
     «his» or «her» far up the line: each is the teller's «father's mother's father», worked out from who has been named. Where it cannot tell whose, nothing is changed. */
  function chains(text, isGiven, notes) {
    var firstParent = /\bmy[ \t]+(mum|mom|mother|dad|father)\b/i.exec(text), bothSides = !!firstParent && /^m/i.test(firstParent[1]) && /\bmy[ \t]+(?:dad|father)\b/i.test(text);
    var teller = /(?:^|[.!?\n][ \t]*)I[ \t]+(?:was[ \t]+born|am)\b/.test(text), hisGrand = /\b(?:his|her)[ \t]+(?:great[- ]*)?grand/i.test(text);
    var twoParents = /\bmy[ \t]+(?:mum|mom|mother)\b(?!['\u2019]s)/i.test(text) && /\bmy[ \t]+(?:dad|father)\b(?!['\u2019]s)/i.test(text);
    var parts = String(text).split(/((?:[.!?;]+[ \t]+)|\n+)/), reg = Object.create(null), he = null, she = null, changedAny = false;
    var STEP = { father: "F", dad: "F", mother: "M", mum: "M", mom: "M", mam: "M" };
    function words(p) { return p.split("").map(function (c) { return c === "F" ? "father" : "mother"; }).join("'s "); }
    var partner = "";
    function lead(p) { if (p.charAt(0) !== "S") return "My " + words(p); var rest = p.slice(1); return partner + "'s " + (rest.length === 1 ? words(rest) : (rest.length > 2 ? new Array(rest.length - 1).join("great ") : "") + "grand" + words(rest.slice(-1))); }
    function put(name, path) { reg[name.toLowerCase()] = path; if (/F$/.test(path)) he = path; else if (/M$/.test(path)) she = path; }
    function surOf(sur) { var w = String(sur || "").trim().split(/\s+/).filter(Boolean), n = 0; while (n < w.length && /^\p{Lu}/u.test(w[n]) && !NOTNAME.test(w[n])) n++; return { sur: n ? " " + w.slice(0, n).join(" ") : "", back: n < w.length ? " " + w.slice(n).join(" ") : "" }; }
    function nameLike(w) { return !!w && !NOTNAME.test(w) && !NOTVERB.test(w) && (/^\p{Lu}/u.test(w) || isGiven(w)); }
    var NM = "([\\p{L}][\\p{L}'\\u2019-]+)", SUR = "((?:[ \\t]+(?!(?:Born|And|Who|From)\\b)\\p{Lu}[\\p{L}'\\u2019-]+){0,2})";
    var POSS = "(?:(my[ \\t]+(?:(?:father|dad|mother|mum|mom)['\\u2019]?s[ \\t]+)*)|(his[ \\t]+|her[ \\t]+)|((?:father|dad|mother|mum|mom)['\\u2019]s[ \\t]+)|(?!my\\b|his\\b|her\\b)(\\p{L}[\\p{L}-]*?)(?:['\\u2019]s|s)[ \\t]+)";
    var ONE = new RegExp("^([ \\t]*(?:(?:and|but|so|also|then)[ \\t]+)?)" + POSS + "(father|dad|mother|mum|mom)(?:['\\u2019]?s[ \\t]+name)?(?![\\p{L}'\\u2019])[ \\t]*,?[ \\t]*(?:(?:was|is)[ \\t]+(?:(?:called|named)[ \\t]+)?|(?:called|named)[ \\t]+)?" + NM + SUR + "([^]*)$", "iu");
    var EACH = "((?:[ \\t]*,?[ \\t]*born[ \\t]+(?:in[ \\t]+)?\\d{4}[ \\t]*,?)?)";
    var TWO = new RegExp("^([ \\t]*(?:(?:and|but|so|also|then)[ \\t]+)?)" + POSS + "parents[ \\t]+(?:were|are)[ \\t]+" + NM + SUR + EACH + "[ \\t]*(?:and|&)[ \\t]+" + NM + SUR + "([^]*)$", "iu");
    function baseOf(mine, pro, bare, name) {
      if (mine != null) return (mine.match(/father|dad|mother|mum|mom/gi) || []).map(function (w) { return STEP[w.toLowerCase()]; }).join("");
      if (pro) return /^his/i.test(pro) ? he : she;
      if (bare) return STEP[/^\w+/.exec(bare)[0].toLowerCase()];
      return reg[String(name).toLowerCase()] || null;
    }
    for (var i = 0; i < parts.length; i += 2) {
      var s = parts[i]; if (!s || !s.trim()) continue;
      var sp = /\b[Mm]y[ \t]+(husband|wife|partner)[ \t]+(\p{Lu}[\p{L}'\u2019-]+)/u.exec(s); if (sp) { reg[sp[2].toLowerCase()] = "S"; partner = sp[2]; if (/husband/i.test(sp[1])) he = "S"; else she = "S"; continue; }
      var sonOf = /^([ \t]*)(\p{Lu}[\p{L}'\u2019-]+)[ \t]+(?:was|is)[ \t]+(?:the[ \t]+)?(?:son|daughter|child)[ \t]+of[ \t]+([^]*)$/u.exec(s);
      if (sonOf && reg[sonOf[2].toLowerCase()]) s = sonOf[1] + sonOf[2] + "'s parents were " + sonOf[3];
      var gp = new RegExp("^[ \\t]*(?:(his|her)|(\\p{L}[\\p{L}-]*?)['\\u2019]s)[ \\t]+grandparents[ \\t]+(?:were|are)[ \\t]+(\\p{Lu}[\\p{L}'\\u2019-]+)[ \\t]+(?:and|&)[ \\t]+(\\p{Lu}[\\p{L}'\\u2019-]+)((?:[ \\t]+\\p{Lu}[\\p{L}'\\u2019-]+)?)([^]*)$", "u").exec(s.replace(/^[ \t]*(His|Her)\b/, function (w) { return w.toLowerCase(); }));
      if (gp) {
        var gbase = gp[1] ? (gp[1] === "his" ? he : she) : reg[gp[2].toLowerCase()];
        if (gbase && gbase.charAt(0) !== "S") {
          var ga = gp[3], gb2 = gp[4], great = new Array(gbase.length + 1).join("great ");
          if (fem(ga) && !fem(gb2)) { var gx = ga; ga = gb2; gb2 = gx; }
          var gtail = gp[6].replace(/[.!?;\s]+$/, "");
          parts[i] = "My " + great + "grandfather was " + ga + gp[5] + gtail + ". My " + great + "grandmother was " + gb2 + gp[5] + gtail + (/[.!?;]\s*$/.test(s) ? "." : "");
          changedAny = true; notes.push("«" + s.trim().slice(0, 50) + "» is " + ga + " and " + gb2 + ", two generations above."); continue;
        }
      }
      var two = TWO.exec(s);
      if (two) {
        var s1 = surOf(two[7]), s2 = surOf(two[10]); two[7] = s1.sur; two[8] = s1.back + two[8]; two[10] = s2.sur; two[11] = s2.back + two[11];
        var b2 = baseOf(two[2], two[3], two[4], two[5]), a = two[6], b = two[9], ay = two[8].replace(/[ \t,]+$/, ""), asur = two[7], bsur = two[10];
        if (b2 && nameLike(a) && nameLike(b)) {
          var by = "";
          if (ay) { var bm = /^[ \t]*,?[ \t]*born[ \t]+(?:in[ \t]+)?\d{4}/.exec(two[11]); if (bm) { by = bm[0].replace(/^[ \t,]*/, ", "); two[11] = two[11].slice(bm[0].length); } if (ay && !/^[ \t]*,/.test(ay)) ay = ", " + ay.trim(); }
          if (fem(a) && !fem(b) || SHE.test(a) && !SHE.test(b)) { var x = a, xs = asur, xy = ay; a = b; asur = bsur; ay = by; b = x; bsur = xs; by = xy; }
          put(a, b2 + "F"); put(b, b2 + "M"); he = b2 + "F"; she = b2 + "M";
          var tail = two[11].replace(/[.!?;\s]+$/, "");
          if (b2.charAt(0) === "S") { parts[i] = partner + "'s father " + cap(a) + asur + ". " + partner + "'s mother " + cap(b) + bsur + (/[.!?;]\s*$/.test(s) ? "." : ""); changedAny = true; }
          else { parts[i] = two[1] + lead(b2 + "F") + " was " + cap(a) + asur + ay + tail + ". " + lead(b2 + "M") + " was " + cap(b) + bsur + by + tail + (/[.!?;]\s*$/.test(s) ? "." : ""); changedAny = true; notes.push("«" + s.trim().slice(0, 50) + "» is your " + words(b2 + "F") + " " + cap(a) + " and your " + words(b2 + "M") + " " + cap(b) + "."); }
        } else if (b2 === "" && nameLike(a) && nameLike(b)) { put(a, "F"); put(b, "M"); }
        continue;
      }
      var one = ONE.exec(s);
      if (one && (nameLike(one[7]) || (!NOTNAME.test(one[7]) && !NOTVERB.test(one[7]) && /^[ \t]*,?[ \t]*(?:born|from)\b/i.test(one[9]) && (one[4] || one[5])))) {
        var step = STEP[one[6].toLowerCase()], base = baseOf(one[2], one[3], one[4], one[5]);
        if (base != null) {
          var cut = surOf(one[8]), path = base + step, name = cap(one[7]), sur = cut.sur, rest = cut.back + one[9];
          put(name, path);
          var need = one[5] ? true : one[4] ? false : one[3] ? path.length >= 3 || (bothSides && path.charAt(0) === "F") || teller || (twoParents && !hisGrand) : false;
          if (need || (base.charAt(0) === "S")) {
            var end = /[.!?;]+\s*$/.exec(rest), body = rest.replace(/[.!?;\s]+$/, ""), joined = !body || /^[ \t]*(?:,|\(|born\b|died\b|from\b|who\b|in[ \t]+\d)/i.test(body);
            parts[i] = one[1] + lead(path) + (base.charAt(0) === "S" ? " " + name + sur + (body ? " was " + body.replace(/^[ \t,]*/, "").replace(/^was[ \t]+/i, "") : "") : " was " + name + sur + (joined ? body : ". " + name + " " + body.trim())) + (end ? end[0] : i + 1 < parts.length ? "" : ".");
            changedAny = true; notes.push("«" + s.trim().slice(0, 50) + "» is your " + (path.charAt(0) === "S" ? "partner's family" : words(path)) + ".");
          }
        } else { if (/^f|^d/i.test(one[6])) he = null; else she = null; }
        continue;
      }
      /* whom «he» and «she» may now mean */
      if (/\bmy[ \t]+(?:great[- ])?(?:uncle|aunt|aunty|brother|sister|cousin|son|daughter|niece|nephew)\b/i.test(s)) { he = she = null; continue; }
      var starts = /^[ \t]*(?:(?:and|but|so|also|then)[ \t]+)?(\p{Lu}[\p{L}'\u2019-]+)\b/u.exec(s);
      if (starts) { var r = reg[starts[1].toLowerCase()]; if (r) { if (/F$/.test(r)) he = r; else if (/M$/.test(r)) she = r; } else if (isGiven(starts[1])) he = she = null; }
    }
    return changedAny ? parts.join("") : text;
  }


  /* A STORY TYPED IN CAPITALS («MY GRANDFATHER OSRIC WAS BORN IN LEEDS IN 1899»): a capital says nothing there, and every cue (my, was born, in) is read in lower case, so it is read the way
     the same words are read typed small: lower case, a capital at each sentence's start and for «I». The reader gives a name and a place their capital again, as it does for a story written small. */
  function foldCaps(text, notes) {
    var s = String(text || ""), all = s.match(/\p{L}/gu) || [], low = s.match(/\p{Ll}/gu) || [];
    if (all.length < 12 || low.length > all.length * 0.03) return s;
    var out = s.toLowerCase().replace(/(^|[.!?]["')\u201d]*\s+|\n\s*)(\p{Ll})/gu, function (m, a, c) { return a + c.toUpperCase(); }).replace(/\bi\b(?!['\u2019]\s*[a-z])/g, "I").replace(/\bi(?=['\u2019](?:m|d|ll|ve)\b)/g, "I");
    if (notes) notes.push("Typed in capitals: read as the same words in lower case.");
    return out;
  }

  /* TWO PEOPLE IN ONE SENTENCE, each said as a sentence of their own.
       «I was born in Zadar in 1960 and my father Osric came from Split»     ->  «I was born in Zadar in 1960. My father Osric came from Split»
       «my pop Barnaby was born in Bristol and my nan Clementine in Leeds»    ->  «... and my nan Clementine was born in Leeds» (the verb said once is said of both)
     A new person is told of when «and», «but», «while», a comma or a semicolon is followed by «my» + a relation (+ a name) + a verb, and the words before already hold a verb of their own
     (otherwise «my father and my mother moved to Perth» is one clause with two people in it, and nothing is changed). */
  var SAYRE = new RegExp("^(?:" + SAYS + ")$", "i");
  function clauses(text, isGiven, notes) {
    var nameWord = "(?!(?:" + SAYS + ")\\b)\\p{L}[\\p{L}'\u2019-]+";
    function name(w) { return !!w && !NOTNAME.test(w) && !NOTVERB.test(w) && (/^\p{Lu}/u.test(w) || isGiven(w) || SHORT.test(w)); }
    function before(whole, at) { return whole.slice(0, at).split(/[.!?\n]/).pop(); }
    var t = text;
    /* «my uncle Barnaby's wife Hannelore came from Dresden»: Barnaby has a wife, and she is the one who came from Dresden */
    t = t.replace(new RegExp("(^|[.!?\\n][ \\t]*)((?:(?:and|so|then|but)[ \\t]+)?(?:[Mm]y|[Oo]ur)[ \\t]+" + SIBKINS + "(?:[ \\t]+\\p{Lu}[\\p{L}'\u2019-]+)?)['\u2019]s[ \\t]+(wife|husband|son|daughter|brother|sister|father|mother)[ \\t]+(\\p{Lu}[\\p{L}'\u2019-]+)(?=[ \\t]+(?:" + SAYS + ")\\b)", "gmu"), function (all, start, who, rel, nm) {
      if (!name(nm) || NOTNAME.test(nm)) return all;
      if (notes) notes.push("«" + who.replace(/^(?:and|so|then|but)[ \t]+/i, "") + "'s " + rel + " " + nm + "» is told in two steps: «" + who.replace(/^(?:and|so|then|but)[ \t]+/i, "") + " had a " + rel + " " + nm + "», and what is said of " + nm + ".");
      return start + who + " had a " + rel + " " + nm + ". " + nm;
    });
    /* «my grandfather had a brother Aldous who was adopted in Leeds»: the brother is named, and what he did is told of him */
    t = t.replace(new RegExp("\\b(had|has)[ \\t]+(an?|one)[ \\t]+(" + SIBKINS + ")[ \\t]*,?[ \\t]+(\\p{Lu}[\\p{L}'\u2019-]+)[ \\t]*,?[ \\t]+who[ \\t]+(?=(?:" + SAYS + "|adopted|emigrated)\\b)", "gu"), function (all, had, a, rel, nm) {
      if (!name(nm)) return all;
      if (notes) notes.push("«" + rel + " " + nm + " who…» is told in two steps: the " + rel + " is named, then what he or she did.");
      return had + " " + a + " " + rel + " " + nm + ". " + nm + " ";
    });
    t = t.replace(new RegExp("(,[ \\t]*(?:and|but|while|whereas)[ \\t]+|[ \\t]+(?:and|but|while|whereas)[ \\t]+|,[ \\t]+|;[ \\t]*)((?:(?:my|our)[ \\t]+" + KINS + "|(?:his|her|their)[ \\t]+" + SIBKINS + ")(?:[ \\t]+" + nameWord + ")?)(?=[ \\t]+(?:" + SAYS + ")\\b)", "giu"), function (all, sep, who) {
      var a = arguments, at = a[a.length - 2], whole = a[a.length - 1], bf = before(whole, at), w = who.split(/[ \t]+/), last = w[w.length - 1];
      if (!new RegExp("\\b(?:" + SAYS + ")\\b", "i").test(bf)) return all;
      if (/,[ \t]*(?:who|which|whose|where|when)\b[^,;]*$/i.test(bf)) return all;                       /* «my father, who was born in Senj, and my mother ...»: still one telling */
      if (new RegExp("^(?:" + KINS + ")$", "i").test(last.toLowerCase()) === false && !name(last) && w.length > 2) return all;
      if (notes) notes.push("«" + (sep.trim().replace(/^,\s*/, "") + " " + who).trim() + "…» is a sentence of its own: " + who.replace(/^(?:my|our)/i, "your") + ".");
      return ". " + who.charAt(0).toUpperCase() + who.slice(1);
    });
    /* «... was born in Bristol and my nan Clementine in Leeds»: the second person has no verb of her own, so the first's is said again */
    t = t.replace(new RegExp("(,[ \\t]*(?:and[ \\t]+)?|[ \\t]+and[ \\t]+)((?:(?:my|our)[ \\t]+" + KINS + "|(?:his|her|their)[ \\t]+" + SIBKINS + ")[ \\t]+(\\p{L}[\\p{L}'\u2019-]+))[ \\t]+(in|at|near|from|to)[ \\t]+(?=\\p{L})", "giu"), function (all, sep, who, nm, prep) {
      var a = arguments, at = a[a.length - 2], whole = a[a.length - 1], bf = before(whole, at), v;
      if (!name(nm)) return all;
      if (/^to$/i.test(prep)) {   /* «my grandfather's brother Osric emigrated to Pittsburgh in 1910 and his sister Clementine to Cleveland in 1912» */
        var mv = null, mre = /\b(went|moved|emigrated|migrated|sailed|travelled|traveled|fled|returned|came|relocated|settled|headed)\b/gi, mm; while ((mm = mre.exec(bf))) mv = mm[1];
        if (!mv) return all;
        if (notes) notes.push("«" + who + " to…» has no verb of its own: «" + mv + "» is said of " + who.replace(/^(?:my|our)/i, "your") + " too.");
        return ". " + who.charAt(0).toUpperCase() + who.slice(1) + " " + mv + " to ";
      }
      var m, vre = /\b(?:(?:was|were|is)[ \t]+born|born|(?:was|were|is)[ \t]+from|(?:came|comes)[ \t]+from|lived|lives|living|died|grew[ \t]+up|was[ \t]+raised)\b/gi, last = null;
      while ((m = vre.exec(bf))) last = m[0].toLowerCase().replace(/\s+/g, " ");
      if (!last) return all;
      var p = prep.toLowerCase();
      if (/born/.test(last)) v = p === "from" ? "was from" : "was born in";
      else if (/from/.test(last)) v = p === "from" ? "was from" : "lived in";
      else if (/^(?:lived|lives|living|grew up)$/.test(last)) v = (last === "grew up" ? "grew up" : "lived") + (p === "from" ? " in" : " " + p);
      else if (last === "died") v = p === "from" ? "was from" : "died " + p;
      else v = p === "from" ? "was from" : "was born in";
      if (notes) notes.push("«" + who + " " + prep + "…» has no verb of its own: «" + v.replace(/ in$/, "") + "» is said of " + who.replace(/^(?:my|our)/i, "your") + " too.");
      return ". " + who.charAt(0).toUpperCase() + who.slice(1) + " " + v + " ";
    });
    /* «Hugo remained in Cork until his mother died in 1949, then sailed to Brisbane»: the mother's death is hers, and Hugo's own words go on after it */
    t = t.replace(new RegExp("([.!?\\n]|^)([ \\t]*(?:(?:[Mm]y|[Oo]ur)[ \\t]+" + KINS + "[ \\t]+)?(\\p{Lu}[\\p{L}'\u2019-]+)?[^.!?\\n,]*?\\buntil[ \\t]+)(his|her)[ \\t]+(" + SIBKINS + "|father|mother|dad|mum|mom|parents?)[ \\t]+(died|passed[ \\t]+away|was[ \\t]+born)[ \\t]+(?:in[ \\t]+)?((?:1[4-9]|20)\\d\\d)[ \\t]*,?[ \\t]*(?:and[ \\t]+)?(?:then|later|after[ \\t]+that)[ \\t]+(?=(?:sailed|moved|went|left|emigrated|migrated|came|travelled|traveled|returned|settled)\\b)([^.!?\\n]*)", "gmu"), function (all, start, head, nm, pos, rel, verb, year, rest) {
      var who = nm && name(nm) ? nm : /^her$/i.test(pos) ? "She" : "He";
      if (notes) notes.push("«until " + pos + " " + rel + " " + verb + " in " + year + "» is the " + rel + "'s, not " + (nm && name(nm) ? nm + "'s" : "the person's") + ": it only says when the stay ended (" + year + "), and the " + rel + "'s " + (/born/.test(verb) ? "birth" : "death") + " is not put on anybody's page.");
      return start + head + year + ". " + who + " then " + rest;
    });
    /* «Fenwick went to Boston in 1903 and Dermot to Sydney in 1909»: the second has no verb of his own */
    t = t.replace(new RegExp("([.!?\\n]|^)([ \\t]*(?:(?:and|then|later|but)[ \\t]+)?(\\p{Lu}[\\p{L}'\u2019-]+)[ \\t]+(?:(?:also|then|later)[ \\t]+)?(?:went|moved|emigrated|migrated|sailed|travelled|traveled|fled|returned|came|relocated|settled|headed)\\b[^.!?\\n]*?)(?:,[ \\t]*and|[ \\t]+and)[ \\t]+(\\p{Lu}[\\p{L}'\u2019-]+)[ \\t]+(to|in|at)[ \\t]+(?=\\p{Lu})", "gmu"), function (all, start, first, n1, n2, prep) {
      if (!name(n1) || !name(n2) || /^(?:He|She|They|We|I|It|Who|There|Then|Later|Also)$/.test(n1 + "") || n1 === n2) return all;
      var verb = /\b(went|moved|emigrated|migrated|sailed|travelled|traveled|fled|returned|came|relocated|settled|headed)\b/i.exec(first)[1];
      if (/^(?:in|at)$/i.test(prep)) verb = /^(?:went|returned|came|headed|fled)$/i.test(verb) ? "went to" : verb + " " + prep;   /* «and Dermot in Sydney»: moved in Sydney is not a sentence; he went there */
      else verb = verb + " " + prep;
      if (notes) notes.push("«and " + n2 + " " + prep + "…» has no verb of its own: «" + verb.replace(/ (?:to|in|at)$/, "") + "» is said of " + n2 + " too.");
      return start + first + ". " + n2 + " " + verb + " ";
    });
    return t;
  }

  /* A COUPLE NAMED AFTER THE WORD FOR THEM, AND WHAT IS SAID OF THEM: «Both my parents, Hedda and Ansel, were in Rijeka till 1964 when they emigrated to Toronto», «my parents Isolde and Osric
     took us from Split to Chicago». Each is a sentence of their own, the man first («they» is he, or she, in each). The same for grandparents. */
  function couples(text, isGiven, notes) {
    var N = "([\\p{L}][\\p{L}'\u2019-]+)", re = new RegExp("(^|[.!?\\n][ \\t]*)((?:(?:and|so|then|later)[ \\t]+)?)(?:both[ \\t]+)?(?:my|our)[ \\t]+((?:great[- ]*)*(?:parents|grandparents))[ \\t]*,?[ \\t]*(?:(?:were|are)[ \\t]+)?" + N + "[ \\t]+(?:and|&)[ \\t]+" + N + "[ \\t]*,?[ \\t]*((?:" + SAYS + "|in|from|until|till|both)\\b[^.!?\\n]*)", "gimu");
    function one(w) { return !!w && w.length > 1 && !NOTNAME.test(w) && !NOTVERB.test(w) && !SAYRE.test(w) && (/^\p{Lu}/u.test(w) || isGiven(w) || SHORT.test(w)); }
    return text.replace(re, function (all, start, lead, kin, a, b, rest) {
      if (!one(a) || !one(b)) return all;
      var told = "my " + kin + " " + a + " and " + b;
      if (fem(a) && !fem(b) || SHE.test(a) && !SHE.test(b)) { var x = a; a = b; b = x; }
      var great = kin.replace(/(?:grand)?parents$/i, "").replace(/[- \t]+/g, " ").toLowerCase().replace(/^\s+|\s+$/g, ""), grand = /grand/i.test(kin);
      var f = (great ? great + " " : "") + (grand ? "grandfather" : "father"), m = (great ? great + " " : "") + (grand ? "grandmother" : "mother");
      var said = rest.replace(/^both[ \t]+/i, "").replace(/\s+$/, "").replace(/^(?:were|are)\b/i, function (v) { return /^w/i.test(v) ? "was" : "is"; }).replace(/^(?:in|from|until|till)\b/i, function (v) { return "was " + v; });
      var sayFor = function (he) { return said.replace(/\bthey\b/gi, he ? "he" : "she").replace(/\btheir\b/gi, he ? "his" : "her").replace(/\bthem\b/gi, he ? "him" : "her").replace(/\b(?:were|are)\b/gi, function (v) { return /^w/i.test(v) ? "was" : "is"; }); };
      notes.push("«" + told + "» is your " + f + " " + cap(a) + " and your " + m + " " + cap(b) + ".");
      return start + lead + "My " + f + " " + cap(a) + " " + sayFor(true) + ". My " + m + " " + cap(b) + " " + sayFor(false);
    });
  }

  function sentences(text) {
    var out = [], re = /[^.!?\n]+(?:[.!?]+|\n|$)\s*/g, m;
    while ((m = re.exec(String(text || "")))) out.push(m[0]);
    return out;
  }
  function nameOk(w, isGiven) { return !!w && w.length > 1 && !NOTNAME.test(w) && (isGiven(w) || /^\p{Lu}/u.test(w)); }

  var WEDSLIP = /\b(he|she|they|we)((?:\s+(?:also|then|later|finally))?)\s+(marries|maried|marryed|marryd|marrid)\b/gi;

  /* rewrite(text, isGiven, takesWhole) -> { text, changed, notes: [what was understood, in words] }
     takesWhole(plain) says the family reader (story-engine.js, both sides of a family) reads the story as typed: then only slipped and everyday words are put right,
     and no sentence is reworded. Rewording «her father» or «Pietro's mum» into «my ...» chains chose a person before the reader could, and sometimes the wrong one. */
  /* A GENEALOGY POST TELLS A FAMILY ONE PERSON AT A TIME, in sentences the reader was not built for (David, 17 Dec 2026, with a post asking for descendants of two families):
        «My great-great-grandparents, Ivan Kovac and Filomena Horvat, left Stari Grad and settled in Cusco, Peru.»
        «His parents were Josip Kovac (son of Antun) and Jela Babic.»
        «His siblings were Tomo (lived in Stari Grad with his wife Mare), Stipe "Viska" (a professor at the Senj Gymnasium) and Sanja (married a Novak).»
        «They married around 1884 in Stari and emigrated to Peru after 1892.»
   The reader took one of the two people and dropped the other, lost both parents, kept the first sibling, gave the wife and the profession of one brother to the man the post is about,
   read «Novak» and «Vesna» as villages and «Stari» as nowhere. Each of these is said again, in the plain wording the reader already handles, and the page shows how:
        a short place name the post has already given in full   ->  the full name            («Stari» -> «Stari Grad»)
        «my great-grandparents, A and B, did ...»                 ->  «my great-grandfather A did ... His wife was B.»
        «his parents were A (son of C) and B»                     ->  «his father was A. his mother was B. his grandfather was C.»   (her parents, when the post is about her husband: father-in-law, mother-in-law)
        «his siblings were X (...), Y (...) and Z»                ->  one sentence for each, with what is said of each kept with that one
        «they married ...», «Filomena died ...»                    ->  said of the man the post is about, and of his wife by name
        a list of the descendants the writer is looking for       ->  taken out of the reading, and said so: the reader holds one family line at a time, and handing it five other lines would
                                                                     have made them the children of the man the post is about
   Rules, not AI: a pattern on the words, nothing looked up, nothing added that the post does not say. Where a list does not read cleanly the sentence is left as it was. */
  var NMW = "\\p{Lu}[\\p{L}'’-]+";
  var NMF = "(?:" + NMW + "(?:[ \\t]+" + NMW + "){0,3})";
  var QUO = "[\"“”‘’']";
  /* the first full stop, question mark or exclamation mark that is outside brackets and ends a sentence; -1 when there is none */
  function endOf(t, from) {
    for (var i = from, depth = 0; i < t.length; i++) {
      var c = t.charAt(i);
      if (c === "(") depth++; else if (c === ")") depth = Math.max(0, depth - 1);
      else if (c === "\n" && depth === 0) return i;
      else if (/[.!?]/.test(c) && depth === 0 && (i + 1 >= t.length || /\s/.test(t.charAt(i + 1)))) return i;
    }
    return -1;
  }
  /* split at commas and «and» that are outside brackets and quotes */
  function topSplit(list) {
    var out = [], cur = "", depth = 0, q = false;
    for (var i = 0; i < list.length; i++) {
      var c = list.charAt(i);
      if (c === "(") depth++; else if (c === ")") depth = Math.max(0, depth - 1);
      else if (depth === 0 && /["“”]/.test(c)) q = !q;
      if (depth === 0 && !q) {
        if (c === ",") { out.push(cur); cur = ""; continue; }
        var and = /^[ \t]+and[ \t]+/.exec(list.slice(i));
        if (and && !/^[ \t]*and[ \t]*$/.test(cur)) { out.push(cur); cur = ""; i += and[0].length - 1; continue; }
      }
      cur += c;
    }
    out.push(cur);
    return out.map(function (x) { return x.replace(/^\s*(?:and\s+)?|\s+$/g, ""); }).filter(Boolean);
  }
  var WHATDONE = /^(?:lived|lives|worked|died|emigrated|moved|married|served|stayed|settled|born|farmed|taught|went|left|came|became|ran|kept|studied|fought|joined|returned|was)\b/i;

  /* A short place name, said after the post has given it in full. Only the mentions AFTER the first full one are changed («born in Cork ... lived in Cork Street» is two places),
     and never when the second word is a kind of place (Street, Hill, County ...): the full name has to be the place's own name. */
  var PLACEKIND = /^(?:street|st|road|rd|avenue|ave|lane|hill|hills|park|county|city|island|islands|bay|beach|square|gardens|farm|station|village|heights|drive|court|place|way|cove|valley|lake|river|mountain|mountains|hospital|cemetery|church|school|university|hall|house|harbour|harbor|port|town|district|parish|province|state|region|republic)$/i;
  function shortPlaces(text, isGiven, notes) {
    var cue = "(?:in|at|to|from|near|of|left|leaving|reached|towards|outside|around)", seen = Object.create(null), re = new RegExp("\\b" + cue + "[ \\t]+(" + NMW + ")(?![\\p{L}'\u2019-])(?![ \\t]+\\p{Lu})", "gu"), m;
    while ((m = re.exec(text))) if (!isGiven(m[1])) seen[m[1]] = 1;
    Object.keys(seen).forEach(function (w) {
      var full = {}, firstEnd = -1, fr = new RegExp("\\b" + cue + "[ \\t]+(" + w + "[ \\t]+(" + NMW + "))(?![\\p{L}'\u2019-])", "gu"), n;
      while ((n = fr.exec(text))) { if (PLACEKIND.test(n[2])) return; full[n[1].replace(/[ \t]+/g, " ")] = 1; if (firstEnd < 0) firstEnd = n.index + n[0].length; }
      var forms = Object.keys(full);
      if (forms.length !== 1 || firstEnd < 0) return;   /* two different places begin with this word: it is not said which */
      var f = forms[0], did = 0, tail = text.slice(firstEnd).replace(new RegExp("(\\b" + cue + "[ \\t]+)" + w + "(?![\\p{L}'\u2019-])(?![ \\t]+\\p{Lu})", "gu"), function (all, lead) { did++; return lead + f; });
      if (did) { text = text.slice(0, firstEnd) + tail; notes.push("«" + w + "» read as «" + f + "», the place the story has already named."); }
    });
    return text;
  }

  /* «My great-great-grandparents, A and B, did ...» is the man, and his wife */
  function coupleOf(text, isGiven, notes) {
    var re = new RegExp("\\b(My|Our)[ \\t]+((?:great[- ])*grand)parents[ \\t]*,[ \\t]*(" + NMF + ")[ \\t]+and[ \\t]+(" + NMF + ")[ \\t]*,", "u"), m = re.exec(text);
    if (!m) return { text: text, couple: null };
    var a = m[3], b = m[4], fa = fem(a.split(/\s+/)[0]), fb = fem(b.split(/\s+/)[0]), man = a, wife = b;
    if (fa && !fb) { man = b; wife = a; }
    var from = m.index + m[0].length, end = endOf(text, from), tail = end < 0 ? text.slice(from) : text.slice(from, end);
    if (!tail.trim()) return { text: text, couple: null };
    var lead = m[1] + " " + m[2] + "father " + man + tail.replace(/\s+$/, "") + ". His wife was " + wife + ".";
    notes.push("«" + m[0].replace(/\s*,$/, "").trim() + "» read as «" + m[1].toLowerCase() + " " + m[2] + "father " + man + "», with «his wife was " + wife + "».");
    return { text: text.slice(0, m.index) + lead + (end < 0 ? "" : text.slice(end + 1)), couple: { man: man, wife: wife, manFirst: man.split(/\s+/)[0], wifeFirst: wife.split(/\s+/)[0], me: m[1], rel: m[2], tail: tail.replace(/\s+$/, "") } };
  }

  /* A POST ABOUT A COUPLE IS TWO STORIES. «My great-great-grandparents, A and B, ...» is read as A (the reading the whole post gives), and, when the post also gives B a paragraph
     of her own («B was born in 1866. Her parents were ...»), as B too: her own story, with her husband, her parents and her brothers and sisters as HERS and not an in-law's.
     people(text) -> null, or [{ label, text }] with the post itself first and then each other person, as a short story of their own that the reader reads as it reads any story.
     The page shows who is being read and lets the writer switch. Nothing is added: each sentence is the post's own, said of her. */
  function people(text, isGiven) {
    var t = String(text || "").replace(/(^|\n)[ \t]*(?:[\p{Extended_Pictographic}\p{Regional_Indicator}️‍][ \t]*)+/gu, "$1");
    var c = coupleOf(t, isGiven || function () { return false; }, []), cp = c.couple;
    if (!cp) return null;
    function esc(x) { return x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
    var lines = t.split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean);
    var VERB = "(?:was|were|had|died|married|lived|emigrated|moved|worked|born|baptized|baptised|came|left|settled|grew|became)";
    var lead = new RegExp("^(?:" + esc(cp.wife) + "|" + esc(cp.wifeFirst) + ")[ \\t]+" + VERB + "\\b", "u");
    var own = -1;
    lines.forEach(function (x, i) { if (own < 0 && lead.test(x)) own = i; });
    if (own < 0) return null;
    var her = lines[own].replace(new RegExp("^(?:" + esc(cp.wife) + "|" + esc(cp.wifeFirst) + ")[ \\t]+"), "She ");
    /* the sentences said of the two of them, or of her by name, anywhere else in the post (not in a bullet, and not in her own paragraph) */
    var shared = [];
    lines.forEach(function (x, i) {
      if (i === own || /^[•*\-–]/.test(x)) return;
      (x.match(/[^.!?]+(?:[.!?]+|$)/g) || []).forEach(function (sn) {
        sn = sn.trim();
        var m = /^They[ \t]+(married|wed|emigrated|moved|settled|left|returned|lived|arrived|sailed|came|went)\b/.exec(sn);
        if (m) { shared.push(/^(?:married|wed)$/.test(m[1]) ? sn.replace(/^They[ \t]+(?:married|wed)\b/, "She married " + cp.man) : sn.replace(/^They\b/, "She")); return; }
        if (new RegExp("^(?:" + esc(cp.wife) + "|" + esc(cp.wifeFirst) + ")[ \\t]+(?:died|was[ \\t]+born|were[ \\t]+born|lived|emigrated|moved|married)\\b", "u").test(sn)) shared.push(sn.replace(new RegExp("^(?:" + esc(cp.wife) + "|" + esc(cp.wifeFirst) + ")[ \\t]+"), "She "));
      });
    });
    var story = cp.me + " " + cp.rel + "mother " + cp.wife + cp.tail + ". Her husband was " + cp.man + ". " + her + (shared.length ? " " + shared.join(" ") : "");
    /* HIS story is the post without her paragraph and without what is said of her by name: those are hers now (otherwise her brothers and sisters are drawn as his, and her death as his) */
    var wifeStart = new RegExp("^(?:" + esc(cp.wife) + "|" + esc(cp.wifeFirst) + ")[ \\t]+" + VERB + "\\b", "u");
    var his = lines.filter(function (x, i) { return i !== own; }).map(function (x) {
      return /^[\u2022*\-\u2013]/.test(x) ? x : (x.match(/[^.!?]+(?:[.!?]+|$)/g) || [x]).filter(function (sn) { return !wifeStart.test(sn.trim()); }).join("").trim();
    }).filter(Boolean).join("\n\n");
    return [{ label: cp.man, text: his }, { label: cp.wife, text: story }];
  }

  function genealogy(text, isGiven, notes) {
    var t = String(text || ""), lead = 0;
    t = t.replace(/(^|\n)[ \t]*(?:[\p{Extended_Pictographic}\p{Regional_Indicator}\uFE0F\u200D][ \t]*)+/gu, function (all, nl) { lead++; return nl; });
    if (lead) notes.push("A picture (emoji) at the start of " + (lead === 1 ? "a line was" : lead + " lines were") + " left out of the reading.");
    if (!/\b(?:His|Her|Their)[ \t]+(?:(?:half|step)[- ])?(?:parents|siblings|brothers|sisters)[ \t]+(?:were|are)\b|\b(?:My|Our)[ \t]+(?:great[- ])*grandparents[ \t]*,|\blooking[ \t]+for[ \t]+(?:the[ \t]+)?descendants[ \t]+of[ \t]*:|\b(?:in|at|to|from|near)[ \t]+\p{Lu}/u.test(t)) return t;
    t = shortPlaces(t, isGiven, notes);
    var c = coupleOf(t, isGiven, notes), couple = c.couple; t = c.text;

    /* «relatives living in Zagreb, Opatija and Canada»: where other people live is not where the man went. Two places or more; the reader has no way to hold them, so they are left out of the
       reading (and said so) and not given to him as a journey. */
    var PLACES = /^\p{Lu}[\p{L}'\u2019-]*(?:[ \t]+\p{Lu}[\p{L}'\u2019-]*)*(?:(?:[ \t]*,[ \t]*(?:as[ \t]+well[ \t]+as[ \t]+(?:in[ \t]+)?)?|[ \t]+and[ \t]+|[ \t]+as[ \t]+well[ \t]+as[ \t]+(?:in[ \t]+)?|[ \t]+in[ \t]+)\p{Lu}[\p{L}'\u2019-]*(?:[ \t]+\p{Lu}[\p{L}'\u2019-]*)*)+$/u;
    var rl = /\b(relatives|cousins|family)[ \t]+(?:now[ \t]+|still[ \t]+)?(?:living|residing|who[ \t]+(?:live|lived))[ \t]+in[ \t]+/giu, rm, rout = "", rat = 0;
    while ((rm = rl.exec(t))) {
      var rfrom = rm.index + rm[0].length, rend = endOf(t, rfrom);
      if (rend < 0) continue;
      var rlist = t.slice(rfrom, rend);
      if (!PLACES.test(rlist)) continue;
      var rn = rlist.split(/[ \t]*,[ \t]*(?:as[ \t]+well[ \t]+as[ \t]+(?:in[ \t]+)?)?|[ \t]+and[ \t]+|[ \t]+as[ \t]+well[ \t]+as[ \t]+(?:in[ \t]+)?|[ \t]+in[ \t]+/).filter(Boolean).length;
      if (rn < 2) continue;
      notes.push("«" + rm[1] + " living in " + rlist.replace(/\s+/g, " ").slice(0, 60) + (rlist.length > 60 ? " ..." : "") + "» (" + rn + " places): where other people live is not part of anyone's journey, so these are left out of the reading and kept in your words.");
      rout += t.slice(rat, rm.index) + rm[1]; rat = rend; rl.lastIndex = rend;
    }
    t = rout + t.slice(rat);

    /* the descendants the writer is looking for, one family line to a bullet: taken out, and said so */
    t = t.replace(/((?:^|\n)[^\n\p{L}]*(?:I(?:['\u2019]m|[ \t]+am)[ \t]+)?looking[ \t]+for[ \t]+(?:the[ \t]+)?descendants[ \t]+of[ \t]*:[ \t]*)((?:\n[ \t]*\n?[ \t]*[\u2022*\-\u2013][ \t]*[^\n]*:[^\n]*)+)/giu, function (all, head, block) {
      var lines = block.split("\n").filter(function (l) { return l.trim(); });
      notes.push("The list of descendants the writer is looking for (" + lines.length + " " + (lines.length === 1 ? "family line" : "family lines") + ") is not read into the story: it is other people's children, and is kept in your words.");
      return head.replace(/[ \t]+$/, "") + "\n";
    });

    function pro(w) { return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); }
    /* who a «his» or «her» is, once the post has named a man and his wife: the man, or his wife */
    function ofWife(p) { return !!couple && /^her$/i.test(p); }

    var re = /(^|[.!?][ \t]+|\n[^\n\p{L}]*)(His|Her|Their)[ \t]+(?:(half|step)[- ])?(parents|siblings|brothers|sisters)[ \t]+(?:were|are)[ \t]+/gu, m, out = "", at = 0;
    while ((m = re.exec(t))) {
      var start = m.index + m[1].length, listAt = m.index + m[0].length, end = endOf(t, listAt);
      if (end < 0) continue;
      var items = topSplit(t.slice(listAt, end)), P = m[2], kind = m[4].toLowerCase(), plain = null, said = "";
      if (kind === "parents") {
        var pr = items.map(function (x) { var q = new RegExp("^(" + NMF + ")(?:[ \\t]*\\((?:son|daughter)[ \\t]+of[ \\t]+(" + NMF + ")\\))?$", "u").exec(x); return q ? { name: q[1], of: q[2] || "" } : null; });
        if (items.length === 2 && pr[0] && pr[1]) {
          var f1 = pr[0], f2 = pr[1];
          if (fem(f1.name.split(/\s+/)[0]) && !fem(f2.name.split(/\s+/)[0])) { f1 = pr[1]; f2 = pr[0]; }
          if (ofWife(P)) plain = "His father-in-law was " + f1.name + ". His mother-in-law was " + f2.name + ".";
          /* said in ONE sentence: apart, «his mother was…» after «his father was…» is taken for the father's mother (a teller's «my father» then loses his own parents) */
          else plain = P + " father was " + f1.name + " and " + P.toLowerCase() + " mother was " + f2.name + "." + (f1.of ? " " + P + " grandfather was " + f1.of + "." : "") + (f2.of ? " " + P + " grandfather was " + f2.of + "." : "");
          said = ofWife(P) ? "his wife's parents, as «his father-in-law» and «his mother-in-law»" : "«" + P.toLowerCase() + " father», «" + P.toLowerCase() + " mother»" + (f1.of || f2.of ? " and «" + P.toLowerCase() + " grandfather»" : "");
        }
      } else {
        var sib = [], ok = items.length > 0, kinWord = kind === "siblings" ? "" : kind.replace(/s$/, "");
        items.forEach(function (x) {
          var q = new RegExp("^(" + NMF + ")(?:[ \\t]+(" + QUO + "[^\"“”‘’']+" + QUO + "))?(?:[ \\t]*\\(([^()]*)\\))?$", "u").exec(x);
          if (!q) { ok = false; return; }
          var rel = kinWord || (fem(q[1].split(/\s+/)[0]) ? "sister" : "brother"), d = (q[3] || "").trim(), pred = "";
          if (d) pred = WHATDONE.test(d) ? d : /^(?:an?|the)[ \t]+\S/i.test(d) ? "was " + d : "";
          sib.push({ rel: rel, name: q[1], nick: q[2] || "", pred: pred, detail: d });
        });
        if (ok && sib.length) {
          /* what is said of a person stays with that person; the ones with nothing said stay in the list wording the reader already handles («her brothers were Vinko and Milan»),
             because «her brother Milan.» alone lets a name that is also a town be read as the town */
          var said1 = sib.filter(function (x) { return x.pred || x.nick; }).map(function (x) { return P + " " + x.rel + " " + x.name + (x.nick ? " " + x.nick : "") + (x.pred ? " " + x.pred : "") + "."; });
          var bare = { brother: [], sister: [] };
          sib.forEach(function (x) { if (!x.pred && !x.nick) (bare[x.rel] || (bare[x.rel] = [])).push(x.name); });
          var listed = Object.keys(bare).filter(function (k) { return bare[k].length; }).map(function (k) {
            var n = bare[k];
            return n.length === 1 ? P + " " + k + " " + n[0] + "." : P + " " + k + "s were " + n.slice(0, -1).join(", ") + " and " + n[n.length - 1] + ".";
          });
          plain = said1.concat(listed).join(" ");
          var lost = sib.filter(function (x) { return x.detail && !x.pred; });
          said = "one sentence for each of " + sib.length + " " + (sib.length === 1 ? "person" : "people") + (lost.length ? " (what is said of " + lost.map(function (x) { return x.name; }).join(", ") + " was not read)" : "");
        }
      }
      if (plain) {
        notes.push("«" + t.slice(start, Math.min(end + 1, start + 70)).replace(/\s+/g, " ") + (end + 1 - start > 70 ? " ..." : "") + "» read as " + said + ".");
        out += t.slice(at, start) + plain; at = end + 1; re.lastIndex = end;   /* at the full stop: the next sentence needs it as its opening */
      }
    }
    t = out + t.slice(at);

    /* once the post has named a man and his wife: «They married ...», «They emigrated ...» are said of him, and what is said of her by name, of his wife */
    if (couple) {
      var they = /(^|[.!?][ \t]+|\n[^\n\p{L}]*)They[ \t]+(married|wed|emigrated|moved|settled|left|returned|lived|arrived|sailed|came|went)\b/gu, nt = 0;
      t = t.replace(they, function (all, lead, v) { nt++; return lead + (/^(?:married|wed)$/.test(v) ? "He married " + couple.wife + " " : "He " + v + " ").replace(/ $/, ""); });
      if (nt) notes.push("«They» read as the man and his wife: said of «" + couple.manFirst + "», with «" + couple.wifeFirst + "» named as his wife.");
      var wf = new RegExp("(^|[.!?][ \\t]+|\\n[^\\n\\p{L}]*)(" + couple.wife.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "|" + couple.wifeFirst + ")[ \\t]+(was[ \\t]+born|were[ \\t]+born|died|lived|emigrated|moved|married)\\b", "gu"), nw = 0;
      t = t.replace(wf, function (all, lead, nm, v) { nw++; return lead + "His wife " + nm + " " + v; });
      if (nw) notes.push("What is said of «" + couple.wifeFirst + "» by name is said of his wife.");
    }
    return t;
  }

  function rewrite(text, isGiven, takesWhole) {
    isGiven = isGiven || function () { return false; };
    if (takesWhole) {
      var said = [], plain = couples(clauses(everyday(mendKin(birthWords(genealogy(coupleNamed(weLists(foldCaps(String(text || ""), said), said), said), isGiven, said), said), said), isGiven, said), isGiven, said), isGiven, said).replace(WEDSLIP, function (all, who, mid, w) { said.push("«" + w + "» read as «married»."); return who + mid + " married"; });
      if (takesWhole(plain)) return { text: plain, changed: plain !== String(text || ""), notes: said };
    }
    var notes = [], step1 = everyday(mendKin(birthWords(genealogy(coupleNamed(weLists(foldCaps(String(text || ""), notes), notes), notes), isGiven, notes), notes), notes), isGiven, notes),
      mended = chains(bothParents(appose(listed(couples(clauses(step1, isGiven, notes), isGiven, notes), isGiven, notes), isGiven), notes), isGiven, notes), src = sentences(mended), out = [], subj = null, regs = [], changed = mended !== String(text || "");
    function lastSubjectPoss() { return !subj ? "" : subj.self ? "my" : MALE.test(subj.kin) ? "his" : "her"; }

    src.forEach(function (raw) {
      var s = raw, trail = (s.match(/\s*$/) || [""])[0], body = s.slice(0, s.length - trail.length), m;

      /* «and they marries in 1936»: a slipped key in the word lost the wedding */
      var wedSlip = /\b(he|she|they|we)((?:\s+(?:also|then|later|finally))?)\s+(marries|maried|marryed|marryd|marrid)\b/i.exec(body);
      if (wedSlip) { body = body.replace(wedSlip[0], wedSlip[1] + wedSlip[2] + " married"); s = body + trail; changed = true; notes.push("«" + wedSlip[3] + "» read as «married»."); }

      /* A NAME TYPED IN LOWER CASE AFTER THE WORD FOR WHAT THEY ARE: «his wife was elena», «a sister ada». The reader takes a name from a capital or from the given
         names it knows; a name this page knows (isGiven) and that stands straight after wife, brother, sister ... gets its capital, and the page says so. */
      var capNotes = [];
      body = body.replace(new RegExp("\\b(" + KIN + ")(\\s+(?:(?:was|is|called|named|were)\\s+)?)(\\p{Ll}[\\p{L}'\u2019-]{2,})(?![\\p{L}'\u2019-])", "giu"), function (all, kin, mid, w) {
        if (w.charAt(0) === w.charAt(0).toUpperCase() || NOTNAME.test(w) || NOTVERB.test(w) || !(isGiven(w) || SHORT.test(w))) return all;
        capNotes.push(w); return kin + mid + cap(w);
      });
      if (capNotes.length) { s = body + trail; changed = true; notes.push("«" + capNotes.join("», «") + "» written with a capital: " + (capNotes.length === 1 ? "a name" : "names") + " after " + (capNotes.length === 1 ? "the word for who they are" : "the words for who they are") + "."); }

      /* WHO THE SENTENCE IS ABOUT: «my father mirko ...», «my mother ...», «I was ...»; he and she keep the last */
      if ((m = /^\s*(?:(?:and|but|so|also)\s+)?my\s+(?:great[- ])?(father|mother|dad(?=\b[^.!?]*\bborn\b[^.!?]*\bto\b)|(?:mum|mom)(?=\b[^.!?]*\bborn\b[^.!?]*\bto\b))\b(?:\s+(\p{L}[\p{L}'’-]*))?/iu.exec(body))) {
        var nm = m[2] && !/^(?:was|is|comes|came|had|has|were|born|married|died|left|lived|moved|and|who|from|in|at|to)$/i.test(m[2]) && (isGiven(m[2]) || /^\p{Lu}/u.test(m[2])) ? m[2] : "";
        subj = { kin: m[1].toLowerCase().replace(/^dad$/, "father").replace(/^m[uo]m$/, "mother"), name: nm, self: false };
      } else if (/^\s*(?:(?:and|so|but)\s+)?(?:i|i'm|i am)\b/i.test(body)) subj = { kin: "", name: "", self: true };
      else if (/^\s*(?:(?:and|so|but)\s+)?my\s+(?:grandfather|grandmother|uncle|aunt|brother|sister|husband|wife|son|daughter)\b/i.test(body) && !/\bborn\b[^.]*\bto\b/i.test(body)) {
        var gm = /^\s*(?:(?:and|so|but)\s+)?my\s+(grandfather|grandmother|uncle|aunt|brother|sister|husband|wife|son|daughter)\b(?:\s+(\p{L}[\p{L}'’-]*))?/iu.exec(body);
        if (gm) {
          /* «my grandfather mirko was born in 1925», when the story has already said who the father's father is: the same man */
          var rg = regs.filter(function (r) { return r.of && r.of.kin === (gm[1].toLowerCase() === "grandfather" ? "father" : gm[1].toLowerCase() === "grandmother" ? "mother" : "") && r.kinOf === gm[1].toLowerCase() && gm[2] && same(r.name, gm[2]); })[0];
          if (rg) {
            var rest = body.slice(gm[0].length).replace(/^\s+/, "");
            if (rest) { rg.facts.push(rest.replace(/[.!?\s]+$/, "")); notes.push("«" + gm[0].trim() + "» is the same " + rg.kinOf + " as " + rg.name + ", so " + rest.replace(/[.!?\s]+$/, "") + " is told of him."); changed = true; return; }
          }
        }
        subj = subj;   /* another relation: the subject stays as it was */
      }

      /* «he married my mother in 1980», said of my father: his wife (the reader takes «my mother» as the teller's own line and drops the father's journey) */
      if (subj && !subj.self && (subj.kin === "father" || subj.kin === "mother")) {
        var mm = /\b(married|marry|marries|wed|wedded)\s+my\s+(mother|father)\b/i.exec(body);
        /* «married my mother Rosa»: she is named, and the reader keeps her as your mother. Rewriting it to «his wife» lost that, so only the unnamed one is rewritten. */
        var after = mm ? /^\s*,?\s*(\p{L}[\p{L}'’-]+)/u.exec(body.slice(mm.index + mm[0].length)) : null;
        var named = !!after && !NOTNAME.test(after[1]) && !NOTVERB.test(after[1]) && (/^\p{Lu}/u.test(after[1]) || isGiven(after[1]) || SHORT.test(after[1]));
        if (mm && !named && ((subj.kin === "father" && /^mother$/i.test(mm[2])) || (subj.kin === "mother" && /^father$/i.test(mm[2])))) {
          var spouse = subj.kin === "father" ? "his wife" : "her husband";
          s = s.replace(mm[0], mm[1] + " " + spouse); body = body.replace(mm[0], mm[1] + " " + spouse);
          notes.push("«" + mm[0] + "» is " + spouse + ": your " + mm[2].toLowerCase() + ", told of your " + subj.kin + "."); changed = true;
        }
      }

      /* «Pavo was born in 1932 to Anton and Mara», of a parent already named: said of him, and the two are his parents */
      var deeper = new RegExp("^\\s*" + NAME + "\\s+((?:was\\s+)?born\\b[^.!?]*?)\\s+to\\s+" + NAME + "\\s+and\\s+" + NAME + "\\b", "iu").exec(body);
      var parent = deeper && regs.filter(function (r) { return same(r.name, deeper[1]) && r.path; }).slice(-1)[0];
      if (parent) {
        var f1 = deeper[3], f2 = deeper[4]; if (fem(f1) && !fem(f2)) { f1 = deeper[4]; f2 = deeper[3]; }
        parent.facts.push(deeper[2].replace(/^born/i, "was born"));
        var up = [["F", "father", f1], ["M", "mother", f2]].map(function (z) { return { name: cap(z[2]), kin: z[1], poss: "my", chain: true, path: parent.path + z[0], facts: [], of: parent, kinOf: "grand" + z[1] }; });
        regs.push(up[0], up[1]); out.push({ reg: up });
        notes.push("«born to " + f1 + " and " + f2 + "» names " + parent.name + "'s parents."); changed = true; return;
      }

      /* «he was born in 1951 to mirko and milica» / «born to mirko and milica» / «son of mirko and milica» */
      var pm = /\s+to\s+(?:(?:his|her)\s+parents,?\s+)?\p{L}/iu.test(body) ? new RegExp("\\s+(?:to|of)\\s+" + NAME + "\\s+and\\s+(?:(?:his|her)\\s+(?:wife|husband)\\s+)?" + NAME + "\\b", "iu").exec(body) : null;
      var bornBefore = pm && /\b(?:born|son|daughter|child)\b/i.test(body.slice(0, pm.index + 1));
      if (pm && bornBefore && subj && (subj.self || subj.kin) && nameOk(pm[1], isGiven) && (!/^\p{Ll}/u.test(pm[2]) || !NOTNAME.test(pm[2])) && (nameOk(pm[2], isGiven) || isGiven(pm[1]) || /^\p{Lu}/u.test(pm[1]))) {
        var n1 = pm[1], n2 = pm[2], fa = n1, mo = n2;
        if (fem(n1) && !fem(n2)) { fa = n2; mo = n1; }
        var poss = lastSubjectPoss(), forSelf = subj.self;
        /* the writer's own parents are «my father», «my mother»; a father's are «his father»: the grandparents of the writer */
        var kin1 = { name: cap(fa), kin: "father", poss: poss, facts: [], of: subj, kinOf: forSelf ? "father" : subj.kin === "father" ? "grandfather" : "grandmother" };
        var kin2 = { name: cap(mo), kin: "mother", poss: poss, facts: [], of: subj, kinOf: forSelf ? "mother" : subj.kin === "father" ? "grandmother" : "grandmother" };
        /* where each stands, counted from the teller: «F» my father, «FM» my father's mother */
        var from = forSelf ? "" : subj.kin === "father" ? "F" : subj.kin === "mother" ? "M" : null;
        if (from != null) { kin1.path = from + "F"; kin2.path = from + "M"; }
        regs.push(kin1, kin2);
        var cut = body.slice(0, pm.index) + body.slice(pm.index + pm[0].length);
        out.push({ s: cut + (trail || " ") }); out.push({ reg: [kin1, kin2] });
        notes.push("«" + pm[0].trim() + "» names " + (forSelf ? "your" : (poss === "his" ? "his" : "her")) + " parents: " + cap(fa) + " (father) and " + cap(mo) + " (mother).");
        changed = true; return;
      }

      /* WHAT IS SAID OF A NAMED PARENT, joined to that parent: «milica was from senj, but mirko was from crikvenica» */
      if (regs.length) {
        var parts = body.split(/,\s*(?:but|and|while|whereas)\s+|;\s*|,\s+(?=\p{L})/iu), keep = [], took = false;
        parts.forEach(function (part) {
          var pm2 = new RegExp("^\\s*(?:(?:and|but|while|whereas)\\s+)?" + NAME + "\\s+((?:was|is|comes?|came|were)\\b.*)$", "iu").exec(part);
          var reg = pm2 && regs.filter(function (r) { return same(r.name, pm2[1]); }).slice(-2).reverse()[0];
          /* the latest parents named: with two people of one name (the father and his father), the one named most recently is meant */
          if (pm2 && reg && !(subj && subj.name && subj.name.toLowerCase() === pm2[1].toLowerCase() && !regs.some(function (r) { return r.name.toLowerCase() === pm2[1].toLowerCase(); }))) { reg.facts.push(pm2[2].replace(/[.!?\s]+$/, "")); took = true; notes.push(reg.name + ": " + pm2[2].replace(/[.!?\s]+$/, "") + " (told of " + (reg.poss === "my" ? "your" : reg.poss) + " " + reg.kin + ")."); }
          else keep.push(part);
        });
        if (took) { changed = true; if (keep.length) out.push({ s: keep.join(", ") + (/[.!?]\s*$/.test(body) ? "" : ".") + trail }); return; }
      }
      out.push({ s: s });
    });

    var result = out.map(function (o) {
      if (o.s != null) return o.s;
      return o.reg.map(function (r) {
        var facts = r.facts.length ? " " + r.facts.join(" and ") : null;
        var lead = r.chain ? "my " + r.path.split("").map(function (c) { return c === "F" ? "father" : "mother"; }).join("'s ") + " " : r.poss + " " + r.kin + " ";
        return facts ? lead + r.name + facts + ". " : lead + "is " + r.name + ". ";
      }).join("");
    }).join("").replace(/\s+\./g, ".").replace(/\.{2,}/g, ".").replace(/ {2,}/g, " ");
    return { text: changed ? result.replace(/\s+$/, "") : String(text || ""), changed: changed, notes: notes };
  }

  var api = { rewrite: rewrite, people: people, fem: fem, same: same };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.raStoryKin = api;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
