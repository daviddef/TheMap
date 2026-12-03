/* The Connect page and the API reference must name every tool the connector Worker has, so the page cannot fall behind the connector. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeTools } from "../../workers/api/src/tools.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const tools = Object.keys(makeTools({ load: async () => ({}), R: {}, terms: {} }));
const connect = fs.readFileSync(path.join(here, "../src/pages/connect.astro"), "utf8");
const reference = fs.readFileSync(path.join(here, "../src/lib/api-reference.js"), "utf8");

test("every tool the connector has is on the Connect page and in the API reference", () => {
  assert.ok(tools.length >= 11);
  for (const t of tools) {
    assert.ok(connect.includes(`"${t}"`), `${t} is not in the Connect page's tool table`);
    assert.ok(reference.includes(`["${t}",`), `${t} is not in the API reference's tool table`);
  }
});

test("the Connect page does not say the connector has five tools", () => {
  assert.doesNotMatch(connect, /only has five tools|the five tools above/);
  assert.doesNotMatch(reference, /the same five tools|The five tools and/);
});

test("the Ask Claude section says it holds nothing about a person and cannot write", () => {
  assert.match(connect, /holds nothing about any person/);
  assert.match(connect, /cannot change anything/);
});
