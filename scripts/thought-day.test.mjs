// Thought of the day picker (public/stella/thought-day.js): every day has a thought, the same for everyone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ctx = { window: {}, Date };
vm.runInNewContext(readFileSync(new URL("../public/stella/thought-day.js", import.meta.url), "utf8"), ctx);
const { forDate, recent, POOL_START } = ctx.window.ThoughtDay;
const real = JSON.parse(readFileSync(new URL("../public/stella/thoughts.json", import.meta.url), "utf8"));

const list = [{ date: "2026-12-17", text: "dated" }, { text: "p0" }, { text: "p1" }, { text: "p2" }, { date: "2026-12-20", text: "christmas-ish" }];

test("a dated thought wins on its day", () => {
  assert.equal(forDate(list, "2026-12-17").text, "dated");
  assert.equal(forDate(list, "2026-12-20").text, "christmas-ish");
});

test("the pool fills the other days, in order from the start, and loops", () => {
  assert.equal(POOL_START, "2026-12-18");
  assert.deepEqual(["2026-12-18", "2026-12-19", "2026-12-21", "2026-12-22"].map(d => forDate(list, d).text), ["p0", "p1", "p0", "p1"]);
  assert.equal(forDate(list, "2026-12-19").date, "2026-12-19");
});

test("adding to the end of the pool keeps past days the same until it loops", () => {
  const more = [...list, { text: "p3" }];
  for (const d of ["2026-12-18", "2026-12-19", "2026-12-20"]) assert.equal(forDate(more, d).text, forDate(list, d).text);
});

test("no pool: the newest dated thought, as before", () => {
  const old = [{ date: "2026-12-10", text: "a" }, { date: "2026-12-15", text: "b" }];
  assert.equal(forDate(old, "2026-12-18").text, "b");
  assert.equal(forDate(old, "2026-12-01"), null);
  assert.equal(forDate([], "2026-12-18"), null);
});

test("recent gives one per date, newest first", () => {
  const r = recent(list, "2026-12-20", 5);
  assert.deepEqual([...r].map(x => x.date), ["2026-12-20", "2026-12-19", "2026-12-18", "2026-12-17"]);
});

test("the real file has a thought for every day of the next year, none repeated within the pool's length", () => {
  const pool = real.filter(x => !x.date).length;
  assert.ok(pool >= 30, "pool has a month of thoughts");
  const day = d => new Date(Date.parse(POOL_START + "T00:00:00Z") + d * 864e5).toISOString().slice(0, 10);
  const texts = Array.from({ length: 366 }, (_, i) => forDate(real, day(i))?.text);
  assert.ok(texts.every(Boolean));
  assert.equal(new Set(texts.slice(0, pool)).size, pool);
  for (const x of real) assert.ok(typeof x.text === "string" && x.text.length <= 160, "short enough for the card: " + x.text);
});
