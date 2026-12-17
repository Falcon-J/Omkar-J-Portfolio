import { put } from "@vercel/blob";
import { pingOwner } from "@/lib/push";
import { PING_GAP, checkReaction, emptyPending, pingText, reactionPath } from "@/lib/thought";

// A reader reacted to the thought of the day. Saves the reaction for the private /me panel and
// pings Omkar, batched: at most one ping per half hour per server instance, the rest rolled into the next.
// Stores only the reader's random id, the reaction and the optional reason.

const ACCESS = process.env.CLOUDJUMP_BLOB_ACCESS === "private" ? "private" : "public"; // the site's one Blob store
const WRITES_PER_HOUR = 20; // per instance; reactions share the Hobby plan's 2,000 Blob writes a month

let windowStart = 0, writes = 0, lastPing = 0;
let pending = emptyPending();

// thoughts are dated in the reader's own time zone, so allow up to a day ahead of UTC
const today = () => new Date(Date.now() + 14 * 3_600_000).toISOString().slice(0, 10);

export async function POST(req: Request) {
  let body: unknown = null;
  try { body = await req.json(); } catch {}
  const x = checkReaction(body, today());
  if (!x) return Response.json({ ok: false }, { status: 400 });

  const now = Date.now();
  if (now - windowStart > 3_600_000) { windowStart = now; writes = 0; }
  let saved = false;
  if (process.env.BLOB_READ_WRITE_TOKEN && writes < WRITES_PER_HOUR) {
    writes++;
    try {
      await put(reactionPath(x), "{}", { access: ACCESS, contentType: "application/json", addRandomSuffix: false, allowOverwrite: true });
      saved = true;
    } catch {}
  }

  pending[x.r === "agree" ? "agree" : "push"]++;
  if (x.reason !== null) pending.reasons.push(x.reason);
  let pinged = false;
  if (now - lastPing >= PING_GAP) {
    const t = pingText(pending);
    pending = emptyPending();
    lastPing = now;
    pinged = (await pingOwner({ ...t, tag: "thought", url: "/me#thoughts" })) === "sent";
  }
  return Response.json({ ok: true, saved, pinged });
}
