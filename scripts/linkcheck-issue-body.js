/* THE BODY OF THE WEEKLY "LINK ROT" ISSUE (.github/workflows/linkcheck.yml).
   The first sweep after the checker was repaired (28 Dec 2026) ran to the end, found 12 dead links, 19 server errors, 13 odd answers and 6 gone
   FamilySearch collections, and then FAILED TO OPEN THE ISSUE: it pasted the whole 203 KB report (one line for each of 3,030 sources, 2,460 of
   them "ok") into the body, and GitHub refuses an issue body over 65,536 characters (HTTP 422). Nothing was opened, so nobody was told.
   The body now carries the counts and only the lines a person has to act on; the whole report stays in the run's artifact.
   Not listed, on purpose: `ok`; `unverified` (the runner could not connect or timed out, which says nothing about the source); `challenged`
   (a Cloudflare wall, fine for a human). */
const ACT = ["dead", "unreachable", "server-error", "odd", "GONE"];
const COUNT = ["ok", "unverified", "challenged", ...ACT];
const LIMIT = 60000;   /* under GitHub's 65,536, with room for the text around the list */

function issueBody(report, runUrl) {
  const lines = String(report || "").split("\n");
  const word = (l) => (l.match(/^\s+(\S+)\s/) || [])[1];
  const count = (w) => lines.filter((l) => word(l) === w).length;
  const bad = lines.filter((l) => ACT.includes(word(l)));
  const head = [
    "The weekly link check found sources that no longer answer.",
    "",
    "A **challenged** verdict is not a failure: several national archives sit behind Cloudflare and refuse anything that is not a browser, while working",
    "perfectly for a human. An **unverified** one means this run could not connect (a timeout from the runner) and says nothing about the source.",
    "Only `dead`, `unreachable`, `server-error`, `odd` and `GONE` need a person, and they are listed below.",
    "",
    "Fix by correcting the row in `data/providers.json` and moving its `checked` date forward. If a source has gone for good, say so in `what` rather than",
    "deleting it: somebody will otherwise add it back next year.",
    "",
    "This run: " + COUNT.map((w) => w + " " + count(w)).join(" · ") + ".",
    runUrl ? "The whole report (every source, one line each) is the `linkcheck` artifact of " + runUrl + "." : "",
    "",
  ].filter((x, i, a) => x !== "" || a[i - 1] !== "");
  let list = bad.join("\n");
  const room = LIMIT - head.join("\n").length - 400;
  if (list.length > room) list = list.slice(0, room).replace(/\n[^\n]*$/, "") + "\n... (shortened: " + bad.length + " lines in all; the artifact has every one)";
  return head.join("\n") + "\n```\n" + (list || "(none)") + "\n```";
}
module.exports = { issueBody, LIMIT };
