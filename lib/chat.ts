// Live chat after a gift: when Omkar sends a reader a gift from /me, a 10-minute text chat opens for
// that reader only. The reader sees a chip in the site header; Omkar replies from the /me app. The 10
// minutes start when the reader opens the chat (a chat nobody opens waits up to WAIT_MS), so a reader who
// already left doesn't come back to a clock that ran out.
//
// Live messages sit in Vercel Runtime Cache (shared by every function instance in the region, built in,
// no setup), so the polling on both sides never spends the Hobby Blob quota. When a chat ends, one
// transcript is written to Blob (tod/c/<rid>-<start>.json) so contact details people share aren't lost.
//
// Keys (all expire on their own):
//   chat:v1:<rid>      -> Meta   when the chat started and ends, whether it was ended early or saved
//   chat:v1:<rid>:v    -> Msg[]  the reader's messages (only the reader's requests write it)
//   chat:v1:<rid>:o    -> Msg[]  Omkar's messages (only /me writes it)
//   chat:v1:<rid>:seen -> number when Omkar last had this chat open (decides "here" and whether to ping)
//   chat:v1:<rid>:rv / :ro -> number  read marks: how far the reader / Omkar has read the other side
//   chat:v1:<rid>:tv / :to -> number  when the reader / Omkar last said "typing"
//   chat:v1:<rid>:q    -> number when the reader last asked to chat again (only the reader's requests write it)
//   chat:v1:open       -> string[] rids with a chat open now, or ended and not saved yet (only /me writes it)
// Each key has a single writer, so two people typing at once can't overwrite each other. One person
// sending twice at once is handled by the clients (they send one at a time) and by withLock below.
//
// Runtime Cache never reports trouble: a read that times out returns null, a failed write returns
// normally. So a chat's two message lists are created empty when it opens, which makes a null list on
// a live chat mean "the read failed" (StoreDown, the client tries again) and never "no messages"; and
// writes that matter are read back before we say they worked.
//
// Borrowed from how Telegram's clients stay in sync (core.telegram.org/api/updates):
// - every message carries a per-sender sequence number n (like pts), so order and "read up to" are
//   exact numbers, not clock guesses;
// - the sender picks a random id c for each message (like random_id), so a retried send after a lost
//   response is stored once;
// - read state is one "read up to n" mark per side (like readHistory max_id), not a flag per message;
// - typing is a short-lived signal (gone after TYPING_MS), only shown while the other side is around.
// A chat holds at most 80 short messages (~16 KB), so each poll returns the whole chat: the client
// can't miss or double anything, which is what Telegram's gap filling (getDifference) is for.

export const CHAT_MS = 10 * 60_000;
export const WAIT_MS = 3 * 24 * 60 * 60_000; // how long an opened chat waits for its reader
export const MAX_LEN = 200;
export const MAX_READER_MSGS = 20;
export const MAX_OWNER_MSGS = 60;
export const MIN_GAP_MS = 2_000; // between two reader messages
export const MAX_OPEN = 3; // running at once
export const MAX_WAITING = 10; // opened, reader not there yet
export const MAX_KEPT = 160; // past this many messages a reopened chat starts clean instead
export const TTL_S = 7 * 24 * 60 * 60; // outlives the chat by a week: the reader can come back to it, and one nobody was watching when it ended is still saved the next time /me opens
export const RESUME_MS = 24 * 60 * 60_000; // a chat reopened within a day of its end carries on with the same messages
export const ASK_GAP_MS = 12 * 60 * 60_000; // a reader can ask to chat again this often, or once more after another chat
export const SEEN_MS = 20_000; // Omkar had this chat open this recently: he is "here", and a new reader message doesn't ping
export const TYPING_MS = 6_000;

export type Store = {
  get: (k: string) => Promise<unknown | null>;
  set: (k: string, v: unknown, o?: { ttl?: number }) => Promise<void>;
  delete: (k: string) => Promise<void>;
};
export type Msg = { n: number; t: string; at: number; c?: string };
export type Meta = { rid: string; start: number; end: number; ended?: number; saved?: boolean; from?: number; wait?: boolean }; // wait: the reader hasn't opened it yet, end is when it gives up. from: when the last restart began (limits count from there)
export type Line = { w: "o" | "v"; n: number; t: string; at: number; c?: string };
export type View = {
  rid: string; start: number; from: number; end: number; live: boolean; lines: Line[];
  read: { v: number; o: number }; // v: the reader has read Omkar's messages up to n; o: Omkar has read the reader's up to n
  typing: { v: boolean; o: boolean };
  wait: boolean; // open, but the reader hasn't come yet: no clock runs
  here: boolean; // Omkar had this chat open in the last SEEN_MS
  asked: boolean; // the reader asked for another one since it ended
};

const RID = /^[a-f0-9]{8}$/;
const CID = /^[a-z0-9]{6,16}$/;
export const isCid = (v: unknown): v is string => typeof v === "string" && CID.test(v);
export const isRid = (v: unknown): v is string => typeof v === "string" && RID.test(v);
const K = (rid: string, s = "") => `chat:v1:${rid}${s}`;
const OPEN = "chat:v1:open";

export class StoreDown extends Error {}

/** A null can be a read that timed out: ask once more before believing it. */
async function look(s: Store, k: string): Promise<unknown | null> {
  const v = await s.get(k);
  return v ?? s.get(k);
}

/** Writes, then reads back: the cache doesn't say when a write failed. */
async function setSure(s: Store, k: string, v: unknown, landed: (x: unknown) => boolean): Promise<void> {
  for (let i = 0; i < 2; i++) {
    await s.set(k, v, { ttl: TTL_S });
    if (landed(await look(s, k))) return;
  }
  throw new StoreDown(k);
}

// One read-change-write at a time per key within a server instance.
const locks = new Map<string, Promise<unknown>>();
async function withLock<T>(k: string, f: () => Promise<T>): Promise<T> {
  const run = (locks.get(k) ?? Promise.resolve()).then(f, f);
  const tail = run.catch(() => {});
  locks.set(k, tail);
  try { return await run; } finally { if (locks.get(k) === tail) locks.delete(k); }
}

/** Trims, drops control characters (keeps line breaks, at most 2 in a row), caps the length. Null if empty or too long. */
export function cleanText(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const t = raw.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/\n{3,}/g, "\n\n").trim();
  if (!t || [...t].length > MAX_LEN) return null;
  return t;
}

const asMeta = (x: unknown): Meta | null => {
  const m = x as Meta | null;
  return m && typeof m === "object" && isRid(m.rid) && typeof m.start === "number" && typeof m.end === "number" ? m : null;
};
const asMsgs = (x: unknown): Msg[] => (Array.isArray(x) ? x.filter(m => m && typeof m.n === "number" && typeof m.t === "string" && typeof m.at === "number") : []);
const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : 0);
const asRids = (x: unknown): string[] => (Array.isArray(x) ? x.filter(isRid) : []);

export const isLive = (m: Meta, now: number) => !m.ended && now < m.end;
const endOf = (m: Meta) => (m.ended ? Math.min(m.ended, m.end) : m.end);

export function merge(v: Msg[], o: Msg[]): Line[] {
  return [...v.map(m => ({ w: "v" as const, ...m })), ...o.map(m => ({ w: "o" as const, ...m }))].sort((a, b) => a.at - b.at || (a.w === "o" ? -1 : 1));
}

export async function read(s: Store, rid: string, now: number): Promise<View | null> {
  const meta = asMeta(await look(s, K(rid))); // most polls find no chat: one key read twice, not eight
  if (!meta) return null;
  const live = isLive(meta, now);
  const [v, o, rv, ro, tv, to, seen, q] = await Promise.all([look(s, K(rid, ":v")), look(s, K(rid, ":o")), ...[":rv", ":ro", ":tv", ":to", ":seen", ":q"].map(x => s.get(K(rid, x)))]);
  if (live && (!Array.isArray(v) || !Array.isArray(o))) throw new StoreDown(rid);
  const here = live && now - num(seen) < SEEN_MS;
  const end = endOf(meta);
  return {
    rid, start: meta.start, from: meta.from ?? meta.start, end, live, wait: live && !!meta.wait, asked: !live && num(q) >= end, lines: merge(asMsgs(v), asMsgs(o)),
    read: { v: num(rv), o: num(ro) },
    typing: { v: live && now - num(tv) < TYPING_MS, o: here && now - num(to) < TYPING_MS },
    here,
  };
}

/** Chats in the open list, split into live ones (oldest first) and ended ones still to be saved. */
export async function openState(s: Store, now: number): Promise<{ live: string[]; waiting: string[]; unsaved: string[] }> {
  const rids = asRids(await look(s, OPEN));
  const metas = await Promise.all(rids.map(r => look(s, K(r)).then(asMeta)));
  return {
    live: rids.filter((_, i) => { const m = metas[i]; return !!m && isLive(m, now); }), // the waiting ones too
    waiting: rids.filter((_, i) => { const m = metas[i]; return !!m && isLive(m, now) && !!m.wait; }),
    unsaved: rids.filter((_, i) => { const m = metas[i]; return !!m && !isLive(m, now) && !m.saved; }),
  };
}
export const openRids = async (s: Store, now: number): Promise<string[]> => (await openState(s, now)).live;

export type OpenResult = { ok: true; meta: Meta } | { ok: false; why: "full" | "bad" };

/**
 * Omkar opens a chat with a reader. It waits for the reader (see join). A running one gets a fresh 10 minutes; one that ended within a day carries on with
 * its messages (both sides keep seeing them, and its transcript is written again when it ends). Anything older starts
 * clean, so save an ended chat first.
 */
export async function openChat(s: Store, rid: string, now: number): Promise<OpenResult> {
  if (!isRid(rid)) return { ok: false, why: "bad" };
  return withLock(OPEN, async () => {
    const { live, waiting, unsaved } = await openState(s, now);
    const others = live.filter(r => r !== rid), idle = others.filter(r => waiting.includes(r)).length;
    if (others.length - idle >= MAX_OPEN || idle >= MAX_WAITING) return { ok: false, why: "full" };
    const old = asMeta(await look(s, K(rid)));
    const on = !!old && isLive(old, now);
    let kept: unknown[] | null = null;
    if (old && !on && now - endOf(old) < RESUME_MS) {
      kept = await Promise.all([":v", ":o"].map(x => look(s, K(rid, x))));
      if (!kept.every(Array.isArray)) { if (!old.saved) throw new StoreDown(rid); kept = null; } // never start over on top of messages that aren't saved
      else if (kept.flat().length > MAX_KEPT) kept = null;
    }
    const wait = { end: now + WAIT_MS, wait: true };
    const meta: Meta = on ? { ...old, end: now + (old.wait ? WAIT_MS : CHAT_MS) } : kept ? { rid, start: old!.start, from: now, ...wait } : { rid, start: now, ...wait };
    if (kept) await Promise.all([":v", ":o"].map((x, i) => setSure(s, K(rid, x), kept![i], Array.isArray))); // so they last as long as the chat
    else if (!on) await Promise.all([
      ...[":v", ":o"].map(x => setSure(s, K(rid, x), [], v => Array.isArray(v) && !v.length)),
      ...[":rv", ":ro", ":tv", ":to", ":seen"].map(x => s.delete(K(rid, x))),
    ]);
    await setSure(s, K(rid), meta, v => asMeta(v)?.end === meta.end);
    await setSure(s, OPEN, [...unsaved.filter(r => r !== rid), ...others, rid], v => asRids(v).includes(rid));
    return { ok: true, meta };
  });
}

/** The reader has the chat open on screen: a waiting chat starts its 10 minutes now. True only when this call started it. */
export async function join(s: Store, rid: string, now: number): Promise<boolean> {
  if (!isRid(rid)) return false;
  return withLock(K(rid), async () => {
    const m = asMeta(await look(s, K(rid)));
    if (!m || !m.wait || !isLive(m, now)) return false;
    const meta: Meta = { ...m, from: now, end: now + CHAT_MS, wait: false };
    await setSure(s, K(rid), meta, v => { const x = asMeta(v); return !!x && !x.wait; });
    return true;
  });
}

export async function endChat(s: Store, rid: string, now: number): Promise<Meta | null> {
  const m = asMeta(await look(s, K(rid)));
  if (!m) return null;
  const meta = { ...m, ended: m.ended || now };
  await setSure(s, K(rid), meta, v => !!asMeta(v)?.ended); // it stays in the open list until it's saved
  return meta;
}

export type SendResult = { ok: true; msg: Msg } | { ok: false; why: "none" | "ended" | "bad" | "full" | "slow" };

export async function send(s: Store, who: "v" | "o", rid: string, raw: unknown, now: number, cid?: unknown): Promise<SendResult> {
  if (!isRid(rid)) return { ok: false, why: "bad" };
  const c = isCid(cid) ? cid : undefined;
  const t = cleanText(raw);
  if (!t) return { ok: false, why: "bad" };
  return withLock(K(rid, ":" + who), () => append(s, who, rid, t, now, c));
}

async function append(s: Store, who: "v" | "o", rid: string, t: string, now: number, c?: string): Promise<SendResult> {
  const meta = asMeta(await look(s, K(rid)));
  if (!meta) return { ok: false, why: "none" };
  if (!isLive(meta, now)) return { ok: false, why: "ended" };
  const raw = await look(s, K(rid, ":" + who));
  if (!Array.isArray(raw)) throw new StoreDown(rid); // writing on top of a failed read would wipe the earlier messages
  const list = asMsgs(raw);
  const dup = c && list.find(m => m.c === c);
  if (dup) return { ok: true, msg: dup }; // a retry of a message that already landed
  if (list.filter(m => m.at >= (meta.from ?? 0)).length >= (who === "v" ? MAX_READER_MSGS : MAX_OWNER_MSGS)) return { ok: false, why: "full" };
  const last = list[list.length - 1];
  if (who === "v" && last && now - last.at < MIN_GAP_MS) return { ok: false, why: "slow" };
  const msg: Msg = { n: (last ? last.n : 0) + 1, t, at: Math.max(now, last ? last.at + 1 : 0), ...(c ? { c } : {}) };
  await Promise.all([setSure(s, K(rid, ":" + who), [...list, msg], v => asMsgs(v).some(m => m.n === msg.n && m.t === t)), s.delete(K(rid, ":t" + who))]); // sending ends "typing"
  return { ok: true, msg };
}

/** "I've read the other side's messages up to n." Only moves forward; written only when it changes. */
export async function markRead(s: Store, who: "v" | "o", rid: string, n: unknown, now: number): Promise<void> {
  if (!isRid(rid) || typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 500) return;
  const meta = asMeta(await s.get(K(rid)));
  if (!meta || now > meta.end + TTL_S * 1000) return;
  const cur = num(await s.get(K(rid, ":r" + who)));
  if (n > cur) await s.set(K(rid, ":r" + who), n, { ttl: TTL_S });
}

/** "I'm typing." Clients send it at most every 4 s while typing; it fades after TYPING_MS. */
export async function setTyping(s: Store, who: "v" | "o", rid: string, now: number): Promise<void> {
  if (!isRid(rid)) return;
  const meta = asMeta(await s.get(K(rid)));
  if (meta && isLive(meta, now)) await s.set(K(rid, ":t" + who), now, { ttl: 60 });
}

/** Omkar has this chat open. Written at most every 10 s per chat. */
export async function markSeen(s: Store, rid: string, now: number): Promise<void> {
  const at = Number(await s.get(K(rid, ":seen"))) || 0;
  if (now - at > 10_000) await s.set(K(rid, ":seen"), now, { ttl: TTL_S });
}
/** Omkar closed the chat or put the app away: the reader sees "away" and the next message pings right away. */
export async function leave(s: Store, rid: string): Promise<void> {
  if (isRid(rid)) await s.delete(K(rid, ":seen"));
}
export async function ownerSeenRecently(s: Store, rid: string, now: number): Promise<boolean> {
  return now - (Number(await s.get(K(rid, ":seen"))) || 0) < SEEN_MS;
}

/** Can this reader ask Omkar for another chat now? One ask per chat that ended, and otherwise one every ASK_GAP_MS. */
export async function canAsk(s: Store, rid: string, now: number): Promise<{ ok: boolean; had: boolean }> {
  if (!isRid(rid)) return { ok: false, had: false };
  const [m, q] = await Promise.all([look(s, K(rid)).then(asMeta), s.get(K(rid, ":q")).then(num)]);
  if (m && isLive(m, now)) return { ok: false, had: true };
  return { ok: !(q && now - q < ASK_GAP_MS && (!m || q >= endOf(m))), had: !!m };
}
export async function markAsked(s: Store, rid: string, now: number): Promise<void> {
  await s.set(K(rid, ":q"), now, { ttl: TTL_S });
}
export const Q_PREFIX = "tod/q/"; // one small file per reader who asked, so /me still shows it if the ping was missed
export const askPath = (rid: string) => `${Q_PREFIX}${rid}.json`;
export const pingForJoin = (rid: string) => ({ title: `Reader ${rid.slice(0, 3)} opened your chat`, body: "The 10 minutes just started.", tag: "chat-" + rid, url: "/me#chat-" + rid });
export const pingForAsk = (rid: string) => ({ title: `Reader ${rid.slice(0, 3)} wants to chat again`, body: "Open the inbox to start 10 minutes.", tag: "chat-" + rid, url: "/me#chat-" + rid });

/** What to write for a chat that ended and has no saved copy yet. Call markSaved once it is written. */
export async function transcriptOf(s: Store, rid: string, now: number): Promise<{ path: string; body: string; start: number } | null> {
  const m = asMeta(await look(s, K(rid)));
  if (!m || m.saved || isLive(m, now)) return null;
  const [v, o] = await Promise.all([look(s, K(rid, ":v")), look(s, K(rid, ":o"))]);
  if (!Array.isArray(v) || !Array.isArray(o)) return null; // couldn't read it: try again on the next look
  const lines = merge(asMsgs(v), asMsgs(o));
  if (!lines.length) { await markSaved(s, rid, m.start); return null; } // nothing was said
  const end = endOf(m);
  return { path: transcriptPath(rid, m.start), start: m.start, body: JSON.stringify({ rid, start: m.start, end, lines: lines.map(({ w, t, at }) => ({ w, t, at })) }) };
}
export async function markSaved(s: Store, rid: string, start: number): Promise<void> {
  const m = asMeta(await look(s, K(rid)));
  if (m && m.start === start && !m.saved) await s.set(K(rid), { ...m, saved: true }, { ttl: TTL_S });
}

// One file per chat, so a second chat with the same reader doesn't replace the first.
// Chats saved before that are tod/c/<rid>.json; they read back as start 0.
export const C_PREFIX = "tod/c/";
export const transcriptPath = (rid: string, start: number) => `${C_PREFIX}${rid}${start ? "-" + start : ""}.json`;
export function parseTranscriptPath(p: string): { rid: string; start: number } | null {
  const m = p.match(/^tod\/c\/([a-f0-9]{8})(?:-(\d{1,15}))?\.json$/);
  return m ? { rid: m[1], start: Number(m[2] || 0) } : null;
}

export function pingFor(rid: string, t: string): { title: string; body: string; tag: string; url: string } {
  const short = [...t].length > 90 ? [...t].slice(0, 89).join("") + "…" : t;
  return { title: `Reader ${rid.slice(0, 3)} wrote in your chat`, body: short, tag: "chat-" + rid, url: "/me#chat-" + rid };
}
