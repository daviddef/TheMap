/* WHICH SHARD FILE ANSWERS THIS QUERY — the client half of one rule.
 *
 * Every search corpus here is sharded on the first three alphanumerics of a
 * form, and this project has twice paid for the build and the client working
 * that out separately. Once it cost 10,962 surnames, every name with a
 * separator near the front — O'Brien, D'Angelo, Le Roy — sharded one way and
 * looked up another, unfindable by their own spelling. Once it wrote
 * thousands of Cyrillic shards the client's /[a-z0-9]/ could never ask for.
 *
 * So there is one rule and it is in one file. build.py's `run_key` is this
 * function; build.py's `write_shards` decides which prefixes need more than
 * three characters and writes the decision to public/shards.json; this reads
 * the decision rather than re-deriving it.
 *
 * Two things it does that the eleven copied loops it replaces did not:
 *
 * DEEPER KEYS WHERE THE BUILD SPLIT A SHARD. `cha` was 3.4 MB of surnames,
 * fetched by anybody three characters into «Chapman». Where splitting keeps
 * the rows, the build writes cha0…chaz and lists `cha` as deep; a query with
 * a fourth character asks for the child, and a query that stops at three
 * asks for `cha` itself, which now holds only the names spelled exactly
 * that. The loop continues while the key is still deep, because `char` and
 * `char1` can need splitting too.
 *
 * ANOTHER WORD WHERE THE SHARD CANNOT BE SPLIT. `san` is 5.9 MB and cannot:
 * 48,024 of its rows are there because a spelling contains the WORD «san»,
 * which has no fourth character. But a place is indexed under EVERY word it
 * has, so «San Giovanni» is in `gio` as well, and `gio` is small. When the
 * first word of a query leads to a shard the build marked fat, the longest
 * other word that does not is used instead. The row is the same row; only
 * the file it is read out of is smaller.
 *
 * THE WHOLE QUERY IS THE DEFAULT SOURCE, AND ONLY A FAT SHARD MAKES IT LOOK
 * AT WORDS. The first version of this took the first word always, and the
 * agreement check caught it in the first run: build.py keys the surname «Le
 * Roy» as `ler`, scanning straight across the space, and a client that keyed
 * on «le» would find it two characters short and ask for nothing at all. Le
 * Roy, De Witt and St John were all unfindable by their own spelling — the
 * d'arcy bug, reintroduced by the fix for a different one.
 *
 * AND WHEN IT DOES SPLIT, IT SPLITS ON WHITESPACE AND NOTHING ELSE, because
 * that is what the build splits the gazetteer's forms on. Splitting on
 * punctuation too would make «d'arcy» into «d» and «arcy» and key it `arc`;
 * it is one word with the key `dar`.
 */
(function () {
  var ALNUM = /[\p{L}\p{N}]/u;

  /* ONE FOLD, FOR THE SAME REASON AS ONE KEY. There were three and they
     disagreed. build.py translates đ ł ø ß æ œ ı and then NFKD-normalises;
     RecordMap did the same but had lost the ı; SmartFind did neither, so
     «Đakovo» folded to «đakovo» there and went looking for a shard the build
     had written under `dak`. Croatian đ is not an edge case on an atlas built
     out of Istrian and Dalmatian parish books.

     NFKD rather than NFD, and the translation table first, because NFD does
     not decompose a stroked d — there is no «d» plus a combining stroke to
     take apart, which is exactly why the table has to exist. */
  var XL = { "đ": "d", "ł": "l", "ø": "o", "ß": "ss", "æ": "ae", "œ": "oe", "ı": "i" };
  window.raFold = function (s) {
    return (s == null ? "" : String(s)).toLowerCase()
      .replace(/[đłøßæœı]/g, function (c) { return XL[c]; })
      .normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  };

  /* WORDS THAT ARE NEVER ASKED FOR, ONE LIST. A sentence typed into the box reached the shard files word by word: «grandfather» went to /g/ (a gazetteer
     file of 135 KB) and «my grandfather …» to /s/myg (a surname file) for words that can be neither a place nor a surname. Two kinds of word are here:
     the people a story is about (grandfather, aunt, children, family), and the small words round them (pronouns, articles, prepositions, numbers, the
     verbs that tell what happened). The story reader (story-engine.js: the gazetteer lookup and the surname lookup) and raShardKey below both read THIS
     list, so the home box, the suggestions under it and the /read/ page agree. It is a rule for a SENTENCE: one word typed alone («Son», a town in
     Norway; «Born», a surname) is still looked up as it always was, and a capitalised unknown word («Paris», «Knin», «Žubrinić») is never on it. */
  var NEVER = Object.create(null);
  ("grandfather grandmother grandparent grandparents grandson granddaughter grandchild grandchildren grandpa grandma grandad granny nana nan nonno nonna oma opa " +
   "mother father mum mom mam mama dad papa uncle aunt auntie sister brother wife husband cousin nephew niece son daughter child children kid kids parent parents " +
   "family sibling siblings relative relatives ancestor ancestors baby widow widower fiance fiancee stepfather stepmother stepson stepdaughter godfather godmother " +
   "i me my mine myself we us our ours you your yours he him his she her hers they them their theirs it its who whom whose which what that this these those " +
   "a an the and or but so then also when while if than as not no yes " +
   "in at on of to from by with for near into onto about around after before during until since between through over under via toward towards within without across along against among beyond inside outside off up down out upon per " +
   "born died dead death married wed buried baptised baptized christened emigrated immigrated migrated arrived left moved lived settled came went was were is are be been being had has have did does " +
   "worked served sailed travelled traveled returned retired divorced widowed lost found told said called named known").split(" ").forEach(function (w) { NEVER[w] = 1; });
  var NUMW = Object.create(null);
  "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand first second third fourth fifth".split(" ").forEach(function (w) { NUMW[w] = 1; });
  /* the first word of a longer query that no surname begins with: the story's own pronouns and articles. «my grandfather was Josip…» is not asked of /s/. */
  var LEAD = Object.create(null);
  "i me my mine we us our you your he him his she her they them their its it the this that these those and but was were is are who".split(" ").forEach(function (w) { LEAD[w] = 1; });
  /* `w` is one word, already folded. A number or a year is never a place or a name either. `strict` asks the narrower question: is it a word that is no name EVEN WRITTEN WITH A
     CAPITAL (a pronoun, an article, a number), as opposed to one that is only none when it is written in lower case («born», «county», «son»). */
  window.raNeverLookup = function (w, strict) { w = String(w || ""); return strict ? !!(LEAD[w] || NUMW[w] || /\d/.test(w)) : !!(NEVER[w] || NUMW[w] || /\d/.test(w)); };

  /* The first n alphanumerics anywhere in the string, or "" if there are
     fewer than n of them. build.py's run_key, character for character. */
  function runKey(s, n) {
    var k = "";
    for (var i = 0; i < s.length && k.length < n; i++)
      if (ALNUM.test(s[i])) k += s[i];
    return k.length === n ? k : "";
  }

  /* `folded` must already have been through raFold. `info` is one
     directory's entry from shards.json — {deep, fat, byword} — and an absent
     or empty one gives exactly the three-character key the eleven copied
     loops gave, which is what every directory but g/ and s/ still wants. */
  window.raShardKey = function (folded, info) {
    info = info || {};
    var deep = info.deep || [], fat = info.fat || [];

    /* Descend while the build says this prefix was split, which it only ever
       says about a prefix it actually wrote children for. `char` and `char1`
       can both need splitting, so this is a loop and not one step. */
    function resolve(s) {
      var key = runKey(s, 3);
      if (!key) return "";
      while (deep.indexOf(key) > -1) {
        var next = runKey(s, key.length + 1);
        if (!next) break;
        key = next;
      }
      return key;
    }

    var src = String(folded || "");
    /* A SENTENCE IS NOT A NAME. A surname query of several words whose first word is a pronoun or an article («my grandfather …») is asked of no surname file; and where
       the gazetteer picks a word to key on, the words of the story list above are passed over, so a sentence cannot make it ask for «grandfather». One word
       typed alone is not touched. */
    var ws = src.split(/\s+/).filter(Boolean);
    if (!info.byword) return ws.length > 1 && LEAD[ws[0]] ? "" : resolve(src);

    /* BY WORD, FOR THE GAZETTEER ONLY, because its forms are single words: a
       place is indexed under every word of every spelling it has. So every
       word of the query leads to a file holding the row, and the longest one
       leads to the smallest — «San Giovanni» asks for a child of `gio`
       rather than for `san`, which eighty thousand places share. Longest
       first because the longest word is the most distinctive; a word too
       short to make a key is skipped, and if none of them can, the whole
       string is tried the way a surname would be. */
    var words = ws.filter(function (w) { return ws.length < 2 || !window.raNeverLookup(w); }).sort(function (a, b) {
      return b.length - a.length;
    });
    if (!words.length) return "";
    for (var i = 0; i < words.length; i++) {
      var k = resolve(words[i]);
      if (k && fat.indexOf(k) < 0) return k;
    }
    for (var j = 0; j < words.length; j++) {
      var k2 = resolve(words[j]);
      if (k2) return k2;
    }
    return resolve(src);
  };

  /* Cyrillic keys mean Cyrillic filenames, which must be escaped in a URL. */
  window.raShardUrl = function (base, key) {
    return base + encodeURIComponent(key) + ".json";
  };
}());
