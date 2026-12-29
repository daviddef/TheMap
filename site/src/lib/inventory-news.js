/* THE LAST THREE LINES OF WHAT'S NEW, for the inventory opened from the books icon. Split out of inventory.js: the Base layout imports the volume count
   from there, and anything it reaches is part of every generated page, so a new What's new line would have forced the full build. Read only by
   InventoryPill.astro (home page) and inventory.json.js. */
import newsData from "../data/whats-new.json";

export const NEWS_KIND = { new: "New", better: "Better", fixed: "Fixed" };
export const latestNews = (newsData.entries || []).slice().sort((x, y) => y.date.localeCompare(x.date)).slice(0, 3);
export const newsDay = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
