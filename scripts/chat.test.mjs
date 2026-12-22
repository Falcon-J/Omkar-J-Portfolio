import { test } from "node:test";
import assert from "node:assert/strict";
import { CHAT_MS, MAX_LEN, MAX_OPEN, MAX_READER_MSGS, TYPING_MS, cleanText, endChat, markRead, markSeen, openRids, ownerSeenRecently, pingFor, parseTranscriptPath, read, send, setTyping, transcriptOf, markSaved, leave, openState, canAsk, markAsked, join, openChat as waitChat, WAIT_MS, MAX_WAITING, RESUME_MS, ASK_GAP_MS } from "../lib/chat.ts";

const mem = () => { const m = new Map(); return { m, get: async k => (m.has(k) ? structuredClone(m.get(k)) : null), set: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async k => { m.delete(k); } }; };
// most tests want a running chat: opened by Omkar, and the reader is there
const openChat = async (s, rid, now) => { const r = await waitChat(s, rid, now); if (!r.ok) return r; await join(s, rid, now); return { ok: true, meta: await s.get("chat:v1:" + rid) }; };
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

test("a chat restarted within a day carries on; a later one starts clean", async () => {
  const s = mem();
  await openChat(s, A, 0);
  for (let i = 0; i < MAX_READER_MSGS; i++) await send(s, "v", A, "m" + i, i * 2000);
  await endChat(s, A, 50_000); await markSaved(s, A, 0);
  await openChat(s, A, 60_000);
  let v = await read(s, A, 60_001);
  assert.equal(v.live, true); assert.equal(v.start, 0); assert.equal(v.from, 60_000); assert.equal(v.end, 60_000 + CHAT_MS);
  assert.equal(v.lines.length, MAX_READER_MSGS);
  assert.equal((await send(s, "v", A, "after the restart", 61_000)).msg.n, MAX_READER_MSGS + 1); // limits count from the restart
  await endChat(s, A, 62_000);
  const t = await transcriptOf(s, A, 62_001); // due again, same file, with everything in it
  assert.equal(t.path, "tod/c/a1b2c3d4.json"); assert.equal(JSON.parse(t.body).lines.length, MAX_READER_MSGS + 1);
  await openChat(s, A, 62_000 + RESUME_MS);
  v = await read(s, A, 62_001 + RESUME_MS);
  assert.equal(v.lines.length, 0); assert.equal(v.start, 62_000 + RESUME_MS);
});

test("restarting never wipes messages that aren't saved yet", async () => {
  const m = mem(); let down = false;
  const s = { ...m, get: async k => (down && k.endsWith(":v") ? null : m.get(k)) };
  await openChat(s, A, 5); await send(s, "v", A, "keep me", 6); await endChat(s, A, 7);
  down = true; await assert.rejects(openChat(s, A, 8));
  down = false; await openChat(s, A, 9);
  assert.deepEqual((await read(s, A, 10)).lines.map(l => l.t), ["keep me"]);
});

test("asking for another chat: once per ended chat, never while one is live", async () => {
  const s = mem();
  assert.deepEqual(await canAsk(s, A, 1), { ok: true, had: false }); // the route also wants a gift from these
  await openChat(s, A, 10); assert.equal((await canAsk(s, A, 11)).ok, false);
  await endChat(s, A, 20); assert.equal((await read(s, A, 21)).asked, false);
  assert.deepEqual(await canAsk(s, A, 21), { ok: true, had: true });
  await markAsked(s, A, 22);
  assert.equal((await read(s, A, 23)).asked, true); assert.equal((await canAsk(s, A, 23)).ok, false);
  await openChat(s, A, 30); assert.equal((await read(s, A, 31)).asked, false);
  await endChat(s, A, 40); assert.equal((await canAsk(s, A, 41)).ok, true); // another chat, another ask
  await markAsked(s, A, 42); assert.equal((await canAsk(s, A, 43 + ASK_GAP_MS)).ok, true);
});

test("ending early stops the chat; the transcript stays due until it is marked saved", async () => {
  const s = mem();
  await openChat(s, A, 1000);
  assert.equal(await transcriptOf(s, A, 1001), null); // still live
  await send(s, "v", A, "my email is x@y.z", 1002);
  await endChat(s, A, 1003);
  assert.deepEqual(await send(s, "o", A, "bye", 1004), { ok: false, why: "ended" });
  assert.equal((await read(s, A, 1004)).end, 1003);
  const t = await transcriptOf(s, A, 1005);
  assert.equal(t.path, "tod/c/a1b2c3d4-1000.json");
  assert.equal(JSON.parse(t.body).lines[0].t, "my email is x@y.z");
  assert.ok(await transcriptOf(s, A, 1006)); // the write failed: still due
  assert.deepEqual((await openState(s, 1006)).unsaved, [A]);
  await markSaved(s, A, 1000);
  assert.equal(await transcriptOf(s, A, 1007), null);
  assert.deepEqual((await openState(s, 1007)).unsaved, []);
  // an empty chat isn't saved, and isn't due
  await openChat(s, B, 1010); await endChat(s, B, 1011);
  assert.equal(await transcriptOf(s, B, 1012), null);
  assert.deepEqual((await openState(s, 1012)).unsaved, []);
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
  assert.deepEqual(JSON.parse((await transcriptOf(s, A, 3)).body).lines, [{ w: "v", t: "hi", at: 1 }]);
});

// ---- the store is slow or failing ----
const slow = s => ({ ...s, get: async k => { await new Promise(r => setTimeout(r, 5)); return s.get(k); }, set: async (k, v) => { await new Promise(r => setTimeout(r, 5)); return s.set(k, v); } });

test("messages sent at the same moment all land", async () => {
  const s = slow(mem());
  await openChat(s, A, 0);
  await Promise.all(["a", "b", "c", "d"].map((t, i) => send(s, "o", A, t, 10 + i, "cid00" + i)));
  assert.deepEqual((await read(s, A, 20)).lines.map(l => l.t), ["a", "b", "c", "d"]);
});

test("a failed read never wipes earlier messages or looks like an empty chat", async () => {
  const m = mem(); let down = false;
  const s = { ...m, get: async k => (down && k.endsWith(":v") ? null : m.get(k)) };
  await openChat(s, A, 0); await send(s, "v", A, "first", 1);
  down = true;
  await assert.rejects(send(s, "v", A, "second", 5000));
  await assert.rejects(read(s, A, 5001));
  await endChat(s, A, 5002); assert.equal(await transcriptOf(s, A, 5003), null);
  down = false;
  assert.deepEqual((await read(s, A, 5004)).lines.map(l => l.t), ["first"]);
  assert.ok(await transcriptOf(s, A, 5005));
});

test("one timed-out read is asked again", async () => {
  const m = mem(); let miss = 1;
  await openChat(m, A, 0);
  assert.ok(await read({ ...m, get: async k => (k.endsWith(A) && miss-- > 0 ? null : m.get(k)) }, A, 1));
});

test("a write that didn't land is reported, not called sent", async () => {
  const m = mem(); let down = false;
  const s = { ...m, set: async (k, v) => { if (!down) await m.set(k, v); } };
  await openChat(s, A, 0); down = true;
  await assert.rejects(send(s, "v", A, "hi", 1, "abc123"));
  await assert.rejects(openChat(s, B, 2));
  down = false;
  assert.equal((await send(s, "v", A, "hi", 2, "abc123")).ok, true);
  assert.equal((await read(s, A, 3)).lines.length, 1);
});

test("leaving a chat shows away at once, so the next message pings", async () => {
  const s = mem();
  await openChat(s, A, 0); await markSeen(s, A, 100_000);
  assert.equal((await read(s, A, 100_001)).here, true);
  await leave(s, A);
  assert.equal((await read(s, A, 100_002)).here, false);
  assert.equal(await ownerSeenRecently(s, A, 100_002), false);
});

test("saved chat names: one per chat, older single files still read", () => {
  assert.deepEqual(parseTranscriptPath("tod/c/a1b2c3d4-1797950000000.json"), { rid: A, start: 1797950000000 });
  assert.deepEqual(parseTranscriptPath("tod/c/a1b2c3d4.json"), { rid: A, start: 0 });
  for (const bad of ["tod/c/xyz.json", "tod/c/a1b2c3d4-.json", "tod/g/a1b2c3d4.json"]) assert.equal(parseTranscriptPath(bad), null);
});

test("the 10 minutes start when the reader opens the chat, not before", async () => {
  const s = mem(), later = 5 * 3_600_000;
  await waitChat(s, A, 0);
  await send(s, "o", A, "for when you're back", 10);
  let v = await read(s, A, later);
  assert.equal(v.live, true); assert.equal(v.wait, true);
  assert.equal(await join(s, A, later), true);
  assert.equal(await join(s, A, later + 5), false); // only once
  v = await read(s, A, later + 10);
  assert.equal(v.wait, false); assert.equal(v.end, later + CHAT_MS); assert.equal(v.lines.length, 1);
  assert.equal((await read(s, A, later + CHAT_MS)).live, false);
  // nobody came: it closes on its own, and what was written is due to be saved
  await waitChat(s, B, 0); await send(s, "o", B, "hello?", 5);
  assert.equal((await read(s, B, WAIT_MS)).live, false); assert.equal(await join(s, B, WAIT_MS), false);
  assert.deepEqual((await openState(s, WAIT_MS)).unsaved.includes(B), true);
});

test("waiting chats don't use up the 3 running ones, and have their own limit", async () => {
  const s = mem(), id = i => "0000000" + i.toString(16);
  for (let i = 0; i < MAX_WAITING; i++) assert.equal((await waitChat(s, id(i), i)).ok, true);
  assert.deepEqual(await waitChat(s, "ffffffff", 20), { ok: false, why: "full" });
  for (let i = 0; i < MAX_OPEN; i++) await join(s, id(i), 30);
  assert.deepEqual(await waitChat(s, "ffffffff", 40), { ok: false, why: "full" }); // three are running now
  assert.equal((await waitChat(s, id(0), 50)).meta.end, 50 + CHAT_MS); // a running one only gets a fresh clock
});
