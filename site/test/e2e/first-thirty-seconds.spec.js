/* THE FIRST THIRTY SECONDS, REHEARSED.
 *
 * Every improvement to this map has been measured against a reader who
 * already knows what it is. Nobody has sat with a stranger, handed them a
 * surname and watched where they get stuck — and every interface bug found
 * this week was found exactly that way, by accident, by David, one at a
 * time: the panel answering the previous question, two headings for one
 * name, country markers lit for a surname that has nothing to do with
 * them, half the screen spent on an explanation.
 *
 * This is the closest a machine can get to that. It walks the path a
 * stranger actually takes, in order, and asserts that each step produces
 * something a person could act on WITHIN THE TIME THEY WOULD GIVE IT. It
 * is deliberately not a unit test: nothing here reaches inside a function.
 * It asks the page the same questions a visitor would.
 *
 *     cd site && npx playwright install chromium
 *     npx playwright test test/e2e --config test/e2e/playwright.config.js
 */
import { test, expect } from "@playwright/test";

const MAP = "/";

/* The atlas is ready when it has told the reader how much of it there is. */
async function ready(page) {
  await page.goto(MAP);
  await expect(page.locator("#ra-count[data-ready]")).toHaveCount(1, { timeout: 45000 });
  /* The map slides in. A box measured while it is still moving is not where it ends up. */
  await page.evaluate(() => Promise.all([...document.querySelectorAll(".fd2-stage, .fd2-stage .at-panel")]
    .flatMap((e) => e.getAnimations()).map((a) => a.finished.catch(() => {}))));
}
const state = (page) => page.evaluate(() => window.recordAtlas.state());

test("second one: the map says what it is doing instead of showing a grey box", async ({ page }) => {
  /* This asserted «visible within 3s of goto» and failed on the live site,
     which was not a bug: off a warm CDN the index arrives before goto even
     returns, so the notice is born and removed inside that window and the
     test was racing a sub-second lifetime. Hold the index back instead. Now
     the slow load the notice exists FOR is the one being tested, rather than
     the fast load where nobody needs it. */
  await page.route(/\/index\.json$/, async (route) => {
    await new Promise((r) => setTimeout(r, 2500));
    await route.continue();
  });
  await page.goto(MAP, { waitUntil: "domcontentloaded" });
  const note = page.locator("#ra-loading");
  await expect(note).toBeVisible({ timeout: 3000 });
  await expect(note).toContainText(/Loading the atlas|Drawing|places/);
  /* And it goes away. A loading notice that outlives the load is worse
     than none, because it says the page is broken. */
  await expect(note).toHaveCount(0, { timeout: 45000 });
});

test("second five: the first panel asks why you are here, and What's new is one menu away", async ({ page }) => {
  await ready(page);
  /* THE FIRST PANEL ASKS A QUESTION NOW. It was an empty box for a while; since the new home page (23 November) it offers the ways in. The state it
     stands for is «no place is open», which the code marks with the hidden attribute. */
  const empty = page.locator("#ra-empty");
  await expect(empty).not.toHaveAttribute("hidden", /.*/);
  await expect(empty).toContainText("Why are you here?");
  /* The first panel used to list what had been improved. That card took the room the map needs, so What's new moved to the About menu
     (and About flashes when there is news). What is asserted is that the way to it exists: the link is in the menu, one open away,
     and the first panel no longer carries the list. This test went on asserting the old card after it was removed and mailed a red run
     for every deploy until it was brought in line. */
  await expect(page.locator('nav.topnav .panel a[href$="/whats-new/"]')).toHaveCount(1);
  /* The idea the colours carry used to be a sentence here, then a link. Both went (it lives on /help/, in the ⓘ and in the Filters key), so
     the way to it is asserted where it is now: Help is one menu open away. */
  await expect(page.locator('nav.topnav .panel a[href$="/help/"]')).toHaveCount(1);
});

test("second ten: the world is legible rather than a grey smear", async ({ page }) => {
  await ready(page);
  const s = await state(page);
  expect(s.clustered).toBe(true);
  expect(s.shelfOnMap).toBe(false);
  /* The number that matters is what a reader can see at once, not how many
     cells exist worldwide. Under a hundred is a map; twenty-one thousand
     dots is a texture. */
  const onScreen = await page.evaluate(() => {
    const A = window.recordAtlas, b = A.map.getBounds();
    let n = 0;
    A.layers.clusters.eachLayer((l) => { if (b.contains(l.getLatLng())) n++; });
    return n;
  });
  expect(onScreen).toBeGreaterThan(5);
  expect(onScreen).toBeLessThan(120);
});

test("second twelve: clicking in twice hands back the real places", async ({ page }) => {
  await ready(page);
  /* Braces, not a bare arrow: setView returns the Leaflet map, and Playwright
     tries to serialise whatever evaluate hands back. The map's object graph
     grew with the cell layers until it tripped «object reference chain is too
     long», which failed this spec against a site that was working fine. */
  await page.evaluate(() => {
    window.recordAtlas.map.setView([45.3, 14.0], 7, { animate: false });
  });
  await page.waitForTimeout(900);
  const s = await state(page);
  expect(s.clustered).toBe(false);
  expect(s.shelfOnMap).toBe(true);
});

test("second fifteen: a surname typed by hand answers with countries", async ({ page }) => {
  await ready(page);
  await page.locator("#ra-q").fill("Blažević");
  /* Fifteen seconds is generous for this; a reader gives it about three. */
  /* The answer comes first now: a sentence, the countries as chips, three steps.
     The older «The name» block (.ra-surn) lives inside a closed fold under it. */
  await expect(page.locator(".at-body .ra-ans").first()).toBeVisible({ timeout: 15000 });
  expect(await page.locator(".at-body .ra-ans-chip").count()).toBeGreaterThan(1);
  /* ONE heading for one name. There were two for «Defranceski», which is
     the bug that made this file necessary. */
  await expect(page.locator(".at-body .at-h h3")).toHaveCount(1);
});

test("second twenty: a name and a place, asked together", async ({ page }) => {
  await ready(page);
  await page.locator("#ra-q").fill("Blazevic Gracisce");
  await page.waitForTimeout(3000);
  const s = await state(page);
  expect(s.splitName).toBe("blazevic");
  expect(s.splitPlace).toBe("gracisce");
  /* The heading must be a name a person would recognise, not the folded
     lower-case form the matcher works in. */
  const head = await page.locator(".at-body .at-h h3").first().textContent();
  expect(head.trim().toLowerCase()).not.toBe("blazevic");
  /* BOTH HALVES, IN ONE PANEL. The race with the quiet index used to leave the
     gazetteer's «place is here, volumes are not» card up forever; the product
     rewrite must land the name+place answer. Accept either the attestation
     sentence or the honest «no register here attests» line — never the
     thin-shelf gazetteer fallback for a split search. */
  await expect(page.locator(".at-what")).toContainText(
    /attested|No register here attests/i,
    { timeout: 25000 },
  );
  /* the panel carries one .at-sub hint per section, so pick the one line that says how the typed words were read */
  await expect(page.locator(".at-sub").filter({ hasText: /read as the name/i })).toHaveCount(1, { timeout: 5000 });
});

test("second twenty, early: a name and a place typed before the quiet places have landed is still answered", async ({ page }) => {
  /* The race that failed CI four runs in four: typed the moment the map says it is ready, the place half («Gračišće») is still in the
     quiet file on its way, so the first answer is for the whole string. When the place lands the panel must be written again. Held
     back on purpose here so the race is not left to the speed of a runner. */
  await page.route(/index-quiet\.json|\/pi\//, async (route) => { await new Promise((r) => setTimeout(r, 1800)); await route.continue(); });
  await ready(page);
  await page.locator("#ra-q").fill("Blazevic Gracisce");
  await expect(page.locator(".at-what")).toContainText(
    /attested|No register here attests/i,
    { timeout: 25000 },
  );
  await expect(page.locator(".at-body .at-h h3").first()).toHaveText(/Blažević|Blazevic/i, { timeout: 5000 });
  /* the panel carries one .at-sub hint per section, so pick the one line that says how the typed words were read */
  await expect(page.locator(".at-sub").filter({ hasText: /read as the name/i })).toHaveCount(1, { timeout: 5000 });
});

test("second twenty-five: the panel never answers the previous question", async ({ page }) => {
  await ready(page);
  await page.locator("#ra-q").fill("Kosina");
  await expect(page.locator(".at-body")).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(1500);
  await page.locator("#ra-q").fill("Kranj");
  await page.waitForTimeout(3000);
  const body = await page.locator(".at-body").textContent();
  /* Typing a place while a surname was showing used to move the map to
     Carniola and leave the panel describing Kosina. */
  expect(body.toLowerCase()).not.toContain("kosina");
});

test("second thirty: there is a way out of everything", async ({ page }) => {
  await ready(page);
  await page.locator("#ra-q").fill("Gracisce");
  await page.waitForTimeout(2500);
  await page.keyboard.press("Escape");
  await expect(page.locator("#ra-q")).toHaveValue("");
  /* And the reader can reach the search box again without the mouse. */
  await page.keyboard.press("/");
  await expect(page.locator("#ra-q")).toBeFocused();
});

test("the three filters are one control, and none of them shoves the map", async ({ page }) => {
  await ready(page);
  /* They were eight loose pills beside two tidy disclosures — the control a
     reader touches most looking like scattered chrome next to two that
     looked designed. All three say their own state now, so a closed one
     still answers "what is on the map". */
  /* ONE FUNNEL, NO WORDS. David (9 Nov): «can filters just be a filter icon, no text». The closed control is an icon and says nothing in its
     label; the state lives in the title and the aria-label, which is where a reader who asks, or a screen reader, looks. The cost and kind
     groups are headings inside the panel now, not three summaries of their own, so the spec asks of the one control what it can still promise:
     a funnel to see, and a sentence that explains it. (It asserted a digit or «All» in the visible text on all three, and went red on the live
     site from the day the words were removed.) */
  const sum = page.locator("#ra-laysum");
  await expect(sum.locator("svg.ra-funnel")).toHaveCount(1);
  await expect(sum).toHaveAttribute("title", /—/);
  await expect(sum).toHaveAttribute("aria-label", /—/);
  const mapTop = async () => (await page.locator("#ra-map").boundingBox()).y;
  const settled = await mapTop();
  await page.locator("#ra-layersw summary").click();
  await page.waitForTimeout(300);
  /* A popover, not a fold-out: opening a filter must not move the map. Within a pixel: layout is measured in fractions. */
  expect(Math.abs((await mapTop()) - settled)).toBeLessThanOrEqual(1);
  /* «One at a time» used to mean one of three controls. There is one now,
     so the rule it leaves behind is about this one: it has to FIT on the
     screen it opens on. Merging the three made it 1136px tall in a 900px
     viewport — the bottom third hung below the fold with no way to reach
     it, and nothing structural noticed, because the popover was positioned,
     sized and on screen in every sense except the one that matters. */
  const vh = page.viewportSize().height;
  const fit = await page.locator("#ra-layersw > .ra-drop-in").boundingBox();
  expect(fit.y + fit.height, "the filter popover runs below the fold")
    .toBeLessThanOrEqual(vh + 1);
  /* And a click anywhere else closes it. */
  /* A spot on the bare map, between the card on the left and the popover on the right. The corner is rounded off and belongs to the frame. */
  await page.locator("#ra-map").click({ position: { x: 560, y: 400 } });
  await page.waitForTimeout(300);
  await expect(page.locator(".ra-drop[open]")).toHaveCount(0);
});

test("a dropdown opens ON TOP of the map, not behind it", async ({ page }) => {
  await ready(page);
  /* It opened behind. z-index inside an element that establishes no
     stacking context is measured against its siblings, and the bar's
     sibling is the map — whose Leaflet controls sit at z-index 1000 in the
     root context. Thirty never stood a chance, and it LOOKED fine in every
     structural check: the popover was positioned, sized and on screen. The
     only test that catches it is asking what is actually painted. */
  await page.locator("#ra-layersw summary").click();
  await page.waitForTimeout(400);
  const b = await page.locator("#ra-layersw > .ra-drop-in").boundingBox();
  const map = await page.locator("#ra-map").boundingBox();
  expect(b.y + b.height, "the popover should overlap the map, or this proves nothing")
    .toBeGreaterThan(map.y);
  for (const [dx, dy] of [[20, 20], [b.width / 2, b.height / 2], [b.width - 20, b.height - 12]]) {
    const onTop = await page.evaluate(([x, y]) => {
      const el = document.elementFromPoint(Math.round(x), Math.round(y));
      return !!(el && el.closest && el.closest(".ra-drop-in"));
    }, [b.x + dx, b.y + dy]);
    expect(onTop, `point ${Math.round(dx)},${Math.round(dy)} is behind the map`).toBe(true);
  }
});

test("a dropdown stays on screen at every width the bar wraps at", async ({ page }) => {
  await ready(page);
  /* The bar WRAPS, so the same control is at the right-hand end at one
     width and the left-hand end at another. A breakpoint cannot know which:
     flipping the last one to right-aligned under 900px duly pushed it 49
     pixels off the LEFT edge, because by then the bar had wrapped. */
  for (const width of [1100, 820, 640, 480, 380]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(250);
    /* Layers, cost and record kind are one control now, so there is one
       dropdown to keep on screen — but it has to stay on screen in BOTH
       directions, and the tall merged popover is the one that fails the
       vertical half. */
    for (const id of ["ra-layersw"]) {
      await page.locator(`#${id} summary`).click();
      await page.waitForTimeout(220);
      /* The popover itself, as a direct child: on a phone (560px and under) the saved views move inside Filters and bring
         a .ra-drop-in of their own, so a descendant match finds two. */
      const b = await page.locator(`#${id} > .ra-drop-in`).boundingBox();
      expect(b.x, `${id} at ${width}px runs off the left`).toBeGreaterThanOrEqual(-1);
      expect(b.x + b.width, `${id} at ${width}px runs off the right`)
        .toBeLessThanOrEqual(width + 1);
      expect(b.y + b.height, `${id} at ${width}px runs off the bottom`)
        .toBeLessThanOrEqual(800 + 1);
      await page.locator(`#${id} summary`).click();
      await page.waitForTimeout(120);
    }
  }
});

test("full screen keeps the controls, which is the point of controls", async ({ page }) => {
  await ready(page);
  /* The map fills the window and the search bar floats on it, as it does on the page. David once asked where the search box had gone, so what is
     asserted is that it is there AND painted on top, not merely present. */
  await page.locator("#ra-full").click();
  await page.waitForTimeout(600);
  const q = page.locator("#ra-q");
  await expect(q).toBeVisible();
  const box = await q.boundingBox();
  const vh = page.viewportSize().height;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(vh);
  const onTop = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest(".ra-find"), [box.x + 20, box.y + box.height / 2]);
  expect(onTop, "the search box is under the map").toBe(true);
  const map = await page.locator("#ra-map").boundingBox();
  expect(map.height).toBeGreaterThan(vh - 20);
  /* And the count, which reports on the filters, is in the bar with them. */
  await expect(page.locator(".ra-bar #ra-count")).toHaveCount(1);
  await page.locator("#ra-q").fill("Gračišće");
  await expect(page.locator("#ra-count")).toContainText(/places shown/);
  await page.locator("#ra-q").fill("");
  /* The first Escape closes a dropdown if one is open; the next leaves. */
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(page.locator("body.fd2-immersive")).toHaveCount(0);
});

test("full screen on a phone shows the map, and a way back", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await ready(page);
  const full = page.locator("#ra-full");
  await full.click();
  await page.waitForTimeout(600);
  /* A phone has no Escape key. The map once sat below a screenful of card, in a layer that could not scroll, with the button that leaves
     underneath it: so both have to be ON the screen, which «visible» does not mean. */
  await expect(page.locator("#ra-q")).toBeInViewport();
  const map = await page.locator("#ra-map").boundingBox();
  expect(map.y).toBeLessThan(250);
  expect(Math.min(map.y + map.height, 812) - map.y).toBeGreaterThan(500);
  await expect(full).toBeInViewport({ ratio: 1 });
  await full.click();
  await expect(page.locator("body.fd2-immersive")).toHaveCount(0);
});

test("on a phone, the answer is not below the fold", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await ready(page);
  await page.locator("#ra-q").fill("Gracisce");
  /* While the list of suggestions is open it is the thing to act on, and the answer waits behind it. Enter says the words were meant. */
  await page.locator("#ra-q").press("Enter");
  await expect(page.locator(".at-body")).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(800);
  const box = await page.locator(".at-panel").boundingBox();
  expect(box.y).toBeLessThan(780);
  /* Once the typing stops the answer is a sheet over the bottom of the map, with a way to put it down. */
  await page.locator("#ra-q").blur();
  await expect(page.locator("#ra-sheet-x")).toBeVisible();
  /* "Back to the map" puts it down to a bar at the foot of the screen (it is not lost); the bar brings it back, and the cross closes it. */
  await page.locator("#ra-sheet-x").click();
  await expect(page.locator(".at-panel")).toHaveClass(/ra-min/);
  await expect(page.locator(".at-body")).toBeHidden();
  await expect(page.locator("#ra-sheet-x")).toBeVisible();
  await page.locator("#ra-sheet-x").click();
  await expect(page.locator(".at-body")).toBeVisible();
  await page.locator("#ra-sheet-x").click();
  await page.locator("#ra-sheet-d").click();
  await expect(page.locator("#ra-empty")).not.toHaveAttribute("hidden", /.*/);
  await expect(page.locator(".at-body")).toBeHidden();
});
