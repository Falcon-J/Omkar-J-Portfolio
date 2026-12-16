// Run: npm run test:analytics  (Node 22+, no extra packages)
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  HLL_ERROR, emptySnapshot, gMerge, gValue, hllAdd, hllCount, hllEncode, hllMerge, hllNew, mergeSegment, prune,
} from "../lib/analytics/crdt.ts";

const h = s => createHash("sha256").update(String(s)).digest();
const hllOf = (from, to) => { const r = hllNew(); for (let i = from; i < to; i++) hllAdd(r, h(i)); return r; };
const seg = (inst, seq, day, n, views) => ({ v: 1, inst, seq, at: 0, days: { [day]: { hll: hllEncode(hllOf(0, n)), c: { views } } } });

test("HyperLogLog stays within 3 standard errors at 100k items", () => {
  const n = 100_000, est = hllCount(hllOf(0, n));
  assert.ok(Math.abs(est - n) / n < 3 * HLL_ERROR, `estimate ${est}`);
});

test("HyperLogLog is exact enough for small counts", () => {
  assert.equal(hllCount(hllNew()), 0);
  const est = hllCount(hllOf(0, 50));
  assert.ok(Math.abs(est - 50) <= 2, `estimate ${est}`);
});

test("HyperLogLog merge counts the union, not the sum", () => {
  const a = hllOf(0, 20_000), b = hllOf(10_000, 30_000), est = hllCount(hllMerge(a, b));
  assert.ok(Math.abs(est - 30_000) / 30_000 < 3 * HLL_ERROR, `estimate ${est}`);
});

test("merges are commutative, associative and idempotent", () => {
  const a = { x: 3, y: 1 }, b = { x: 1, z: 4 }, c = { y: 7 };
  assert.deepEqual(gMerge(a, b), gMerge(b, a));
  assert.deepEqual(gMerge(gMerge(a, b), c), gMerge(a, gMerge(b, c)));
  assert.deepEqual(gMerge(a, a), a);
  const p = hllOf(0, 500), q = hllOf(300, 900);
  assert.deepEqual(hllMerge(p, q), hllMerge(q, p));
  assert.deepEqual(hllMerge(p, p), p);
});

test("a duplicate or older segment changes nothing", () => {
  const s1 = seg("a", 1, "2026-12-16", 10, 5), s2 = seg("a", 2, "2026-12-16", 20, 9);
  const once = mergeSegment(mergeSegment(emptySnapshot(), s1), s2);
  const messy = [s2, s1, s2, s1].reduce(mergeSegment, emptySnapshot());
  assert.deepEqual(messy.days, once.days);
  assert.equal(gValue(once.days["2026-12-16"].c.views), 9); // cumulative: the later segment wins, not 5 + 9
});

test("segments from different instances add up, in any order", () => {
  const segs = [seg("a", 1, "2026-12-16", 10, 5), seg("b", 3, "2026-12-16", 10, 7), seg("c", 2, "2026-12-15", 5, 2)];
  const fwd = segs.reduce(mergeSegment, emptySnapshot()), rev = [...segs].reverse().reduce(mergeSegment, emptySnapshot());
  assert.deepEqual(fwd.days, rev.days);
  assert.equal(gValue(fwd.days["2026-12-16"].c.views), 12);
});

test("prune drops old days and idle instances", () => {
  const now = Date.parse("2026-12-16T12:00:00Z");
  let s = mergeSegment(emptySnapshot(), { ...seg("a", 1, "2026-08-01", 1, 1), at: now - 8 * 864e5 });
  s = mergeSegment(s, { ...seg("b", 1, "2026-12-16", 1, 1), at: now });
  const p = prune(s, now);
  assert.deepEqual(Object.keys(p.days), ["2026-12-16"]);
  assert.deepEqual(Object.keys(p.seen), ["b"]);
});
