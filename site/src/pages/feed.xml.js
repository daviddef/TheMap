/* AN ATOM FEED OF WHAT THIS ATLAS CHANGED, made from What's new (src/data/whats-new.json) by src/lib/atom-feed.js.
 *
 * One entry per day, not per change: a day's work here is routinely a dozen changes, and a dozen notifications for one afternoon is how a feed
 * gets unsubscribed from. The people who most want to hear that a country's registers were mapped or a link was repaired are society editors and
 * archivists who read feeds and do not revisit a page on the chance it moved.
 *
 * It used to be built from a git-history snapshot that stopped in September (one entry, old github.io links); see atom-feed.js. The «rights»
 * line is gone: a licence for the data is stated on /data/ and in LICENSE, not guessed in a feed. */
import news from "../data/whats-new.json";
import site from "../data/site.json";
import { atomFeed } from "../lib/atom-feed.js";

export async function GET() {
  const xml = atomFeed(news.entries, { site: "https://recordatlas.org", name: site.name, tagline: site.tagline });
  return new Response(xml, { headers: { "Content-Type": "application/atom+xml; charset=utf-8" } });
}
