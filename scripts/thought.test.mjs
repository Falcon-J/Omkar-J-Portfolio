import { test } from "node:test";
import assert from "node:assert/strict";
import { checkGift, checkReaction, latestPerReader, parseGift, parseReactionPath, pingText, reactionPath, recentTally } from "../lib/thought.ts";
import { isSig, parseCard, parseCardPath } from "../lib/paw-card.ts";

const T = "2026-12-17";

test("reactions: valid ones pass, anything else is refused", () => {
  assert.deepEqual(checkReaction({ date: T, rid: "a1b2c3d4", r: "agree" }, T), { date: T, rid: "a1b2c3d4", r: "agree", reason: null });
  assert.deepEqual(checkReaction({ date: T, rid: "a1b2c3d4", r: "push", reason: 2 }, T)?.reason, 2);
  assert.equal(checkReaction({ date: T, rid: "a1b2c3d4", r: "agree", reason: 1 }, T)?.reason, null); // reasons only go with push back
  for (const bad of [
    { date: "2026-12-18", rid: "a1b2c3d4", r: "agree" }, // future
    { date: T, rid: "A1B2C3D4", r: "agree" },
    { date: T, rid: "a1b2", r: "agree" },
    { date: T, rid: "a1b2c3d4", r: "love" },
    { date: T, rid: "a1b2c3d4", r: "push", reason: 3 },
    { date: T, rid: "a1b2c3d4", r: "push", reason: "x" },
    null,
  ]) assert.equal(checkReaction(bad, T), null);
});

test("reaction paths round-trip and reject junk", () => {
  const x = { date: T, rid: "a1b2c3d4", r: "push", reason: 1 };
  const p = reactionPath(x);
  assert.equal(p, "tod/r/2026-12-17/a1b2c3d4-p-1.json");
  assert.deepEqual(parseReactionPath(p, 5), { ...x, at: 5 });
  assert.deepEqual(parseReactionPath(reactionPath({ ...x, r: "agree", reason: null }), 1)?.r, "agree");
  assert.equal(parseReactionPath("tod/r/2026-12-17/a1b2c3d4-p-7.json", 1), null);
  assert.equal(parseReactionPath("tod/r/../x.json", 1), null);
});

test("a reader who changes their mind counts once, newest first", () => {
  const rows = latestPerReader([
    { date: T, rid: "aaaaaaaa", r: "agree", reason: null, at: 1 },
    { date: T, rid: "aaaaaaaa", r: "push", reason: 0, at: 3 },
    { date: T, rid: "bbbbbbbb", r: "agree", reason: null, at: 2 },
  ]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].rid, "aaaaaaaa");
  assert.equal(rows[0].r, "push");
});

test("gifts: three kinds only, for a real reader", () => {
  assert.deepEqual(checkGift({ rid: "a1b2c3d4", g: 0, date: T }, T)?.gift, { g: 0, date: T, at: 0 });
  assert.equal(checkGift({ rid: "a1b2c3d4", g: 2, date: T }, T), null, "a pick needs a link");
  assert.deepEqual(checkGift({ rid: "a1b2c3d4", g: 2, date: T, url: "https://ex.com/a", title: " A read " }, T)?.gift,
    { g: 2, date: T, at: 0, url: "https://ex.com/a", title: "A read" });
  assert.equal(checkGift({ rid: "a1b2c3d4", g: 2, date: T, url: "javascript:alert(1)" }, T), null);
  assert.equal(checkGift({ rid: "a1b2c3d4", g: 2, date: T, url: "http://ex.com" }, T), null);
  assert.equal(checkGift({ rid: "a1b2c3d4", g: 1, date: T }, T), null, "behind the thought needs a note");
  assert.equal(checkGift({ rid: "a1b2c3d4", g: 1, date: T, note: "x".repeat(401) }, T), null);
  assert.deepEqual(checkGift({ rid: "a1b2c3d4", g: 1, date: T, note: "  why I wrote it  " }, T)?.gift.note, "why I wrote it");
  assert.equal(checkGift({ rid: "a1b2c3d4", g: 3, date: T }, T), null);
  assert.equal(checkGift({ rid: "nope", g: 0, date: T }, T), null);
  assert.deepEqual(parseGift({ g: 1, date: T, at: 9 }), { g: 1, date: T, at: 9 });
  assert.equal(parseGift({ g: 1, date: T }), null);
  assert.deepEqual(parseGift({ g: 1, date: T, at: 9, note: "n" }), { g: 1, date: T, at: 9, note: "n" });
  assert.deepEqual(parseGift({ g: 2, date: T, at: 9, url: "javascript:x" }), { g: 2, date: T, at: 9 });
});

test("ping text reads naturally and rolls up reasons", () => {
  assert.equal(pingText({ agree: 1, push: 0, reasons: [] }).title, "Someone agreed with your thought");
  assert.equal(pingText({ agree: 0, push: 1, reasons: [] }).title, "Someone pushed back on your thought");
  const t = pingText({ agree: 2, push: 2, reasons: [2, 2] });
  assert.equal(t.title, "4 people reacted to your thought");
  assert.equal(t.body, '2 agree · 2 pushed back: "show me an example". Tap to send a gift.');
});

test("pings: every reaction pings, summing up only the last half hour", () => {
  const now = 10_000_000;
  const { keep, tally } = recentTally([
    { r: "agree", reason: null, at: now - 31 * 60_000 }, // too old, dropped
    { r: "push", reason: 0, at: now - 5 * 60_000 },
    { r: "agree", reason: null, at: now },
  ], now);
  assert.equal(keep.length, 2);
  assert.deepEqual(tally, { agree: 1, push: 1, reasons: [0] });
  assert.equal(pingText(tally).title, "2 people reacted to your thought");
});

test("paw card: a signature is a small drawing and nothing else", () => {
  const sig = "0".repeat(431) + "8";
  assert.ok(isSig(sig));
  for (const bad of ["0".repeat(432), "f".repeat(432), sig + "0", sig.slice(1), "g".repeat(432), sig.toUpperCase().replace("8", "A"), sig + "\n", 5, null, [sig]]) assert.equal(isSig(bad), false);
  assert.deepEqual(parseCard({ at: 5 }, { at: 9, sig }), { at: 5, sig, signedAt: 9 });
  assert.deepEqual(parseCard({ at: 5 }, { at: 9, sig: "<svg>" }), { at: 5 });
  assert.equal(parseCard(null, { at: 9, sig }), null, "no card, no signature");
  assert.deepEqual(parseCardPath("tod/s/a1b2c3d4.json"), { rid: "a1b2c3d4", signed: true });
  assert.deepEqual(parseCardPath("tod/p/a1b2c3d4.json"), { rid: "a1b2c3d4", signed: false });
  for (const bad of ["tod/g/a1b2c3d4.json", "tod/p/A1B2C3D4.json", "tod/p/a1b2c3d4-x.json"]) assert.equal(parseCardPath(bad), null);
});
