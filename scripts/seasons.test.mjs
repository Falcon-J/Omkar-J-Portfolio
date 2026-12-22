// Seasons: the schedule picker (public/stella/seasons-data.js) and the /me save checks (lib/seasons.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { PIECES, checkConfig, checkSeason, parseStored } from "../lib/seasons.ts";

const ctx = { window: {}, Date };
vm.runInNewContext(readFileSync(new URL("../public/stella/seasons-data.js", import.meta.url), "utf8"), ctx);
const D = ctx.window.SeasonDays;

test("page and server agree on the piece library", () => {
  for (const k of ["sky", "stella", "patio"]) assert.deepEqual([...D.PIECES[k]], [...PIECES[k]]);
});

test("every built-in season passes the server's checks", () => {
  for (const s of D.DEFAULTS) assert.ok(checkSeason(JSON.parse(JSON.stringify(s))), s.id);
  assert.ok(checkConfig({ on: true, seasons: JSON.parse(JSON.stringify(D.DEFAULTS)) }));
});

test("picks by India date, and every-year windows repeat and wrap the new year", () => {
  assert.equal(D.pick(D.DEFAULTS, "2026-12-22").id, "christmas");
  assert.equal(D.pick(D.DEFAULTS, "2026-12-27"), null);
  assert.equal(D.pick(D.DEFAULTS, "2026-12-31").id, "newyear");
  assert.equal(D.pick(D.DEFAULTS, "2027-01-01").id, "newyear");
  assert.equal(D.pick(D.DEFAULTS, "2027-01-02"), null);
  assert.equal(D.pick(D.DEFAULTS, "2028-08-15").id, "independence");
  assert.equal(D.pick(D.DEFAULTS, "2027-10-29").id, "diwali");
  // 23:30 UTC on 21 Dec is already 22 Dec in India
  assert.equal(D.today(Date.parse("2026-12-21T23:30:00Z")), "2026-12-22");
});

test("an overlap goes to the window that started later", () => {
  const list = [{ id: "a", from: "2027-09-04", to: "2027-09-14" }, { id: "b", from: "2027-09-11", to: "2027-09-12" }];
  assert.equal(D.pick(list, "2027-09-10").id, "a");
  assert.equal(D.pick(list, "2027-09-11").id, "b");
  assert.equal(D.pick(list, "2027-09-13").id, "a");
});

test("next season and the built-in list has no unknown pieces", () => {
  assert.equal(D.next(D.DEFAULTS, "2026-12-22").season.id, "newyear");
  assert.equal(D.next(D.DEFAULTS, "2027-01-02").from, "2027-01-13");
});

test("rejects what /me should never save", () => {
  const ok = { id: "x", name: "X", from: "2027-01-01", to: "2027-01-02", sky: "snow", stella: "none", patio: "none", greet: "" };
  assert.ok(checkSeason(ok));
  assert.equal(checkSeason({ ...ok, sky: "<script>" }), null);
  assert.equal(checkSeason({ ...ok, from: "2027-01-05" }), null);       // ends before it starts
  assert.equal(checkSeason({ ...ok, to: "2027-03-30" }), null);         // longer than a month
  assert.equal(checkSeason({ ...ok, from: "2027-02-30", to: "2027-03-01" }), null);
  assert.equal(checkSeason({ ...ok, from: "12-31", to: "2027-01-01" }), null); // mixed kinds
  assert.equal(checkSeason({ ...ok, name: "x".repeat(41) }), null);
  assert.equal(checkSeason({ ...ok, id: "Bad Id" }), null);
  assert.deepEqual(checkSeason({ ...ok, greet: "hi <b>there</b>" }).greet, "hi bthere/b");
  assert.ok(checkSeason({ ...ok, from: "", to: "" }));                  // a row with no date yet
  assert.equal(checkConfig({ on: true, seasons: [ok, ok] }), null);     // repeated id
  assert.equal(checkConfig({ seasons: [] }), null);
  assert.deepEqual(checkConfig({ on: false, seasons: null }), { on: false, seasons: null });
  assert.deepEqual(parseStored("junk"), { on: true, seasons: null });
});

test("every built-in season shows on the first screen, and only sister festivals look alike", () => {
  const seen = {};
  for (const s of D.DEFAULTS) {
    assert.ok(s.sky !== "none" || s.stella !== "none", s.id + " shows nothing until the patio");
    (seen[[s.sky, s.stella, s.patio]] ||= []).push(s.id);
  }
  assert.deepEqual(Object.values(seen).filter(v => v.length > 1).map(v => v.join()).sort(), ["eid-fitr,eid-adha", "republic,independence"].sort());
});
