#!/usr/bin/env node
/* A research plan from a GEDCOM, run on your own machine. The file is read here and nothing is sent anywhere; the plan is written where you say.
     node scripts/gedcom-plan.mjs tree.ged                    # the plan as Markdown on screen
     node scripts/gedcom-plan.mjs tree.ged --md plan.md --json plan.json
     node scripts/gedcom-plan.mjs tree.ged --no-names         # counts instead of names (to share a plan without the people)
   It uses the same reader, the same Atlas files and the same rules as the Tree Canvas (site/public/roots/js). Needs the data the build writes into site/public/roots/data/.
   A plan names dead people only; living people are left out. Real GEDCOMs stay on your machine: never commit one, and never commit its plan. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), R = path.join(here, '../site/public/roots/');
const args = process.argv.slice(2), file = args.find(a => !a.startsWith('--') && !/^(--md|--json)$/.test(a) && fs.existsSync(a));
const opt = f => { const i = args.indexOf(f); return i > -1 ? args[i + 1] : null; };
if (!file) { console.error('usage: node scripts/gedcom-plan.mjs FILE.ged [--md out.md] [--json out.json] [--no-names]'); process.exit(2); }
if (!fs.existsSync(R + 'data/atlas.json')) { console.error('The Atlas data is missing. Run: python3 scripts/build-roots-data.py'); process.exit(2); }

const { Session } = await import(R + 'js/pipeline.js'), { planMarkdown } = await import(R + 'js/plan.js');
const PUB = path.join(R, '../');
const io = { json: async p => JSON.parse(fs.readFileSync(R + p, 'utf8')), published: async p => (fs.existsSync(PUB + p) ? JSON.parse(fs.readFileSync(PUB + p, 'utf8')) : null), flag: async id => fs.readFileSync(path.join(R, '../fl/', id + '.svg'), 'utf8') };
const s = new Session(io, () => {});
await s.load(new Uint8Array(fs.readFileSync(file)));
const plan = await s.plan({});
const md = planMarkdown(plan, { names: !args.includes('--no-names') });
if (args.includes('--no-names')) for (const g of [...plan.start, ...plan.later, ...plan.gaps]) for (const q of g.people) q.name = '';      // counts and ids only
if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify(plan, null, 1));
if (opt('--md')) fs.writeFileSync(opt('--md'), md); else process.stdout.write(md + '\n');
