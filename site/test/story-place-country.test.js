/* A PLAIN PLACE IS READ IN THE RIGHT COUNTRY. The story-fuzz scoreboard found, in about one story in six, a plain place read in the wrong country: «left Senj for America» drew a
   card called America in Italy, «born in Leeds ... moved to Canada» put Leeds in Ontario, «born in Sheffield ... moved to Australia» put it in Tasmania, a husband called Henry
   put Leeds in the US (Henry is a US town, and it voted), and «Mia madre è nata a Genova» was a village in Guatemala. Three rules, each pinned here with invented people:
   (1) a country's name or nickname is the country, before any town of that name; (2) among same-named places the best documented one is read, unless the story qualifies
   another («Leeds, Canada», «Hamilton, Ontario»), and what the neighbours say (a move to Australia, a death in Detroit) does not move a name to a tiny namesake;
   (3) a name that only a person's word makes into a US town does not vote. Qualified places keep their old readings (the controls at the end). Run against the built data in public/. */
import test from "node:test";
import assert from "node:assert/strict";
import * as h from "./plan/harness.mjs";

const cards = async (text) => {
  const { g } = await h.read(text);
  return [].concat((g.facts.route || []).map((x) => x.info), ...(g.facts.kin || []).map((k) => (k.stops || []).map((s) => s.info))).filter(Boolean).map((c) => c.name + "/" + c.cc);
};
const has = (list, x) => assert.ok(list.includes(x), `${x} is among ${JSON.stringify(list)}`);
const hasnt = (list, re) => assert.ok(!list.some((x) => re.test(x)), `nothing like ${re} in ${JSON.stringify(list)}`);

test("1 · America, the States, the US, USA and Holland are the countries, however the move is worded", async () => {
  has(await cards("My grandfather Tomas Brandvik left Senj for America."), "United States of America/US");
  has(await cards("My grandfather Tomas Brandvik moved to America in 1920."), "United States of America/US");
  has(await cards("My grandfather Tomas Brandvik emigrated to the States in 1920."), "United States of America/US");
  has(await cards("My grandfather Tomas Brandvik went to the US in 1920."), "United States of America/US");
  has(await cards("My grandfather Tomas Brandvik went to USA in 1920."), "United States of America/US");
  const holland = await cards("My grandfather Tomas Brandvik went to Holland in 1930.");
  has(holland, "Netherlands/NL");
  hasnt(holland, /^Holland/);
  hasnt(await cards("My grandfather Tomas Brandvik left Senj for America."), /^America\//);
});

test("2 · England and Scotland stay the countries", async () => {
  has(await cards("My grandmother Rosa Tessaro came from England to Canada."), "England/GB");
  has(await cards("My grandfather Tomas Brandvik was born in Scotland."), "Scotland/GB");
});

test("3 · a name that is a city and a village elsewhere is the city when nothing qualifies the village", async () => {
  has(await cards("My grandfather was born in Leeds."), "Leeds/GB");
  has(await cards("My grandfather was born in Sheffield."), "Sheffield/GB");
  has(await cards("My grandfather was born in Winnipeg."), "Winnipeg/CA");
});

test("4 · a country the story names as a place to go is not where the place of birth is: Leeds and Sheffield stay in England", async () => {
  const leeds = await cards("My grandfather Tomas Brandvik was born in Leeds. He moved to Canada.");
  has(leeds, "Leeds/GB"); has(leeds, "Canada/CA");
  has(await cards("My grandmother Rosa Tessaro was born in Sheffield in 1919 and moved to Australia in 1944."), "Sheffield/GB");
  has(await cards("My grandfather was born in Sheffield and died in Sydney."), "Sheffield/GB");
  has(await cards("My grandfather was born in Liverpool and moved to Sydney."), "Liverpool/GB");
});

test("5 · the neighbours' places do not pull a city to a namesake: a death in Detroit, a move to Toronto", async () => {
  has(await cards("My grandfather was born in Munich and moved to Detroit."), "Munich/DE");
  has(await cards("My grandfather was born in Winnipeg and moved to Detroit."), "Winnipeg/CA");
  has(await cards("My grandmother Rosa Tessaro was born in Dubrovnik and moved to Toronto. She died in Brisbane."), "Toronto/CA");
});

test("6 · a given name that is also a US town is a person and votes for nothing: «my husband Henry was born in Leeds»", async () => {
  has(await cards("My husband Henry was born in Leeds."), "Leeds/GB");
});

test("7 · a place the writer qualified goes where the writer said", async () => {
  has(await cards("My grandfather was born in Leeds, Canada."), "Leeds/CA");
  has(await cards("My grandfather was born in Sheffield, Australia."), "Sheffield/AU");
  has(await cards("My grandfather was born in London, Ontario."), "London/CA");
  has(await cards("My grandfather was born in Leeds, England. He moved to Canada."), "Leeds/GB");
});

test("8 · controls: the qualified readings that were right before are unchanged", async () => {
  has(await cards("My grandfather was born in Hamilton, New Zealand."), "Hamilton/NZ");
  assert.ok((await cards("My grandfather was born in Hamilton, Ontario.")).some((x) => /^Hamilton.*\/CA$/.test(x)));
  has(await cards("My grandfather was born in Liverpool, New South Wales."), "Liverpool/AU");
  has(await cards("My grandfather was born in Paris, Texas."), "Paris/US");
  has(await cards("My grandfather was born in Paris."), "Paris/FR");
  has(await cards("My grandfather was born in Perth, Scotland."), "Perth/GB");
  has(await cards("My grandfather was born in Perth, Australia."), "Perth/AU");
  has(await cards("My grandfather was born in Brooklyn, Nova Scotia."), "Brooklyn/CA");
  has(await cards("My grandmother was born in Athens, Georgia."), "Athens/US");
  has(await cards("My grandmother was born in Georgia."), "Georgia/GE");
  has(await cards("My grandmother was born in Florence."), "Florence/IT");
  has(await cards("My grandmother was born in Genova, Guatemala."), "Génova/GT");
  has(await cards("My grandfather was born in Cork, Ireland."), "Cork/IE");
  has(await cards("My grandfather was born in Cork."), "Cork/IE");
  has(await cards("My grandfather was born in Warsaw, Indiana."), "Warsaw/US");
  has(await cards("My grandfather was born in Warsaw."), "Warsaw/PL");
  has(await cards("My grandfather was born in Springfield, Missouri."), "Springfield/US");
});

test("9 · Genova alone is the Italian city, in English or in Italian", async () => {
  has(await cards("My grandmother was born in Genova."), "Genoa/IT");
  has(await cards("Mia madre è nata a Genova."), "Genoa/IT");
});
