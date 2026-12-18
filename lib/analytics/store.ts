import { createHash, randomBytes } from "node:crypto";
import { get, put } from "@vercel/blob";
import {
  dayKey, emptySnapshot, hllAdd, hllEncode, hllNew, mergeSegment, monthKey,
  type Segment, type Snapshot,
} from "./crdt";
import { dims, source } from "./dims";

// The instance side of the analytics pipeline: count in memory, flush now and then to Vercel Blob
// as an immutable segment. A daily cron (app/api/analytics/compact) merges segments into one snapshot.
// No IPs, cookies or user agents are stored: a visitor is a salted daily hash that only ever lands in
// HyperLogLog registers, which can't be turned back into hashes.

export const ACCESS = process.env.CLOUDJUMP_BLOB_ACCESS === "private" ? "private" : "public"; // same store as cloud jump
export const configured = () => !!process.env.BLOB_READ_WRITE_TOKEN;
export const SEG_PREFIX = "analytics/seg/";
export const SNAP_PATH = "analytics/snapshot.json";

// Hobby includes 2,000 Blob writes (put/list) a month, shared with cloud jump and push, and going
// over locks Blob for 30 days. Analytics takes at most this many; past it, instances stop flushing.
export const MONTHLY_WRITE_LIMIT = 900;
const FLUSH_EVERY = 15 * 60_000;

const inst = randomBytes(4).toString("hex");
let seq = 0, lastFlush = 0, dirty = false, flushing = false, shedding = false;
const days: Record<string, { hll: Uint8Array; c: Record<string, number> }> = {};

export type Events = {
  views?: number; pets?: number; games?: number; opens?: Record<string, number>;
  src?: string; dur?: number; steps?: string[]; // steps: funnel steps and goals this page view reached (each sent once)
};
// Funnel steps and goals. Goals: resume opened, email sent or copied, a profile (LinkedIn, X, GitHub) opened,
// a code repo opened; "contact" is any of the first three.
export const STEPS = ["projects", "open", "game", "all9", "resume", "email", "profile", "code", "contact"] as const;
const clamp = (n: unknown, max: number) => (typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.min(max, Math.floor(n))) : 0);

export function parseEvents(body: unknown): Events {
  const b = (body ?? {}) as Record<string, unknown>;
  const opens: Record<string, number> = {};
  if (b.opens && typeof b.opens === "object") {
    for (const [k, v] of Object.entries(b.opens as Record<string, unknown>).slice(0, 12)) {
      if (/^[a-z0-9-]{1,24}$/.test(k) && clamp(v, 5)) opens[k] = clamp(v, 5);
    }
  }
  const steps = Array.isArray(b.f) ? STEPS.filter(s => (b.f as unknown[]).includes(s)) : [];
  return {
    views: clamp(b.views, 1), pets: clamp(b.pets, 50), games: clamp(b.games, 20), opens,
    src: clamp(b.views, 1) ? source(b.ref, b.tag) : undefined, dur: clamp(b.dur, 1800), steps,
  };
}

const salt = (day: string) => createHash("sha256").update((process.env.ANALYTICS_SALT || process.env.BLOB_READ_WRITE_TOKEN || "stella") + day).digest();

export function record(ip: string, ua: string, ev: Events, cty: string | null = null, now = Date.now()) {
  const day = dayKey(now);
  const d = (days[day] ??= { hll: hllNew(), c: {} });
  hllAdd(d.hll, createHash("sha256").update(salt(day)).update(ip).update("\0").update(ua).digest());
  const bump = (k: string, n = 0) => { if (n > 0) d.c[k] = (d.c[k] ?? 0) + n; };
  bump("views", ev.views); bump("pets", ev.pets); bump("games", ev.games);
  for (const [k, n] of Object.entries(ev.opens ?? {})) bump("open:" + k, n);
  if (ev.views) { // dimensions count once per page view; all keys come from small fixed sets
    const x = dims(ua, cty);
    bump("dev:" + x.dev, 1); bump("os:" + x.os, 1); bump("br:" + x.br, 1); bump("cty:" + x.cty, 1);
    bump("src:" + (ev.src ?? "direct"), 1);
  }
  bump("dur", ev.dur);
  for (const st of ev.steps ?? []) bump("f:" + st, 1);
  dirty = true;
}

/** This instance's cumulative state, in the same shape it is written to Blob. */
export const localSegment = (now = Date.now()): Segment => ({
  v: 1, inst, seq, at: now,
  days: Object.fromEntries(Object.entries(days).map(([k, d]) => [k, { hll: hllEncode(d.hll), c: { ...d.c } }])),
});

let snapCache: { snap: Snapshot; at: number } | null = null;
export async function readSnapshot(maxAgeMs: number): Promise<Snapshot> {
  if (snapCache && Date.now() - snapCache.at < maxAgeMs) return snapCache.snap;
  let snap = emptySnapshot();
  try {
    const r = await get(SNAP_PATH, { access: ACCESS, useCache: maxAgeMs > 0 });
    if (r && r.statusCode === 200) snap = { ...emptySnapshot(), ...JSON.parse(await new Response(r.stream).text()) };
  } catch {}
  snapCache = { snap, at: Date.now() };
  return snap;
}

/** Write a segment if counts changed and the last flush was long enough ago. Never throws. */
export async function maybeFlush(now = Date.now()) {
  if (!configured() || !dirty || flushing || now - lastFlush < FLUSH_EVERY) return;
  flushing = true;
  lastFlush = now;
  try {
    const snap = await readSnapshot(3_600_000);
    shedding = snap.budget.month === monthKey(now) && snap.budget.writes >= MONTHLY_WRITE_LIMIT;
    if (shedding) return; // load shedding: keep counting in memory, stop writing until next month
    seq++;
    dirty = false;
    const name = `${SEG_PREFIX}${inst}-${String(seq).padStart(6, "0")}.json`; // the name is the idempotency key
    await put(name, JSON.stringify(localSegment(now)), {
      access: ACCESS, contentType: "application/json", addRandomSuffix: false, allowOverwrite: false,
    });
  } catch {
    dirty = true; // try again on a later request; the next segment supersedes this one anyway
  } finally {
    flushing = false;
  }
}

export const instanceInfo = () => ({ id: inst, seq, unflushed: dirty, lastFlush, shedding });

