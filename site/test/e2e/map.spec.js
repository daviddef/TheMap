/* The half of the testing that would have caught the bugs.
 *
 * Not wired into the deploy. It needs a browser download, and the build
 * already takes forty minutes; this wants its own job. Run it by hand:
 *
 *     cd site && npx playwright install chromium
 *     npx playwright test test/e2e --config test/e2e/playwright.config.js
 *
 * Every assertion here is a bug that actually shipped and was found by a
 * person looking at the page, which is the argument for the file
 * existing at all.
 */
import { test, expect } from "@playwright/test";

const MAP = "/";

async function mapReady(page) {
  await page.goto(MAP);
  await expect(page.locator("#ra-map")).toBeVisible();
  /* The count only fills once the index has arrived and apply() has run. */
  /* READY IS AN ATTRIBUTE, NOT TEXT. The count line is deliberately silent
     when nothing is filtered — it used to repeat the total already in the
     dek above it — so "has text" stopped meaning "apply() has run". The
     element sets data-ready once it has, which is what this actually wanted. */
  await expect(page.locator("#ra-count[data-ready]")).toHaveCount(1, { timeout: 45000 });
}

test("the index is requested before the page has finished loading", async ({ page }) => {
  /* It used to be requested at 4,821 ms because the map was built inside
     window.load, so the one file it cannot start without waited for every
     font and CDN script on the page. */
  const started = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/index.json")) started.push(Date.now());
  });
  const t0 = Date.now();
  await page.goto(MAP, { waitUntil: "load" });
  expect(started.length).toBeGreaterThan(0);
  expect(started[0] - t0).toBeLessThan(3000);
});

test("the quiet half arrives and every place is on the map", async ({ page }) => {
  /* Waiting on the count text alone was not enough: it fills as soon as the
     loud half draws, so this read «15780 of 15780» and failed — and it was
     right to. The denominator was markers.length, which is the loud half
     until the quiet fetch lands, so for that second the line did not
     undercount, it misstated the size of the atlas. Wait for the fetch this
     test is named after, then poll, because the redraw follows the response
     rather than arriving with it. */
  const quiet = page.waitForResponse(
    (r) => /\/index-quiet\.json$/.test(r.url()) && r.status() === 200,
    { timeout: 45000 });
  await mapReady(page);
  await quiet;
  await expect.poll(async () => {
    const el = page.locator("#ra-count");
    const shown = Number(await el.getAttribute("data-shown"));
    const total = Number(await el.getAttribute("data-total"));
    if (!shown || !total) return null;
    return shown === total ? total : null;
  }, { timeout: 20000 }).toBeGreaterThan(20000);
});

test("a surname search lights only the countries it is attested in", async ({ page }) => {
  /* This left two hundred country markers standing across Africa and Asia
     next to eight lit outlines, and a reader reads dots as the name. */
  await mapReady(page);
  await page.fill("#ra-q", "Peeters");
  await expect(page.locator(".at-panel")).toContainText("Peeters", { timeout: 30000 });
  await expect(page.locator(".at-panel")).toContainText("Belgium");
  await expect(page.locator("#ra-count")).toContainText("0 of");
});

test("a surname with a page is linked, and the link is not a 404", async ({ page }) => {
  await mapReady(page);
  await page.fill("#ra-q", "Peeters");
  /* THE LINK MOVED AND THE ASSERTION SHOULD NOT CARE WHERE IT SITS. It has been in the card, then a sentence in the heading row, then an icon there.
     What this test is for is that a name with a page is REACHABLE and the href is not a 404, so it asks for the address and not for a class name. */
  const link = page.locator('.at-panel a[href$="/surname/peeters/"]').first();
  await expect(link).toBeVisible({ timeout: 30000 });
  const href = await link.getAttribute("href");
  const res = await page.request.get(href);
  expect(res.status()).toBe(200);
});

test("the panel heading is the name once, not the typing and then the name", async ({ page }) => {
  await mapReady(page);
  await page.fill("#ra-q", "peeters");
  const h = page.locator(".at-panel h3").first();
  await expect(h).toHaveText("Peeters", { timeout: 30000 });
});

test("a place search opens a place", async ({ page }) => {
  await mapReady(page);
  await page.fill("#ra-q", "Gallignana");
  await expect(page.locator(".at-panel")).toContainText(/Gračišće/, { timeout: 30000 });
});

test("a place typed before its half of the index has landed is still answered", async ({ page }) => {
  /* Typed the moment the map was ready, «Gallignana» was answered «nobody has read a book for this name» and stayed that way after Gračišće and its
     books arrived. The late files are held back here so the order is the slow one every time, not when the network happens to be slow. */
  let release;
  const held = new Promise((r) => { release = r; });
  await page.route(/\/(index-quiet\.json|pi\/[^/]+\.json)$/, async (route) => { await held; await route.continue(); });
  await mapReady(page);
  await page.fill("#ra-q", "Gallignana");
  await expect(page.locator(".at-panel h3").first()).toHaveText("Gallignana", { timeout: 20000 });
  release();
  await expect(page.locator(".at-panel h3").first()).toContainText("Gračišće", { timeout: 30000 });
});

test("the surname map draws, not an empty grey box", async ({ page }) => {
  /* The surname page's map is Leaflet, fetched only once the box nears the
     viewport. Scroll to it, wait for the library to build the map, and
     check the markers are painted in a colour (the old failure was a black
     continent from unscoped styles). */
  await page.goto("/surname/peeters/");
  const box = page.locator("[data-sxmap]");
  await box.scrollIntoViewIfNeeded();
  /* Leaflet comes from a public CDN once the box nears the viewport; on a CI runner that can take longer than the default 5 s.
     The marker wait below already allows 20 s, so the library gets the same. */
  await expect(page.locator("[data-sxmap].leaflet-container")).toBeVisible({ timeout: 20000 });
  const dot = page.locator("[data-sxmap] path.leaflet-interactive").first();
  await expect(dot).toBeVisible({ timeout: 20000 });
  const fill = await dot.evaluate((el) => getComputedStyle(el).fill);
  expect(fill).not.toBe("rgb(0, 0, 0)");
});

test("the map still answers at a phone width", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await mapReady(page);
  const box = await page.locator("#ra-map").boundingBox();
  expect(box.width).toBeLessThanOrEqual(375);
  expect(box.height).toBeGreaterThan(200);
});
