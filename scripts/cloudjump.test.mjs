// Run: npm run test:cloudjump  (Node 22+, no extra packages)
import { test } from "node:test";
import assert from "node:assert/strict";
import { check, parseBoard, rude, tidyName } from "../lib/cloudjump.ts";

const run = n => ({ n, h: 100, tr: 5, gd: 1, ms: 60_000 });

test("names up to 12 letters, numbers and single spaces save", () => {
  for (const [typed, saved] of [["abc", "ABC"], ["Falcon", "FALCON"], ["  stella   cat ", "STELLA CAT"], ["player 2", "PLAYER 2"], ["ABCDEFGHIJKL", "ABCDEFGHIJKL"]]) {
    const c = check(run(typed));
    assert.ok("run" in c, `${typed}: ${JSON.stringify(c)}`);
    assert.equal(c.run.n, saved);
  }
});

test("too long, empty, digits only and symbols are refused", () => {
  for (const n of ["ABCDEFGHIJKLM", "", "   ", "1234", "!!!"]) assert.ok("error" in check(run(n)), n);
  assert.equal(tidyName("a!b@c"), "ABC");
});

test("rude names are refused, innocent ones that contain short words are not", () => {
  for (const n of ["FCK", "BIG FUCK", "SH1T HEAD", "B1TCH", "ASS"]) assert.ok(rude(n), n);
  for (const n of ["CLASSIC", "BASS PLAYER", "TITAN", "ASSEMBLE", "PASSWORD"]) assert.ok(!rude(n), n);
});

test("old 3-letter boards still load, bad rows are dropped", () => {
  const b = parseBoard([{ n: "OMK", s: 10, at: 1 }, { n: "LONG NAME 12", s: 20, at: 2 }, { n: "<script>", s: 30, at: 3 }, { n: "ABCDEFGHIJKLMN", s: 40, at: 4 }]);
  assert.deepEqual(b.map(e => e.n), ["LONG NAME 12", "OMK"]);
});
