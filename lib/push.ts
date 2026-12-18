import webpush, { type PushSubscription } from "web-push";
import { get, put } from "@vercel/blob";

// Sends a push to Omkar's own phone.
// Keys: VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY (site keys, set once in Vercel).
// Which phone to ping: saved by the private /me app itself when pings are turned on, as one small
// file in the site's Blob store, so no copy/paste or redeploy is needed. PUSH_SUBSCRIPTION in Vercel
// still works as a fallback for a site without a Blob store.
// The file's name is derived from the private key, so it can't be guessed; and the subscription is
// useless without that key anyway. Pushes go straight to the browser's push service; no third party.

const LIMIT_PER_HOUR = 30;
const CACHE_MS = 2 * 60_000; // other server instances pick up a newly saved phone within this
const ACCESS = process.env.CLOUDJUMP_BLOB_ACCESS === "private" ? "private" : "public";
let windowStart = 0;
let count = 0;
let cached: { sub: PushSubscription | null; at: number } | null = null;

export type PushResult = "sent" | "not-configured" | "rate-limited" | "expired" | "failed";

export function vapidPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY || null;
}

export function parseSubscription(raw: unknown): PushSubscription | null {
  const s = (raw ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (typeof s.endpoint !== "string" || s.endpoint.length > 1000) return null;
  let u: URL;
  try { u = new URL(s.endpoint); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const k = s.keys;
  if (!k || typeof k.p256dh !== "string" || typeof k.auth !== "string" || k.p256dh.length > 200 || k.auth.length > 100) return null;
  if (!/^[A-Za-z0-9_-]+=*$/.test(k.p256dh) || !/^[A-Za-z0-9_-]+=*$/.test(k.auth)) return null;
  return { endpoint: s.endpoint, keys: { p256dh: k.p256dh, auth: k.auth } };
}

async function sha(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), b => b.toString(16).padStart(2, "0")).join("");
}

async function subPath(): Promise<string | null> {
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!priv) return null;
  return `me/push-${(await sha("me-push:" + priv)).slice(0, 24)}.json`;
}

/** A short fingerprint of a subscription, so the /me app can tell whether the site has its current one. */
export async function fingerprint(sub: PushSubscription | null): Promise<string | null> {
  return sub ? (await sha(sub.endpoint)).slice(0, 16) : null;
}

/** The phone to ping: the one the /me app saved, else PUSH_SUBSCRIPTION. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.sub;
  let sub: PushSubscription | null = null;
  const path = await subPath();
  if (path && process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const r = await get(path, { access: ACCESS, useCache: false });
      if (r && r.statusCode === 200) sub = parseSubscription(JSON.parse(await new Response(r.stream).text()));
    } catch {}
  }
  if (!sub && process.env.PUSH_SUBSCRIPTION) {
    try { sub = parseSubscription(JSON.parse(process.env.PUSH_SUBSCRIPTION)); } catch {}
  }
  cached = { sub, at: Date.now() };
  return sub;
}

export type SaveResult = "saved" | "no-store" | "failed";

/** Saves the phone the /me app just subscribed. One Blob write; the app only calls it when it changed. */
export async function saveSubscription(sub: PushSubscription): Promise<SaveResult> {
  const path = await subPath();
  if (!path || !process.env.BLOB_READ_WRITE_TOKEN) return "no-store";
  try {
    await put(path, JSON.stringify(sub), { access: ACCESS, contentType: "application/json", addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 60 });
    cached = { sub, at: Date.now() };
    return "saved";
  } catch {
    return "failed";
  }
}

export async function pingOwner(payload: { title: string; body: string; tag?: string; url?: string }): Promise<PushResult> {
  const pub = process.env.VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return "not-configured";
  const sub = await currentSubscription();
  if (!sub) return "not-configured";

  const now = Date.now();
  if (now - windowStart > 3_600_000) { windowStart = now; count = 0; }
  if (++count > LIMIT_PER_HOUR) return "rate-limited";

  try {
    webpush.setVapidDetails("https://omkar-j-portfolio.vercel.app", pub, priv);
    await webpush.sendNotification(sub, JSON.stringify(payload), { TTL: 3600, urgency: "normal" });
    return "sent";
  } catch (e) {
    const status = (e as { statusCode?: number })?.statusCode;
    if (status === 404 || status === 410) { cached = null; return "expired"; }
    return "failed";
  }
}

export const pushStatus: Record<PushResult, number> = { sent: 200, "not-configured": 503, "rate-limited": 429, expired: 410, failed: 502 };
