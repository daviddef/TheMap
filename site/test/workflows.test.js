/* THE BROWSER TESTS ARE SET OFF BY ANOTHER WORKFLOW'S NAME. e2e.yml names the publish workflow by its title and its upload jobs by theirs, and
   GitHub says nothing when either matches nothing: the trigger kept naming the retired Pages deploy for weeks and the specs simply stopped
   running. So the two files are read side by side. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const flow = (f) => readFileSync(new URL(`../../.github/workflows/${f}`, import.meta.url), "utf8");
const e2e = flow("e2e.yml"), publish = flow("deploy-r2.yml");

test("the browser tests wait for the workflow that publishes the site", () => {
  const name = publish.match(/^name:\s*(.+)$/m)[1].trim();
  const waits = e2e.match(/workflow_run:\s*\n\s*workflows:\s*\["([^"]+)"\]/);
  assert.ok(waits, "e2e.yml no longer waits for a workflow");
  assert.equal(waits[1], name);
});

test("the jobs the browser tests count as «published» exist in the publish workflow", () => {
  for (const job of ["static-only", "slice"]) {
    assert.match(publish, new RegExp(`^  ${job}:$`, "m"), `no ${job} job in deploy-r2.yml`);
    assert.ok(e2e.includes(`"${job}"`), `e2e.yml does not ask about the ${job} job`);
  }
});
