// Thought of the day reactions and gifts: rules shared by the API routes and their tests.
//
// A reader reacts (agree, or push back with an optional reason). Each reaction is one tiny Blob file
// whose path holds everything, so the private /me panel can read them all with a single list():
//   tod/r/<date>/<rid>-<a|p>-<reason index or x>.json
// A gift Omkar sends is one file per reader, read back by that reader's page:
//   tod/g/<rid>.json  ->  { g, date, at }
// The reader id is a random 8-hex string kept in the reader's own browser. Nothing else about the
// reader (IP, user agent, location) is stored.

export const REASONS = ["too obvious", "I disagree", "show me an example"] as const;
export const GIFTS = ["thanks", "more", "link"] as const; // Stella's thanks, Behind the thought, My pick to read
export const R_PREFIX = "tod/r/";
export const G_PREFIX = "tod/g/";

export type Reaction = { date: string; rid: string; r: "agree" | "push"; reason: number | null; at: number };
// Gift 1 ("Behind the thought") carries Omkar's note; gift 2 ("My pick to read") carries a link.
// Both are written in the /me app when sending, so pool thoughts don't need extra fields.
export type Gift = { g: number; date: string; at: number; note?: string; url?: string; title?: string };

const clean = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const t = v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  return t && t.length <= max ? t : null;
};
export function safeUrl(v: unknown): string | null {
  const t = clean(v, 500);
  if (!t) return null;
  try { const u = new URL(t); return u.protocol === "https:" && u.hostname.includes(".") ? u.href : null; } catch { return null; }
}
/** Adds the note or link a gift needs; null when gift 1/2 lacks it. */
function giftExtras(b: Record<string, unknown>, g: number): Pick<Gift, "note" | "url" | "title"> | null {
  if (g === 1) { const note = clean(b.note, 400); return note ? { note } : null; }
  if (g === 2) {
    const url = safeUrl(b.url);
    if (!url) return null;
    const title = b.title === undefined || b.title === "" ? null : clean(b.title, 100);
    if (b.title !== undefined && b.title !== "" && !title) return null;
    return title ? { url, title } : { url };
  }
  return {};
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const RID = /^[a-f0-9]{8}$/;

export const isRid = (v: unknown): v is string => typeof v === "string" && RID.test(v);

export function checkReaction(body: unknown, today: string): Omit<Reaction, "at"> | null {
  const b = (body ?? {}) as Record<string, unknown>;
  if (typeof b.date !== "string" || !DATE.test(b.date) || b.date > today) return null;
  if (!isRid(b.rid)) return null;
  if (b.r !== "agree" && b.r !== "push") return null;
  let reason: number | null = null;
  if (b.r === "push" && b.reason !== undefined && b.reason !== null) {
    if (!Number.isInteger(b.reason) || (b.reason as number) < 0 || (b.reason as number) >= REASONS.length) return null;
    reason = b.reason as number;
  }
  return { date: b.date, rid: b.rid, r: b.r, reason };
}

export const reactionPath = (x: Omit<Reaction, "at">) =>
  `${R_PREFIX}${x.date}/${x.rid}-${x.r === "agree" ? "a" : "p"}-${x.reason === null ? "x" : x.reason}.json`;

export function parseReactionPath(pathname: string, at: number): Reaction | null {
  const m = pathname.match(/^tod\/r\/(\d{4}-\d{2}-\d{2})\/([a-f0-9]{8})-([ap])-(x|\d)\.json$/);
  if (!m) return null;
  const reason = m[4] === "x" ? null : Number(m[4]);
  if (reason !== null && reason >= REASONS.length) return null;
  return { date: m[1], rid: m[2], r: m[3] === "a" ? "agree" : "push", reason, at };
}

/** One row per reader per thought: a reader who changed their mind counts once, with the latest reaction. */
export function latestPerReader(list: Reaction[]): Reaction[] {
  const by = new Map<string, Reaction>();
  for (const x of list) {
    const k = x.date + "/" + x.rid, cur = by.get(k);
    if (!cur || x.at > cur.at) by.set(k, x);
  }
  return [...by.values()].sort((a, b) => b.at - a.at);
}

export const giftPath = (rid: string) => `${G_PREFIX}${rid}.json`;

export function checkGift(body: unknown, today: string): { rid: string; gift: Gift } | null {
  const b = (body ?? {}) as Record<string, unknown>;
  if (!isRid(b.rid) || !Number.isInteger(b.g) || (b.g as number) < 0 || (b.g as number) >= GIFTS.length) return null;
  if (typeof b.date !== "string" || !DATE.test(b.date) || b.date > today) return null;
  const extra = giftExtras(b, b.g as number);
  if (!extra) return null;
  return { rid: b.rid, gift: { g: b.g as number, date: b.date, at: 0, ...extra } };
}

export function parseGift(raw: unknown): Gift | null {
  const b = (raw ?? {}) as Record<string, unknown>;
  if (!Number.isInteger(b.g) || (b.g as number) < 0 || (b.g as number) >= GIFTS.length) return null;
  if (typeof b.date !== "string" || !DATE.test(b.date) || typeof b.at !== "number") return null;
  // Older gift files have no note/url: the reader page falls back to the thought's own fields.
  const extra = giftExtras(b, b.g as number) ?? {};
  return { g: b.g as number, date: b.date, at: b.at, ...extra };
}

// Every reaction pings at once. The ping sums up the last half hour (per server instance) and uses
// one notification tag, so a busy half hour updates a single notification on the phone instead of
// stacking up. pingOwner's hourly cap still applies.
export const PING_WINDOW = 30 * 60_000;
export type Pending = { agree: number; push: number; reasons: number[] };
export type Recent = { r: "agree" | "push"; reason: number | null; at: number };
export const emptyPending = (): Pending => ({ agree: 0, push: 0, reasons: [] });

/** Keeps the reactions from the last half hour and sums them up for the ping. */
export function recentTally(recent: Recent[], now: number): { keep: Recent[]; tally: Pending } {
  const keep = recent.filter(x => now - x.at < PING_WINDOW).slice(-200);
  const tally = emptyPending();
  for (const x of keep) {
    tally[x.r]++;
    if (x.reason !== null) tally.reasons.push(x.reason);
  }
  return { keep, tally };
}

export function pingText(p: Pending): { title: string; body: string } {
  const n = p.agree + p.push;
  const title = n === 1 ? (p.agree ? "Someone agreed with your thought" : "Someone pushed back on your thought") : `${n} people reacted to your thought`;
  const parts: string[] = [];
  if (p.agree) parts.push(`${p.agree} agree`);
  if (p.push) {
    const rs = [...new Set(p.reasons)].map(i => `"${REASONS[i]}"`);
    parts.push(`${p.push} pushed back${rs.length ? ": " + rs.join(", ") : ""}`);
  }
  return { title, body: parts.join(" · ") + ". Tap to send a gift." };
}
