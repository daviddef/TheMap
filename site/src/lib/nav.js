import fs from "node:fs";

/* THE PLACES MENU POINTS AT THE HUBS; IT DOES NOT LIST THEM. David once asked for the full hub list in a sub menu; with 34 hubs it took
   the whole menu, so it is one row to the Flags Atlas's hub section now. The hubs are read from public/flag-index.json (the same 34 the
   page shows) at build time, so the count stays right with no second list to keep. If the file cannot be read the entry falls back to
   the plain Flags link, never a half menu. */
function hubLinks() {
  try {
    const j = JSON.parse(fs.readFileSync("public/flag-index.json", "utf8"));
    return (j.hubs || []).map((h) => ["/" + String(h.url).replace(/^\/+/, "").replace(/\.html$/, "/"), h.name]);
  } catch (e) { return []; }
}
const hubs = hubLinks();

/* The site menu, one list. Base.astro renders it on every page; the Roots & Routes page (src/pages/roots/) renders it too, without the
   counter and ads that Base carries. Moved here verbatim from Base.astro so the two cannot drift. */
export const nav = [
  /* NAMES ARE THE FRONT DOOR AND WERE FILED AS A DATASET. People arrive
     holding a name far more often than a place — it is the one thing on a
     certificate that survives every border change — and 23,930 of these
     pages exist, each naming the spellings, the countries, and the archives
     to write to. The navigation listed them fourth, under a word that reads
     like a table of statistics. Second, and named as the question. */
  /* FOUR DOORS, NOT A CUPBOARD WITH FOUR DOORS INSIDE IT. David: «could we
     move "every place" to the top menu level as "Places"? Surnames as
     "Surnames", and Research as "My Research"?» He is right, and the comment
     further down this file already argued his case: «a disclosure holding a
     single item is a click in front of a click». Explore held the four things
     a reader actually comes here to do, behind one word that names none of
     them, and pulling three out would have left the fourth alone in a menu.
     So all four come out, and Explore goes.

     NAMED AS THE THING, NOT AS THE INVITATION. «Look up a surname» and «Every
     place» are sentences for a menu with room; a top-level bar wants nouns.
     Sentence case throughout, because «My Research» beside «The sources»
     reads as two different hands. */
  /* HISTORY IS THE MAP'S OTHER HALF. David: «the history menu, can that be under the map tab, it's really an extension of the same
     thing?» It is: the same ground, played through time. So the map is a group of two, and History left the bar as a word of its own. */
  ["The map", [
    ["/", "The records map"],
    ["/history/", "History"],
  ]],
  /* NAMES IS ONE DOOR, NOT THREE PAGES. «Surnames» opened the dataset page, «Say your name» was reachable only from the home
     page, and the spellings catalogue was reachable from neither. A person holding a name does not know which of them to
     want. /your-name/ is the one page now (a Given name / Surname switch, the finder that answers on the map, the spellings
     and what each rests on); /surnames/ stays at its address as the dataset page it always was. */
  ["Names", "/your-name/"],
  /* NO ROOTS & ROUTES ENTRY (19 Nov 2026, David: "remove roots and Routes from the header"). The Tree Canvas took over everything it did; its door is the orange canvas button in the icon row (Base.astro, dq-canvas),
     and /roots/ is still reached from the canvas page ("Tree views (older page)"). */
  /* THE RECORD READER HAS ITS OWN DOOR. David: «can we add a icon in our top menu for the "Record Reader"?» It was filed under About as
     "Reading old records", three clicks from the person holding a register line. It is one page, so it is a link, not a disclosure; the
     icon is drawn by styles.css on the href, so a label that changes still has it. */
  ["Record Reader", "/read/"],
  /* THE TREE CANVAS IS AN ICON IN THE BAR, A TEXT ROW IN THE DRAWER, like the Record Reader above: public/js/theme.js makes the round icon beside
     the toggle, styles.css hides this link in the bar. David: «link /tree-canvas/ from the Atlas as an icon similar to defranceski» (the family
     archives' menu bar ends in round icon buttons). */
  ["Tree Canvas", "/tree-canvas/", { newTab: true }],   /* David: the canvas opens in a new tab, so the atlas page you were on is still there */
  /* PLACES HOLDS THE FLAGS TOO. David: «could we bring flags under the places menu tab?» A flag page is a country's other face (see the
     links between a country page and its flag history), so the two share a door: every place, the countries, the Flags Atlas, then ONE row to
     the hubs (the Flags Atlas page's own hub section). They were listed here, 34 rows, and took the whole menu; the count is read from
     the Flags Atlas index at build time, so it stays right by itself. */
  hubs.length
    ? ["Places", [["/places/", "Records by country"], [null, "Flags"], ["/flags/", "The Flags Atlas: every country"], ["/flags/#hubsHeadingEl", "The " + hubs.length + " hubs, by region"]]]
    : ["Places", [["/places/", "Records by country"], ["/flags/", "The Flags Atlas"]]],
  /* FOUR ROWS, NOT TEN. David, looking at the menu: «there are so many options here, and they're really just showing help stuff ... it
     needs to be neat, exciting and simple.» The four that help a reader are here. The project's own pages (what is being done, the
     letters, my work, what changed) and the fine print (the data, privacy) are in the footer, where a person who wants them looks,
     and where a person who does not never has to read past them. What's new is in About, and About flashes when there is news. */
  /* THE SOURCES JOINED ABOUT, AS A SECOND TIER. David: «can we merge sources into about? maybe in a 2 tier menu?» A row whose first
     element is null is a heading, not a link: the panel reads "Learn" then four pages, "The sources" then four pages. */
  /* TOOLS ARE THEIR OWN MENU. David: «a new menu "Tools", and add the read register, decode a date, find a word, tell a story and the 2 data items: they're more tools
     than "about"». The four are the tools on /read/ (a hash picks which one opens), then the two ways to take the data away. */
  ["Tools", [
    ["/read/#story", "Tell a story"],
    ["/read/#read", "Interpret a record"],
    ["/tree-canvas/", "Tree Canvas", { newTab: true }],   /* David: «also add the tree canvas to that menu»; it still opens in a new tab */
    ["/tree-canvas/?demo=compass", "Compass: a family on the map", { newTab: true }],   /* David, 24 Nov 2026: «compass is almost not a feature at all»; the round blue icon in the bar reopens YOUR tree on it */
    [null, "The data"],
    ["/data/", "Use the data"],
    ["/connect/", "Connect to the Atlas"],
  ]],
  ["About", [
    [null, "Learn"],
    ["/whats-new/", "What's new"],
    /* START HERE IS THE ABOUT PAGE TOO (what this is, where it came from, what it does not know); /about/ redirects to it, so there is one row, not two.
       "The story" plays the two-minute tour: public/js/start-tour-gate.js turns this link into the tour wherever the script is loaded, and without
       script the link lands on the Play button on /start/. The round play icon in the bar and the T key do the same. */
    ["/start/", "Start here"],
    ["/start/#story", "The story (key T)"],
    ["/help/", "Help"],
    [null, "The sources"],
    /* THE LIST OF EVERY SOURCE WAS NOT IN THE MENU. David: «where is the list of every source in the menu? i cant see it». The sources page
       held the list and the menu held only «Add source», so the way to the page was a link inside another page. */
    ["/providers/", "Every source"],
    /* THE CORPUS SCOREBOARD. Measured by scripts/corpus_state.py; ceilings only go down. */
    ["/corpus/", "State of the corpus"],
    /* "Who holds records" and "What's missing" are tabs of Records by country now (Sources, Gaps), and the Places menu holds the one link. */
    /* The survey queue is a section of /providers/ now (Help check a source); /survey/ redirects there. */
    /* Moved here from the header bar, where it was a pill on every page. */
    ["/add/", "Add source"],
    /* Use the data and Connect to the Atlas moved to the Tools menu above; the footer still carries both. */
  ]],
  /* THE GIFT LINK IS IN THE BAR. David, 2 Dec 2026: «add the donation link to the top menu … with a green dollar icon and a "help me keep this
     work alive"». A plain link, so it is dressed by styles.css on its href (the green dollar), in the bar and in the phone drawer alike. */
  ["Help me keep this work alive", "/support/", { title: "Help me keep this work alive" }],
];

/* The footer keeps only what no help or sources page already says: the licences and the privacy note. The project's own pages (what is
   being done, letters to send, what changed, my work) are linked from the end of About. */
export const footLinks = [
  ["/how-to-search/", "How to search"],
  ["/start/#who", "About and contact"],
  ["/corpus/", "State of the corpus"],
  ["/data/", "Use the data"],
  ["/connect/", "Connect to the Atlas"],
  ["/support/", "Support the atlas"],
  ["/privacy/", "Privacy"],
];
