/* A GEDCOM that says «1 CHAR ANSEL» keeps its č, š, ž and the rest (28 Dec 2026, roadmap 0.9): the accent byte comes BEFORE its letter. */
import test from "node:test";
import assert from "node:assert/strict";
import { decodeBytes, decodeAnsel } from "../public/roots/js/gedcom.js";

const bytes = (parts) => Uint8Array.from(parts.flatMap((p) => typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p));
const ged = (...body) => bytes(["0 HEAD\r\n1 CHAR ANSEL\r\n0 @I1@ INDI\r\n", ...body, "\r\n0 TRLR\r\n"]);

test("the caron, acute, cedilla and the Polish stroke come out as the letters they are", () => {
  const t = decodeAnsel(bytes([[0xE9], "c", [0xE9], "s", [0xE9], "z", " ", [0xE2], "e", " ", [0xF0], "c", " ", [0xA1], [0xE2], "o", "d", [0xE2], "z"])).text;
  assert.equal(t, "čšž é ç Łódź");
});

test("a file that says ANSEL is read as ANSEL: a Slavic surname survives", () => {
  const f = ged("1 NAME Ivan /Bla", [0xE9], "z", "evi", [0xE2], "c/");
  const { text, rep } = decodeBytes(f);
  assert.match(text, /NAME Ivan \/Blažević\//, text);
  assert.equal(rep.used, "ansel");
  assert.equal(rep.declared, "ANSEL");
});

test("a file that says ANSEL but is really Windows-1252 (an «é» inside a word) is still read as Windows-1252", () => {
  const f = ged("1 NAME Ren", [0xE9], "e /Caf", [0xE9], "/\r\n1 NOTE Zo", [0xEB], " and Andr", [0xE9], " Jos", [0xE9], " Fran", [0xE7], "ois");
  const { text, rep } = decodeBytes(f);
  assert.equal(rep.used, "windows-1252");
  assert.match(text, /Renée/);
});

test("a UTF-8 file and an ASCII-only ANSEL file are untouched", () => {
  assert.equal(decodeBytes(new TextEncoder().encode("0 HEAD\n1 CHAR UTF-8\n0 @I1@ INDI\n1 NAME Ivan /Blažević/\n0 TRLR\n")).text.includes("Blažević"), true);
  const a = decodeBytes(ged("1 NAME John /Smith/"));
  assert.equal(a.rep.used, "ansel"); assert.match(a.text, /NAME John \/Smith\//);
});
