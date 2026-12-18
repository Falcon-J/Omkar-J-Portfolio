import { put } from "@vercel/blob";
import { pingOwner } from "@/lib/push";
import { checkReaction, pingText, reactionPath, recentTally, type Recent } from "@/lib/thought";

// A reader reacted to the thought of the day. Saves the reaction for the private /me panel and
// pings Omkar right away (one notification that sums up the last half hour, see recentTally).
// Tapping the ping opens that reaction with its gifts in /me, or the new ones when there were several.
// Stores only the reader's random id, the reaction and the optional reason.

const ACCESS = process.env.CLOUDJUMP_BLOB_ACCESS === "private" ? "private" : "public"; // the site's one Blob store
const WRITES_PER_HOUR = 20; // per instance; reactions share the Hobby plan's 2,000 Blob writes a month
const PINGS_PER_HOUR = 12; // per instance, so a flood of fake reactions can't flood the phone (they still land in the inbox)

let windowStart = 0, writes = 0, pings = 0;
let recent: Recent[] = [];

// thoughts are dated in the reader's own time zone, so allow up to a day ahead of UTC
const today = () => new Date(Date.now() + 14 * 3_600_000).toISOString().slice(0, 10);

export async function POST(req: Request) {
  let body: unknown = null;
  try { body = await req.json(); } catch {}
  const x = checkReaction(body, today());
  if (!x) return Response.json({ ok: false }, { status: 400 });

  const now = Date.now();
  if (now - windowStart > 3_600_000) { windowStart = now; writes = 0; pings = 0; }
  let saved = false;
  if (process.env.BLOB_READ_WRITE_TOKEN && writes < WRITES_PER_HOUR) {
    writes++;
    try {
      await put(reactionPath(x), "{}", { access: ACCESS, contentType: "application/json", addRandomSuffix: false, allowOverwrite: true });
      saved = true;
    } catch {}
  }

  const { keep, tally } = recentTally([...recent, { r: x.r, reason: x.reason, at: now }], now);
  recent = keep;
  const pinged = pings++ < PINGS_PER_HOUR && (await pingOwner({ ...pingText(tally), tag: "thought", url: keep.length === 1 ? `/me#r-${x.date}-${x.rid}` : "/me#new" })) === "sent";
  return Response.json({ ok: true, saved, pinged });
}
