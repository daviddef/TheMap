/* A tablet is not a phone (roadmap 1.4, 28 Dec 2026). The full bar needs ~1,133px, so under 1180px everything went behind the burger and an iPad got the phone's header.
   From 761px the five menus stay in the bar; the icon buttons stay behind the burger (the drawer carries them). Measured in a real browser at 744-1181px: one row, no overflow. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const css = fs.readFileSync(new URL("../public/styles.css", import.meta.url), "utf8");
const at = css.indexOf("A TABLET IS NOT A PHONE");

test("between 761px and 1180px the five menus stay in the bar and only the menus", () => {
  assert.ok(at > 0, "the tablet block is there");
  const blk = css.slice(at); // the block is the last thing in the sheet
  assert.match(blk, /@media \(min-width:761px\) and \(max-width:1180px\)/);
  assert.match(blk, /header\.site nav\.topnav\{display:flex!important/);
  assert.match(blk, /nav\.topnav > :not\(\.menu\):not\(\.menulink\)\{display:none!important\}/, "only menus and plain links stay; the icon group and pills go");
});

test("the phone keeps the burger alone and the wide bar keeps its icons", () => {
  assert.match(css, /@media \(max-width:1180px\)\{\s*header\.site nav\.topnav\{display:none!important\}/, "below 1180px the nav is still hidden by default");
  assert.ok(!/min-width:761px\) and \(max-width:1180px\)[^}]*\.burger\{display:none/.test(css), "the burger is not removed on a tablet: it carries the icons");
});
