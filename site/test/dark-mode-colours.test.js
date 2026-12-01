/* TEXT THAT CAN BE READ AT NIGHT. David, with a picture of three «Search» buttons: «cant see the text well in dark mode?». A colour written as a fixed value
 * for the light page stays that value on the dark card: navy on near-black, 1.4 to 1. These checks read the style sheets, so they need no build. */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const CARD = { light: "#F7F6F2", dark: "#17212A" }; // --panel in each theme

function luminance(hex) {
  let h = hex.slice(1);
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

test("the map panel and the mark buttons write no fixed colour that is unreadable on the dark card", () => {
  const bad = [];
  for (const file of ["src/components/RecordMap.astro", "src/components/VolumeMarks.astro"]) {
    for (const line of read(file).split("\n")) {
      for (const [, selector, body] of line.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
        const m = body.match(/(?<![-\w])color:\s*(#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3}))\b/);
        if (!m || contrast(m[1], CARD.dark) >= 4.5) continue;
        /* a rule that paints its own solid ground answers for itself */
        const ground = body.match(/background(?:-color)?:\s*(#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3}))\b/);
        if (ground && contrast(m[1], ground[1]) >= 4.5) continue;
        bad.push(`${file}: ${selector.trim()} { color: ${m[1]} }`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test("the state colours are readable on the card in light and in both kinds of dark", () => {
  const css = read("public/styles.css");
  for (const name of ["--ok-ink", "--busy-ink", "--list-ink", "--bad-ink"]) {
    const values = [...css.matchAll(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`, "g"))].map((m) => m[1]);
    assert.equal(values.length, 3, `${name}: light, system dark and chosen dark`);
    const [light, system, chosen] = values;
    assert.ok(contrast(light, CARD.light) >= 4.5, `${name} light`);
    assert.equal(system, chosen, `${name} is the same in both darks`);
    assert.ok(contrast(system, CARD.dark) >= 4.5, `${name} dark`);
  }
});

test("every state of the mark button has its own dark colour, and the resting one does not paint over the others", () => {
  const css = read("src/components/VolumeMarks.astro");
  for (const prefix of [':root:not([data-theme="light"])', ':root[data-theme="dark"]']) {
    const at = ["", "-part", "-on"].map((state) => {
      const rule = `${prefix} .vm-pill${state} { --walked: `;
      const i = css.indexOf(rule);
      assert.ok(i > -1, rule);
      const value = css.slice(i + rule.length, i + rule.length + 7);
      assert.ok(contrast(value, CARD.dark) >= 4.5, `${rule}${value}`);
      return i;
    });
    /* the three weigh the same to the browser, so the resting colour must come first */
    assert.ok(at[0] < at[1] && at[0] < at[2], `${prefix}: .vm-pill before its two states`);
  }
});

test("every access icon, lightened for the night, stands out from the dark card", () => {
  const css = read("public/styles.css");
  /* written on the element, so that no later colour rule for the row can repaint it; the sheet only says how much of it to keep at night */
  assert.match(read("src/components/RecordMap.astro"), /style="color:' \+ esc\("color-mix\(in srgb, " \+ \(m \|\| \["#7C8A91"\]\)\[0\] \+ " var\(--acc-mix, 100%\), #fff\)"\)/);
  const mixes = [...css.matchAll(/--acc-mix:\s*(\d+)%/g)].map((m) => Number(m[1]) / 100);
  assert.equal(mixes.length, 2, "system dark and chosen dark, and none for the light page");
  assert.equal(mixes[0], mixes[1]);
  const access = [...css.matchAll(/--acc-([a-z]+):\s*(#[0-9A-Fa-f]{6})/g)];
  assert.ok(access.length >= 8);
  for (const [, name, hex] of access) {
    const mixed = "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * mixes[0] + 255 * (1 - mixes[0])).toString(16).padStart(2, "0")).join("");
    assert.ok(contrast(mixed, CARD.dark) >= 4.5, `${name}: ${mixed}`);
  }
});
