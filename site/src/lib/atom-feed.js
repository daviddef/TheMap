/* THE ATLAS'S CHANGE FEED, from What's new (28 Dec 2026).
 * feed.xml was built from data/changelog.json, which is a snapshot of git history that stopped on 16 September: the feed carried ONE entry and
 * its links pointed at the old github.io address, while place pages said «Follow what changes». A feed that says nothing for three months reads
 * as an abandoned site. What's new is the curated, dated list every visible change is already written into (543 lines), so the feed is made from
 * it: one entry per day, the newest sixty days, every link on recordatlas.org. Pure, so the test can run it without a build. */

const esc = (s) => String(s == null ? "" : s)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/* entries: [{date, kind, headline, href}], newest first or not; site: "https://recordatlas.org" (no trailing slash). */
export function atomFeed(entries, { site, name, tagline, days = 60 }) {
  const home = site.replace(/\/+$/, "") + "/";
  const abs = (h) => { try { return new URL(h || "/whats-new/", home).href; } catch { return home + "whats-new/"; } };
  const byDay = {};
  for (const e of Array.isArray(entries) ? entries : []) {
    if (!e || !DATE.test(e.date || "") || !e.headline) continue;
    (byDay[e.date] = byDay[e.date] || []).push(e);
  }
  const list = Object.entries(byDay).sort((a, b) => b[0].localeCompare(a[0])).slice(0, days);
  /* «Now» would make every build a change; the newest day's date is the truth. */
  const updated = list.length ? list[0][0] + "T12:00:00Z" : "1970-01-01T00:00:00Z";
  const items = list.map(([day, es]) => {
    const id = `${home}whats-new/#${day}`;
    const body = es.map((e) => `<p><a href="${esc(abs(e.href))}">${esc(e.headline)}</a></p>`).join("\n");
    const title = es.length === 1 ? es[0].headline : `${es.length} changes · ${es[0].headline}`;
    return `  <entry>
    <title>${esc(title)}</title>
    <link rel="alternate" type="text/html" href="${esc(home + "whats-new/")}"/>
    <id>${esc(id)}</id>
    <updated>${day}T12:00:00Z</updated>
    <content type="html">${esc(body)}</content>
  </entry>`;
  }).join("\n");
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${esc(name)}: what changed</title>
  <subtitle>${esc(tagline)}</subtitle>
  <link rel="alternate" type="text/html" href="${home}whats-new/"/>
  <link rel="self" type="application/atom+xml" href="${home}feed.xml"/>
  <id>${home}</id>
  <updated>${updated}</updated>
${items}
</feed>
`;
}
