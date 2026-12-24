/* THE NAMES A STORY USES FOR A REGION, for the story reader (/region-words.json). Built at build from data/regions.json and the places' own `region` field by
 * src/lib/region-words.js, which says what is a name and what is not. The reader fetches it only when a story names a place the Atlas does not hold (Dalmatia, Lika,
 * the Banat), and reads such a name as the region unless a place of that name lies in the region's own countries. Nothing is typed or guessed here. */
import regions from "../../../data/regions.json";
import places from "../../../data/places.json";
import { regionWords } from "../lib/region-words.js";

export function GET() {
  return new Response(JSON.stringify(regionWords(regions, places)), { headers: { "Content-Type": "application/json; charset=utf-8" } });
}
