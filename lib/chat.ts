// Live chat after a gift: when Omkar sends a reader a gift from /me, a 10-minute text chat opens for
// that reader only. The reader sees a chip in the site header; Omkar replies from the /me app.
//
// Live messages sit in Vercel Runtime Cache (shared by every function instance in the region, built in,
// no setup), so the polling on both sides never spends the Hobby Blob quota. When a chat ends, one
// transcript is written to Blob (tod/c/<rid>.json) so contact details people share aren't lost.
//
// Keys (all expire on their own):
//   chat:v1:<rid>      -> Meta   when the chat started and ends, whether it was ended early or saved
//   chat:v1:<rid>:v    -> Msg[]  the reader's messages (only the reader's requests write it)
//   chat:v1:<rid>:o    -> Msg[]  Omkar's messages (only /me writes it)
//   chat:v1:<rid>:seen -> number when Omkar's app last looked at this chat (decides whether to ping)
//   chat:v1:open       -> string[] rids with a chat open now (only /me writes it)
// Each list has a single writer, so two people typing at once can't overwrite each other.

export const CHAT_MS = 10 * 60_000;
export const MAX_LEN = 200;
export const MAX_READER_MSGS = 20;
export const MAX_OWNER_MSGS = 60;
export const MIN_GAP_MS = 2_000; // between two reader messages
export const MAX_OPEN = 3;
export const TTL_S = 30 * 60; // cache entries outlive the chat a little, so "ended" still shows
export const SEEN_MS = 20_000; // Omkar's app polled this recently: no ping for a new reader message

export type Store = {
  get: (k: string) => Promise<unknown | null>;
  set: (k: string, v: unknown, o?: { ttl?: number }) => Promise<void>;
  delete: (k: string) => Promise<void>;
};
export type Msg = { t: string; at: number };
export type Meta = { rid: string; start: number; end: number; ended?: number; saved?: boolean };
export type Line = { w: "o" | "v"; t: string; at: number };
export type View = { rid: string; start: number; end: number; live: boolean; lines: Line[] };

const RID = /^[a-f0-9]{8}$/;
export const isRid = (v: unknown): v is string => typeof v === "string" && RID.test(v);
const K = (rid: string, s = "") => `chat:v1:${rid}${s}`;
const OPEN = "chat:v1:open";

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
const asMsgs = (x: unknown): Msg[] => (Array.isArray(x) ? x.filter(m => m && typeof m.t === "string" && typeof m.at === "number") : []);
const asRids = (x: unknown): string[] => (Array.isArray(x) ? x.filter(isRid) : []);

export const isLive = (m: Meta, now: number) => !m.ended && now < m.end;

export function merge(v: Msg[], o: Msg[]): Line[] {
  return [...v.map(m => ({ w: "v" as const, ...m })), ...o.map(m => ({ w: "o" as const, ...m }))].sort((a, b) => a.at - b.at || (a.w === "o" ? -1 : 1));
}

export async function read(s: Store, rid: string, now: number): Promise<View | null> {
  const [m, v, o] = await Promise.all([s.get(K(rid)), s.get(K(rid, ":v")), s.get(K(rid, ":o"))]);
  const meta = asMeta(m);
  if (!meta) return null;
  return { rid, start: meta.start, end: meta.ended ? Math.min(meta.ended, meta.end) : meta.end, live: isLive(meta, now), lines: merge(asMsgs(v), asMsgs(o)) };
}

/** Rids whose chat is still live, oldest first. */
export async function openRids(s: Store, now: number): Promise<string[]> {
  const rids = asRids(await s.get(OPEN));
  const metas = await Promise.all(rids.map(r => s.get(K(r)).then(asMeta)));
  return rids.filter((_, i) => { const m = metas[i]; return !!m && isLive(m, now); });
}

export type OpenResult = { ok: true; meta: Meta } | { ok: false; why: "full" | "bad" };

/** Omkar opens (or restarts) a chat with a reader he just gifted. */
export async function openChat(s: Store, rid: string, now: number): Promise<OpenResult> {
  if (!isRid(rid)) return { ok: false, why: "bad" };
  const live = await openRids(s, now);
  const others = live.filter(r => r !== rid);
  if (others.length >= MAX_OPEN) return { ok: false, why: "full" };
  const old = asMeta(await s.get(K(rid)));
  // reopening a live chat keeps its messages and start, and gives it a fresh 10 minutes
  const meta: Meta = old && isLive(old, now) ? { rid, start: old.start, end: now + CHAT_MS } : { rid, start: now, end: now + CHAT_MS };
  if (!(old && isLive(old, now))) await Promise.all([s.delete(K(rid, ":v")), s.delete(K(rid, ":o"))]);
  await s.set(K(rid), meta, { ttl: TTL_S });
  await s.set(OPEN, [...others, rid], { ttl: TTL_S });
  return { ok: true, meta };
}

export async function endChat(s: Store, rid: string, now: number): Promise<Meta | null> {
  const m = asMeta(await s.get(K(rid)));
  if (!m) return null;
  const meta = { ...m, ended: m.ended || now };
  await s.set(K(rid), meta, { ttl: TTL_S });
  await s.set(OPEN, (await openRids(s, now)).filter(r => r !== rid), { ttl: TTL_S });
  return meta;
}

export type SendResult = { ok: true; msg: Msg } | { ok: false; why: "none" | "ended" | "bad" | "full" | "slow" };

export async function send(s: Store, who: "v" | "o", rid: string, raw: unknown, now: number): Promise<SendResult> {
  if (!isRid(rid)) return { ok: false, why: "bad" };
  const t = cleanText(raw);
  if (!t) return { ok: false, why: "bad" };
  const meta = asMeta(await s.get(K(rid)));
  if (!meta) return { ok: false, why: "none" };
  if (!isLive(meta, now)) return { ok: false, why: "ended" };
  const list = asMsgs(await s.get(K(rid, ":" + who)));
  if (list.length >= (who === "v" ? MAX_READER_MSGS : MAX_OWNER_MSGS)) return { ok: false, why: "full" };
  const last = list[list.length - 1];
  if (who === "v" && last && now - last.at < MIN_GAP_MS) return { ok: false, why: "slow" };
  const msg = { t, at: Math.max(now, last ? last.at + 1 : 0) };
  await s.set(K(rid, ":" + who), [...list, msg], { ttl: TTL_S });
  return { ok: true, msg };
}

/** Omkar's app looked at this chat. Written at most every 10 s per chat. */
export async function markSeen(s: Store, rid: string, now: number): Promise<void> {
  const at = Number(await s.get(K(rid, ":seen"))) || 0;
  if (now - at > 10_000) await s.set(K(rid, ":seen"), now, { ttl: TTL_S });
}
export async function ownerSeenRecently(s: Store, rid: string, now: number): Promise<boolean> {
  return now - (Number(await s.get(K(rid, ":seen"))) || 0) < SEEN_MS;
}

/** A chat that ended with messages in it and no saved copy yet: marks it saved and returns what to write. */
export async function takeTranscript(s: Store, rid: string, now: number): Promise<{ path: string; body: string } | null> {
  const m = asMeta(await s.get(K(rid)));
  if (!m || m.saved || isLive(m, now)) return null;
  const v = await read(s, rid, now);
  if (!v || !v.lines.length) return null;
  await s.set(K(rid), { ...m, saved: true }, { ttl: TTL_S });
  return { path: transcriptPath(rid), body: JSON.stringify({ rid, start: v.start, end: v.end, lines: v.lines }) };
}

export const C_PREFIX = "tod/c/";
export const transcriptPath = (rid: string) => `${C_PREFIX}${rid}.json`;

export function pingFor(rid: string, t: string): { title: string; body: string; tag: string; url: string } {
  const short = [...t].length > 90 ? [...t].slice(0, 89).join("") + "…" : t;
  return { title: `Reader ${rid.slice(0, 3)} wrote in your chat`, body: short, tag: "chat-" + rid, url: "/me#chat-" + rid };
}
