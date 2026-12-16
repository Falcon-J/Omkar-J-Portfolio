import webpush, { type PushSubscription } from "web-push";

// Sends a push to Omkar's own phone. Set up once on the private /me page:
// VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY (site keys) and PUSH_SUBSCRIPTION (the code /me shows).
// Pushes go from the site straight to the browser's push service; no third-party account.

const LIMIT_PER_HOUR = 30;
let windowStart = 0;
let count = 0;

export type PushResult = "sent" | "not-configured" | "rate-limited" | "expired" | "failed";

export function vapidPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY || null;
}

export async function pingOwner(payload: { title: string; body: string; tag?: string; url?: string }): Promise<PushResult> {
  const pub = process.env.VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY, raw = process.env.PUSH_SUBSCRIPTION;
  if (!pub || !priv || !raw) return "not-configured";

  let sub: PushSubscription;
  try {
    sub = JSON.parse(raw);
    if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) return "not-configured";
  } catch {
    return "not-configured";
  }

  const now = Date.now();
  if (now - windowStart > 3_600_000) { windowStart = now; count = 0; }
  if (++count > LIMIT_PER_HOUR) return "rate-limited";

  try {
    webpush.setVapidDetails("https://omkar-j-portfolio.vercel.app", pub, priv);
    await webpush.sendNotification(sub, JSON.stringify(payload), { TTL: 3600, urgency: "normal" });
    return "sent";
  } catch (e) {
    const status = (e as { statusCode?: number })?.statusCode;
    return status === 404 || status === 410 ? "expired" : "failed";
  }
}

export const pushStatus: Record<PushResult, number> = { sent: 200, "not-configured": 503, "rate-limited": 429, expired: 410, failed: 502 };
