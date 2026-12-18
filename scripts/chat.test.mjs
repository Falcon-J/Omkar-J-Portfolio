import { test } from "node:test";
import assert from "node:assert/strict";
import { CHAT_MS, MAX_LEN, MAX_OPEN, MAX_READER_MSGS, TYPING_MS, cleanText, endChat, markRead, markSeen, openChat, openRids, ownerSeenRecently, pingFor, read, send, setTyping, takeTranscript } from "../lib/chat.ts";

const mem = () => { const m = new Map(); return { m, get: async k => (m.has(k) ? structuredClone(m.get(k)) : null), set: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async k => { m.delete(k); } }; };
const A = "a1b2c3d4", B = "b2c3d4e5";

test("text: trimmed, control characters dropped, 200 characters max", () => {
  assert.equal(cleanText("  hi  "), "hi");
  assert.equal(cleanText("a\u0000b\u202ec"), "abc");
  assert.equal(cleanText("a\n\n\n\nb"), "a\n\nb");
  assert.equal(cleanText("x".repeat(MAX_LEN)), "x".repeat(MAX_LEN));
  assert.equal(cleanText("😀".repeat(MAX_LEN)), "😀".repeat(MAX_LEN)); // counted as characters, not UTF-16 units
  for (const bad of ["", "   ", "x".repeat(MAX_LEN + 1), 5, null, {}]) assert.equal(cleanText(bad), null);
});

test("no chat until Omkar opens one; then 10 minutes of back and forth", async () => {
  const s = mem(), t0 = 1_000_000;
  assert.equal(await read(s, A, t0), null);
  assert.deepEqual(await send(s, "v", A, "hi", t0), { ok: false, why: "none" });
  assert.equal((await openChat(s, A, t0)).ok, true);
  assert.equal((await send(s, "o", A, "hey there", t0 + 10)).ok, true);
  assert.equal((await send(s, "v", A, "hi!", t0 + 20)).ok, true);
  const v = await read(s, A, t0 + 30);
  assert.equal(v.live, true);
  assert.deepEqual(v.lines.map(l => l.w + ":" + l.t), ["o:hey there", "v:hi!"]);
  assert.equal(v.end, t0 + CHAT_MS);
  assert.deepEqual(await send(s, "v", A, "late", t0 + CHAT_MS), { ok: false, why: "ended" });
  assert.equal((await read(s, A, t0 + CHAT_MS)).live, false);
});

test("reader limits: one message per 2 s, 20 in all", async () => {
  const s = mem(), t0 = 5_000;
  await openChat(s, A, t0);
  assert.equal((await send(s, "v", A, "one", t0)).ok, true);
  assert.deepEqual(await send(s, "v", A, "two", t0 + 500), { ok: false, why: "slow" });
  for (let i = 1; i < MAX_READER_MSGS; i++) assert.equal((await send(s, "v", A, "m" + i, t0 + i * 2000)).ok, true);
  assert.deepEqual(await send(s, "v", A, "more", t0 + 99_000), { ok: false, why: "full" });
  assert.equal((await send(s, "o", A, "Omkar can still reply", t0 + 99_000)).ok, true);
});

test("at most 3 chats at once; ended or expired ones free a slot; reopening keeps messages", async () => {
  const s = mem(), t0 = 0, ids = ["00000001", "00000002", "00000003", "00000004"];
  for (const r of ids.slice(0, MAX_OPEN)) assert.equal((await openChat(s, r, t0)).ok, true);
  assert.deepEqual(await openChat(s, ids[3], t0 + 1), { ok: false, why: "full" });
  await endChat(s, ids[0], t0 + 2);
  assert.equal((await openChat(s, ids[3], t0 + 3)).ok, true);
  assert.deepEqual(await openRids(s, t0 + 4), ids.slice(1));
  assert.deepEqual(await openRids(s, t0 + CHAT_MS + 1), ids.slice(3)); // the first three ran out
  await send(s, "v", ids[3], "still here", t0 + 100);
  const again = await openChat(s, ids[3], t0 + 200);
  assert.equal(again.meta.start, t0 + 3);
  assert.equal(again.meta.end, t0 + 200 + CHAT_MS);
  assert.equal((await read(s, ids[3], t0 + 300)).lines.length, 1);
});

test("a new chat with the same reader starts clean", async () => {
  const s = mem();
  await openChat(s, A, 0); await send(s, "v", A, "old", 1);
  await openChat(s, A, CHAT_MS + 5);
  assert.equal((await read(s, A, CHAT_MS + 6)).lines.length, 0);
});

test("ending early stops the chat and the transcript is taken once", async () => {
  const s = mem();
  await openChat(s, A, 0);
  assert.equal(await takeTranscript(s, A, 1), null); // still live
  await send(s, "v", A, "my email is x@y.z", 2);
  await endChat(s, A, 3);
  assert.deepEqual(await send(s, "o", A, "bye", 4), { ok: false, why: "ended" });
  assert.equal((await read(s, A, 4)).end, 3);
  const t = await takeTranscript(s, A, 5);
  assert.equal(t.path, "tod/c/a1b2c3d4.json");
  assert.equal(JSON.parse(t.body).lines[0].t, "my email is x@y.z");
  assert.equal(await takeTranscript(s, A, 6), null);
  // an empty chat isn't saved
  await openChat(s, B, 10); await endChat(s, B, 11);
  assert.equal(await takeTranscript(s, B, 12), null);
});

test("Omkar seen: no ping while his app is watching the chat", async () => {
  const s = mem();
  assert.equal(await ownerSeenRecently(s, A, 100_000), false);
  await markSeen(s, A, 100_000);
  assert.equal(await ownerSeenRecently(s, A, 110_000), true);
  assert.equal(await ownerSeenRecently(s, A, 130_000), false);
});

test("bad ids are refused everywhere", async () => {
  const s = mem();
  for (const r of ["A1B2C3D4", "a1b2", "../x", null]) {
    assert.equal((await openChat(s, r, 0)).ok, false);
    assert.deepEqual(await send(s, "v", r, "hi", 0), { ok: false, why: "bad" });
  }
});

test("the ping names the reader, keeps the text short and points at the chat", () => {
  const p = pingFor(A, "x".repeat(150));
  assert.equal(p.title, "Reader a1b wrote in your chat");
  assert.equal([...p.body].length, 90);
  assert.equal(p.url, "/me#chat-a1b2c3d4");
  assert.equal(p.tag, "chat-a1b2c3d4");
});

test("each side numbers its own messages 1, 2, 3…", async () => {
  const s = mem();
  await openChat(s, A, 0);
  await send(s, "v", A, "a", 10); await send(s, "o", A, "b", 11); await send(s, "v", A, "c", 3000);
  assert.deepEqual((await read(s, A, 3001)).lines.map(l => l.w + l.n), ["v1", "o1", "v2"]);
});

test("a retried send with the same client id is stored once, and skips the 2 s gap", async () => {
  const s = mem();
  await openChat(s, A, 0);
  const a = await send(s, "v", A, "hi", 10, "abc123");
  const b = await send(s, "v", A, "hi", 20, "abc123");
  assert.deepEqual(a, b);
  assert.equal((await read(s, A, 30)).lines.length, 1);
  assert.equal((await send(s, "v", A, "x", 30, "bad id!")).ok, false); // a junk id is ignored, then the gap applies
});

test("read marks only move forward", async () => {
  const s = mem();
  await openChat(s, A, 0);
  await markRead(s, "o", A, 3, 1); await markRead(s, "o", A, 2, 2); await markRead(s, "v", A, 1, 3);
  for (const bad of [0, -1, 1.5, "3", 999]) await markRead(s, "v", A, bad, 4);
  assert.deepEqual((await read(s, A, 5)).read, { o: 3, v: 1 });
  await markRead(s, "v", B, 2, 5); // no chat, nothing written
  assert.equal(s.m.size, [...s.m.keys()].filter(k => !k.includes(B)).length);
});

test("typing fades after 6 s, ends when the message is sent, and Omkar's only shows while he's here", async () => {
  const s = mem(), t = 100_000;
  await openChat(s, A, t);
  await setTyping(s, "v", A, t);
  assert.equal((await read(s, A, t + 1)).typing.v, true);
  assert.equal((await read(s, A, t + TYPING_MS)).typing.v, false);
  await setTyping(s, "v", A, t + 7000); await send(s, "v", A, "done", t + 7100);
  assert.equal((await read(s, A, t + 7200)).typing.v, false);
  await setTyping(s, "o", A, t + 8000);
  assert.equal((await read(s, A, t + 8001)).typing.o, false); // his app isn't watching: not "here"
  await markSeen(s, A, t + 8000);
  const v = await read(s, A, t + 8002);
  assert.equal(v.here, true); assert.equal(v.typing.o, true);
});

test("the saved transcript keeps who, what and when only", async () => {
  const s = mem();
  await openChat(s, A, 0); await send(s, "v", A, "hi", 1, "abc123"); await endChat(s, A, 2);
  assert.deepEqual(JSON.parse((await takeTranscript(s, A, 3)).body).lines, [{ w: "v", t: "hi", at: 1 }]);
});
