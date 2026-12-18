import { pingOwner } from "@/lib/push";
import { isRid, ownerSeenRecently, pingFor, read, send } from "@/lib/chat";
import { chatStore, saveIfEnded } from "@/lib/chat-store";

// The reader's side of the live chat. A chat exists only for a reader Omkar just gifted, and the
// reader's random id (kept in their browser) is the only key to it. Nothing else about them is stored.
const NO_STORE = { "Cache-Control": "no-store" };
const PINGS_PER_HOUR = 20; // per instance; pingOwner's own hourly cap applies too
let windowStart = 0, pings = 0;

export async function GET(req: Request) {
  const rid = new URL(req.url).searchParams.get("rid");
  if (!isRid(rid)) return Response.json({ chat: null }, { status: 400, headers: NO_STORE });
  const s = chatStore(), now = Date.now();
  try {
    const v = await read(s, rid, now);
    if (v && !v.live) await saveIfEnded(s, rid, now);
    return Response.json({ chat: v, now }, { headers: NO_STORE });
  } catch {
    return Response.json({ chat: null, now }, { status: 502, headers: NO_STORE });
  }
}

export async function POST(req: Request) {
  let body: { rid?: unknown; t?: unknown } = {};
  try { body = await req.json(); } catch {}
  if (!isRid(body.rid)) return Response.json({ ok: false, why: "bad" }, { status: 400, headers: NO_STORE });
  const s = chatStore(), now = Date.now(), rid = body.rid;
  try {
    const r = await send(s, "v", rid, body.t, now);
    if (!r.ok) return Response.json(r, { status: r.why === "slow" || r.why === "full" ? 429 : r.why === "bad" ? 400 : 409, headers: NO_STORE });
    if (now - windowStart > 3_600_000) { windowStart = now; pings = 0; }
    if (pings < PINGS_PER_HOUR && !(await ownerSeenRecently(s, rid, now))) { pings++; await pingOwner(pingFor(rid, r.msg.t)); }
    return Response.json(r, { headers: NO_STORE });
  } catch {
    return Response.json({ ok: false, why: "down" }, { status: 502, headers: NO_STORE });
  }
}
