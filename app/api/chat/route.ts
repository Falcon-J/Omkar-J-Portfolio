import { after } from "next/server";
import { pingOwner } from "@/lib/push";
import { get, put } from "@vercel/blob";
import { askPath, canAsk, isRid, join, markAsked, markRead, ownerSeenRecently, pingFor, pingForAsk, pingForJoin, read, send, setTyping } from "@/lib/chat";
import { giftPath } from "@/lib/thought";
import { cardPath } from "@/lib/paw-card";
import { chatStore, saveIfEnded } from "@/lib/chat-store";

// The reader's side of the live chat. A chat exists only for a reader Omkar just gifted, and the
// reader's random id (kept in their browser) is the only key to it. Nothing else about them is stored.
// GET ?rid=&read=n: the chat (and "I've read Omkar's messages up to n").
// GET &open=1: the reader has the chat on screen, which starts the 10 minutes of a waiting one.
// POST { rid, t, c }: send (c = the client's random id for this message, so a retry lands once).
// POST { rid, typing: 1 }: "I'm typing".
// POST { rid, ask: 1 }: "can we chat again?". Only a reader Omkar has gifted or chatted with can ask.
const ACCESS = process.env.CLOUDJUMP_BLOB_ACCESS === "private" ? "private" : "public";
const NO_STORE = { "Cache-Control": "no-store" };
const PINGS_PER_HOUR = 20; // per instance; pingOwner's own hourly cap applies too
let windowStart = 0, pings = 0;

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, rid = q.get("rid");
  if (!isRid(rid)) return Response.json({ chat: null }, { status: 400, headers: NO_STORE });
  const s = chatStore(), now = Date.now();
  try {
    if (q.has("read")) await markRead(s, "v", rid, Number(q.get("read")), now); // the reader has seen Omkar's messages up to n
    if (q.has("open") && (await join(s, rid, now)) && !(await ownerSeenRecently(s, rid, now))) after(() => pingOwner(pingForJoin(rid)));
    const v = await read(s, rid, now);
    if (v && !v.live) await saveIfEnded(s, rid, now);
    return Response.json({ chat: v, now }, { headers: NO_STORE });
  } catch {
    return Response.json({ chat: null, now }, { status: 502, headers: NO_STORE });
  }
}

export async function POST(req: Request) {
  let body: { rid?: unknown; t?: unknown; c?: unknown; typing?: unknown; ask?: unknown } = {};
  try { body = await req.json(); } catch {}
  if (!isRid(body.rid)) return Response.json({ ok: false, why: "bad" }, { status: 400, headers: NO_STORE });
  const s = chatStore(), now = Date.now(), rid = body.rid;
  try {
    if (body.typing) { await setTyping(s, "v", rid, now); return Response.json({ ok: true }, { headers: NO_STORE }); }
    if (body.ask) {
      const a = await canAsk(s, rid, now);
      if (!a.ok) return Response.json({ ok: false, why: "asked" }, { status: 429, headers: NO_STORE });
      const blob = !!process.env.BLOB_READ_WRITE_TOKEN;
      if (!a.had) { const f = blob ? await Promise.all([giftPath(rid), cardPath(rid)].map(p => get(p, { access: ACCESS, useCache: false }))) : []; if (!f.some(g => g && g.statusCode === 200)) return Response.json({ ok: false, why: "none" }, { status: 409, headers: NO_STORE }); }
      if (blob) await put(askPath(rid), "{}", { access: ACCESS, contentType: "application/json", addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 60 });
      await markAsked(s, rid, now);
      after(() => pingOwner(pingForAsk(rid)));
      return Response.json({ ok: true }, { headers: NO_STORE });
    }
    await join(s, rid, now); // a message is as good as opening it
    const r = await send(s, "v", rid, body.t, now, body.c);
    if (!r.ok) return Response.json(r, { status: r.why === "slow" || r.why === "full" ? 429 : r.why === "bad" ? 400 : 409, headers: NO_STORE });
    if (now - windowStart > 3_600_000) { windowStart = now; pings = 0; }
    if (pings < PINGS_PER_HOUR && !(await ownerSeenRecently(s, rid, now))) { pings++; const p = pingFor(rid, r.msg.t); after(() => pingOwner(p)); } // the reader doesn't wait for the push service
    return Response.json(r, { headers: NO_STORE });
  } catch {
    return Response.json({ ok: false, why: "down" }, { status: 502, headers: NO_STORE });
  }
}
