/* The name-catalogue tools: one writer at a time, nothing pushed that was not checked, and the same matching keys in
   the tool and in every page that copies them. Every name here is invented (Qxz...). The tools run on copies in a scratch
   folder; `publish` is pointed at a bare repository in that folder, never at the network. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, "../..");
const TOOLS = ["surname_variants.py", "given_name_variants.py", "place_names.py"];
const ENV = {
  ...process.env, PYTHONDONTWRITEBYTECODE: "1", GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "Test", GIT_AUTHOR_EMAIL: "test@example.org", GIT_COMMITTER_NAME: "Test", GIT_COMMITTER_EMAIL: "test@example.org",
};
delete ENV.NAME_CATALOGUE;

const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const writeJson = (f, d) => fs.writeFileSync(f, JSON.stringify(d, null, 1) + "\n");
const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-"); };
const family = (id, ...forms) => ({
  id, name: forms[0], note: "", archives: [], notSame: [],
  members: forms.map((form) => ({ form, status: "lead", evidence: [{ kind: "note", what: "an invented form, for a test" }] })),
});

/* A scratch copy of the tools with small catalogues. With `remote`, the tools publish to a bare repository beside it. */
function scratch(t, { remote = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "name-tools-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const work = path.join(dir, "work"), bare = path.join(dir, "main.git");
  fs.mkdirSync(path.join(work, "scripts"), { recursive: true });
  fs.mkdirSync(path.join(work, "data"));
  for (const f of TOOLS) {
    let src = fs.readFileSync(path.join(repo, "scripts", f), "utf8");
    if (remote && f === "surname_variants.py") {
      const line = /^REPO_URL = .*$/m;
      assert.match(src, line);
      src = src.replace(line, `REPO_URL = ${JSON.stringify(pathToFileURL(bare).href)}`);
    }
    fs.writeFileSync(path.join(work, "scripts", f), src);
  }
  for (const label of ["surname-families", "given-name-families"]) {
    writeJson(path.join(work, "data", `${label}.json`), { note: "test", licence: "test", statuses: {}, families: [], built: today(), counts: {} });
  }
  writeJson(path.join(work, "data", "place-names.json"), { note: "test", licence: "test", statuses: {}, kinds: {}, places: [] });
  writeJson(path.join(work, "data", "places.json"), { places: [{ id: "qxz-town", name: "Qxztown", country: "HR" }] });
  writeJson(path.join(work, "data", "countries.json"), { countries: { HR: {} } });
  const args = (tool, a) => [path.join(work, "scripts", tool), ...a];
  const run = (tool, ...a) => {
    const p = spawnSync("python3", args(tool, a), { cwd: work, env: ENV, encoding: "utf8" });
    return { code: p.status, out: p.stdout + p.stderr };
  };
  const start = (tool, ...a) => new Promise((done) => {
    const p = spawn("python3", args(tool, a), { cwd: work, env: ENV });
    let out = "";
    p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (out += d));
    p.on("close", (code) => done({ code, out }));
  });
  const cat = (label) => path.join(work, "data", `${label}.json`);
  const git = (cwd, ...a) => execFileSync("git", a, { cwd, env: ENV, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const seed = () => {
    fs.cpSync(path.join(work, "data"), path.join(dir, "seed", "data"), { recursive: true });
    git(path.join(dir, "seed"), "init", "--quiet", "--initial-branch=main");
    git(path.join(dir, "seed"), "add", "data");
    git(path.join(dir, "seed"), "commit", "--quiet", "-m", "start");
    git(dir, "clone", "--quiet", "--bare", path.join(dir, "seed"), bare);
  };
  const onMain = (label) => JSON.parse(git(bare, "show", `main:data/${label}.json`));
  /* Another session's push lands between our clone and our push: the first push is answered by moving main and refusing. */
  const moveMainOnFirstPush = (label, families) => {
    const next = path.join(dir, "next.json");
    writeJson(next, { ...onMain(label), families });
    fs.writeFileSync(path.join(bare, "hooks", "pre-receive"), `#!/bin/sh
[ -e "${dir}/moved" ] && exit 0
touch "${dir}/moved"
unset $(git rev-parse --local-env-vars) GIT_QUARANTINE_PATH
git clone --quiet "${bare}" "${dir}/other" && cp "${next}" "${dir}/other/data/${label}.json" &&
  git -C "${dir}/other" commit --quiet -am other && git -C "${dir}/other" push --quiet origin HEAD:main
exit 1
`, { mode: 0o755 });
  };
  return { dir, work, bare, run, start, cat, seed, onMain, moveMainOnFirstPush };
}

const add = (form, fam, extra = []) => ["add", form, "--family", fam, "--status", "lead", "--kind", "note", "--what", "an invented form, for a test", ...extra];

for (const [tool, label] of [["surname_variants.py", "surname-families"], ["given_name_variants.py", "given-name-families"]]) {
  test(`${tool}: adds running at the same moment all keep their form`, async (t) => {
    const s = scratch(t);
    const forms = Array.from({ length: 24 }, (_, i) => "Qxzform" + String.fromCharCode(97 + i));
    const done = await Promise.all(forms.map((f, i) => s.start(tool, ...add(f, `qxz${i}`, ["--new", "--headline", f]))));
    assert.deepEqual(done.filter((d) => d.code !== 0).map((d) => d.out), []);
    assert.deepEqual(read(s.cat(label)).families.map((f) => f.name).sort(), forms);
    assert.deepEqual(fs.readdirSync(path.join(s.work, "data")).filter((f) => /tmp|lock/.test(f)), [], "no temporary or lock file is left");
  });
}

test("place_names.py: adds running at the same moment all keep their name", async (t) => {
  const s = scratch(t);
  const names = Array.from({ length: 24 }, (_, i) => "Qxzold" + String.fromCharCode(97 + i));
  const done = await Promise.all(names.map((n) => s.start("place_names.py", "add", n, "--place", "qxz-town", "--kind", "historic", "--source", "Test|https://example.org/x")));
  assert.deepEqual(done.filter((d) => d.code !== 0).map((d) => d.out), []);
  assert.deepEqual(read(s.cat("place-names")).places[0].names.map((n) => n.name).sort(), names);
});

test("publish: when main moves during the push, the merge is checked again and both sessions' forms arrive", (t) => {
  const s = scratch(t, { remote: true });
  writeJson(s.cat("surname-families"), { ...read(s.cat("surname-families")), families: [family("qxzone", "Qxzone")] });
  s.seed();
  assert.equal(s.run("surname_variants.py", ...add("Qxzoneski", "qxzone")).code, 0);
  s.moveMainOnFirstPush("surname-families", [family("qxzone", "Qxzone"), family("qxztwo", "Qxztwo")]);
  const p = s.run("surname_variants.py", "publish");
  assert.equal(p.code, 0, p.out);
  assert.match(p.out, /published to main/);
  const forms = (c) => c.families.flatMap((f) => f.members.map((m) => m.form)).sort();
  assert.deepEqual(forms(s.onMain("surname-families")), ["Qxzone", "Qxzoneski", "Qxztwo"]);
  assert.deepEqual(forms(read(s.cat("surname-families"))), ["Qxzone", "Qxzoneski", "Qxztwo"], "the local copy gets the other session's form");
});

test("publish: nothing is pushed when the merge with a moved main does not pass", (t) => {
  const s = scratch(t, { remote: true });
  writeJson(s.cat("surname-families"), { ...read(s.cat("surname-families")), families: [family("qxzone", "Qxzone")] });
  s.seed();
  assert.equal(s.run("surname_variants.py", ...add("Qxzshared", "qxzone")).code, 0);
  /* the other session has meanwhile put the same form in another family: one form cannot belong to two */
  s.moveMainOnFirstPush("surname-families", [family("qxzone", "Qxzone"), family("qxztwo", "Qxztwo", "Qxzshared")]);
  const p = s.run("surname_variants.py", "publish");
  assert.notEqual(p.code, 0, p.out);
  assert.match(p.out, /does not pass/);
  assert.doesNotMatch(p.out, /published to main/);
  const main = s.onMain("surname-families");
  assert.deepEqual(main.families.find((f) => f.id === "qxzone").members.map((m) => m.form), ["Qxzone"]);
});

test("publish: a country the build would refuse is refused before the push", (t) => {
  const s = scratch(t, { remote: true });
  s.seed();
  assert.equal(s.run("surname_variants.py", ...add("Qxzthree", "qxzthree", ["--new", "--headline", "Qxzthree", "--where", "ZZ"])).code, 0);
  const p = s.run("surname_variants.py", "publish");
  assert.notEqual(p.code, 0, p.out);
  assert.match(p.out, /not a known code/);
  assert.deepEqual(s.onMain("surname-families").families, []);
});

test("place_names.py publish: a first name reaches main, and a second publish has nothing to do", (t) => {
  const s = scratch(t, { remote: true });
  s.seed();
  assert.equal(s.run("place_names.py", "add", "Qxzoldtown", "--place", "qxz-town", "--kind", "historic", "--source", "Test|https://example.org/x").code, 0);
  const p = s.run("place_names.py", "publish");
  assert.equal(p.code, 0, p.out);
  assert.deepEqual(s.onMain("place-names").places[0].names.map((n) => n.name), ["Qxzoldtown"]);
  assert.match(s.run("place_names.py", "publish").out, /nothing to publish/);
});

test("given names: evidence that reads like a person is refused when it is added, not only by the build", (t) => {
  const s = scratch(t);
  const p = s.run("given_name_variants.py", "add", "Qxzgiven", "--family", "qxzgiven", "--new", "--status", "lead", "--kind", "note",
    "--what", "born 1961, as his certificate writes it");
  assert.notEqual(p.code, 0, p.out);
  assert.match(p.out, /reads like a person/);
  assert.deepEqual(read(s.cat("given-name-families")).families, []);
});

test("a capital Đ, Ł or Ø is found from its plain spelling, and a copied apostrophe or dash is not a new spelling", (t) => {
  const s = scratch(t);
  for (const [form, plain] of [["Đqxzuro", "Dqxzuro"], ["Łqxzan", "Lqxzan"], ["Øqxzen", "Oqxzen"]]) {
    const id = plain.toLowerCase();
    assert.equal(s.run("surname_variants.py", ...add(form, id, ["--new", "--headline", form])).code, 0);
    assert.match(s.run("surname_variants.py", "terms", plain).out, new RegExp(`\\(${id}\\)`));
  }
  assert.equal(s.run("surname_variants.py", ...add("Qxz'Ar-vo", "qxzarvo", ["--new", "--headline", "Qxz'Ar-vo"])).code, 0);
  for (const typed of ["Qxz‘Ar‑vo", "QxzʼAr–vo", "Qxz`Ar—vo", "Qxz´Ar vo", "QxzArvo"]) {
    assert.equal(s.run("surname_variants.py", ...add(typed, "qxzarvo")).code, 0);
  }
  assert.equal(read(s.cat("surname-families")).families.find((f) => f.id === "qxzarvo").members.length, 1);
});

/* ------------------------------------------------------------------ the copies of the two keys */
const NAMES = ["Đqxzurić", "ĐQXZURIĆ", "đqxzurić", "Łqxzowski", "Øqxzgaard", "QXZSKJÆR", "Qxzœvre", "Qxzstrauß", "QXZSTRAẞE",
  "Qxzıldız", "QXZİLDİZ", "Qxz'Arcy", "Qxz’Arcy", "Qxz‘Arcy", "QxzʼArcy", "Qxz`Arcy", "Qxz´Arcy", "Qxz＇Arcy",
  "Qxz‛Arcy", "Qxz-Vork", "Qxz‐Vork", "Qxz‑Vork", "Qxz–Vork", "Qxz—Vork", "Qxz−Vork", "Qxz－Vork",
  "Qxz­Vork", "Qxz Vork", "Qxz Vork", "De Qxzmarro", "Qxzleña", "Qxzleña", "Qxzdifʹ", "Qxz′a", ""];

function python(names) {
  const code = "import json,sys; sys.path.insert(0, sys.argv[1]); import surname_variants as sv; " +
    "print(json.dumps([[sv.form_key(n), sv.search_key(n)] for n in json.loads(sys.argv[2])]))";
  return JSON.parse(execFileSync("python3", ["-c", code, path.join(repo, "scripts"), JSON.stringify(names)], { env: ENV, encoding: "utf8" }));
}

/* The text of one function in a page or script, turned back into a function (type notes taken off). */
function copy(file, pattern) {
  const m = fs.readFileSync(path.join(here, "..", file), "utf8").match(pattern);
  assert.ok(m, `${file}: ${pattern} not found`);
  const js = m[0].replace(/export /, "").replace(/\(([sc]): string\)/g, "($1)").replace(/\[c as "đ"\]/, "[c]");
  return new Function(`${js}\nreturn ${js.match(/(?:const|function) (\w+)/)[1]};`)();
}
const ARROW = (name) => new RegExp(`(?:export )?const ${name} = [\\s\\S]*?\\.replace\\([^\\n]*\\/g, ""\\);`);
const LINE = (name) => new RegExp(`function ${name}\\(s\\) \\{.*\\}`);
const FORM = [["src/lib/surname-families.js", ARROW("formKey")], ["src/components/SayYourSurname.astro", ARROW("formKey")],
  ["src/components/SayYourFullName.astro", ARROW("formKey")], ["src/components/RecordMap.astro", LINE("ncKey")], ["public/js/case-atlas.js", LINE("formKey")]];
const SEARCH = [["src/lib/surname-families.js", ARROW("searchKey")], ["src/components/SayYourSurname.astro", ARROW("searchKey")],
  ["src/components/SayYourFullName.astro", ARROW("searchKey")], ["src/components/RecordMap.astro", LINE("ncLoose")]];

test("every copy of the two matching keys gives the tool's answers", () => {
  const py = python(NAMES);
  for (const [i, list] of [[0, FORM], [1, SEARCH]]) {
    for (const [file, pattern] of list) {
      const fn = copy(file, pattern);
      assert.deepEqual(NAMES.map((n) => fn(n)), py.map((k) => k[i]), `${file} ${i ? "search" : "form"} key`);
    }
  }
});
