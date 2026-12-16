// State-based CRDTs for the site's own analytics.
// Every merge here is commutative, associative and idempotent, so segments can be merged in any
// order, more than once, and the result is the same. That is what makes retries and duplicate
// files harmless (see app/api/analytics).

// ---------- HyperLogLog (unique visitors) ----------
// 2^12 registers: 4 KB per day, standard error about 1.04 / sqrt(4096) = 1.6%.
export const HLL_P = 12;
export const HLL_M = 1 << HLL_P;
export const HLL_ERROR = 1.04 / Math.sqrt(HLL_M);

export const hllNew = () => new Uint8Array(HLL_M);

/** Add one item, given at least 8 bytes of a good hash (e.g. sha256). */
export function hllAdd(regs: Uint8Array, hash: Uint8Array) {
  // first P bits pick the register; rank = 1 + leading zeros in the next 64 - P bits
  let idx = 0;
  for (let i = 0; i < HLL_P; i++) idx = (idx << 1) | ((hash[i >> 3] >> (7 - (i & 7))) & 1);
  let rank = 1;
  for (let i = HLL_P; i < 64 && !((hash[i >> 3] >> (7 - (i & 7))) & 1); i++) rank++;
  if (rank > regs[idx]) regs[idx] = rank;
}

/** Merge = register-wise max. */
export function hllMerge(a: Uint8Array, b: Uint8Array) {
  const out = new Uint8Array(HLL_M);
  for (let i = 0; i < HLL_M; i++) out[i] = Math.max(a[i] ?? 0, b[i] ?? 0);
  return out;
}

export function hllCount(regs: Uint8Array) {
  const alpha = 0.7213 / (1 + 1.079 / HLL_M);
  let sum = 0, zeros = 0;
  for (let i = 0; i < HLL_M; i++) { sum += 2 ** -regs[i]; if (regs[i] === 0) zeros++; }
  const e = (alpha * HLL_M * HLL_M) / sum;
  return Math.round(e <= 2.5 * HLL_M && zeros > 0 ? HLL_M * Math.log(HLL_M / zeros) : e); // small-range correction
}

export const hllEncode = (regs: Uint8Array) => Buffer.from(regs).toString("base64");
export function hllDecode(s: unknown) {
  if (typeof s !== "string") return hllNew();
  const b = Buffer.from(s, "base64");
  return b.length === HLL_M ? new Uint8Array(b) : hllNew();
}

// ---------- G-Counter (views, pets, games, project opens) ----------
// One slot per server instance. Merge = per-slot max, value = sum of slots.
export type GCounter = Record<string, number>;
export function gMerge(a: GCounter = {}, b: GCounter = {}): GCounter {
  const out: GCounter = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = Math.max(out[k] ?? 0, v);
  return out;
}
export const gValue = (c: GCounter = {}) => Object.values(c).reduce((s, v) => s + v, 0);

// ---------- Files ----------
/** One instance's cumulative counts since it started, per UTC day. Written once, never changed. */
export type Segment = {
  v: 1;
  inst: string;
  seq: number;
  at: number;
  days: Record<string, { hll: string; c: Record<string, number> }>;
};

/** The merged state of every segment so far. */
export type Snapshot = {
  v: 1;
  at: number;
  days: Record<string, { hll: string; c: Record<string, GCounter> }>;
  seen: Record<string, { seq: number; at: number }>; // highest seq merged per instance
  budget: { month: string; writes: number };
};

export const emptySnapshot = (): Snapshot => ({ v: 1, at: 0, days: {}, seen: {}, budget: { month: "", writes: 0 } });

/**
 * Fold one segment into a snapshot. Segments hold cumulative state, so an older or repeated
 * segment from the same instance changes nothing.
 */
export function mergeSegment(snap: Snapshot, seg: Segment): Snapshot {
  const prev = snap.seen[seg.inst];
  if (prev && prev.seq >= seg.seq) return snap;
  const days = { ...snap.days };
  for (const [day, d] of Object.entries(seg.days)) {
    const cur = days[day] ?? { hll: hllEncode(hllNew()), c: {} };
    const c: Record<string, GCounter> = { ...cur.c };
    for (const [metric, n] of Object.entries(d.c)) c[metric] = gMerge(c[metric], { [seg.inst]: n });
    days[day] = { hll: hllEncode(hllMerge(hllDecode(cur.hll), hllDecode(d.hll))), c };
  }
  return { ...snap, days, seen: { ...snap.seen, [seg.inst]: { seq: seg.seq, at: seg.at } } };
}

/** Drop days older than keepDays and instances not seen for a week. */
export function prune(snap: Snapshot, now: number, keepDays = 90): Snapshot {
  const cutoff = dayKey(now - keepDays * 864e5);
  const days = Object.fromEntries(Object.entries(snap.days).filter(([d]) => d >= cutoff));
  const seen = Object.fromEntries(Object.entries(snap.seen).filter(([, s]) => now - s.at < 7 * 864e5));
  return { ...snap, days, seen };
}

export const dayKey = (t: number) => new Date(t).toISOString().slice(0, 10);
export const monthKey = (t: number) => new Date(t).toISOString().slice(0, 7);

export function isSegment(x: unknown): x is Segment {
  const s = x as Segment;
  return !!s && s.v === 1 && typeof s.inst === "string" && Number.isInteger(s.seq) && typeof s.days === "object" && s.days !== null;
}
