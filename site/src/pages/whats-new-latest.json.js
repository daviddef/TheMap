/* THE NEWEST WHAT'S-NEW DATE, as a file of its own, for public/js/news-dot.js. It is not printed into every page any more: that made each new
   What's new line change the HTML of every place, surname and name page, and so forced the full build (see scripts/build_lane.py). */
import news from "../data/whats-new.json";

export async function GET() {
  const latest = (news.entries || []).map((e) => e.date).sort().pop() || "";
  return new Response(JSON.stringify({ latest }), { headers: { "Content-Type": "application/json; charset=utf-8" } });
}
