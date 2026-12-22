import { get } from "@vercel/blob";
import { endChat, isRid, leave, markRead, markSeen, openChat, openState, read, send, setTyping, transcriptPath } from "@/lib/chat";
import { chatStore, saveIfEnded } from "@/lib/chat-store";

// Private (passcode cookie, see middleware): Omkar's side of the live chat, used by the /me app.
// GET lists the chats open now (and any chat asked for by ?rid=, live or just ended).
// GET ?at=<rid>: the chat Omkar has open on screen. Only that one counts as "here"; an open inbox doesn't.
// GET ?saved=<rid>&start=<n> returns a saved transcript (one Blob read; no start = saved before chats had their own files).
// GET ?read=<rid>:<n> also records "Omkar has read that reader's messages up to n".
// POST { action: "open" | "send" | "typing" | "leave" | "end", rid, t?, c? }.
const NO_STORE = { "Cache-Control": "no-store" };

const ACCESS = process.env.CLOUDJUMP_BLOB_ACCESS === "private" ? "private" : "public";

export async function GET(req: Request) {
  const s = chatStore(), now = Date.now();
  const q = new URL(req.url).searchParams, saved = q.get("saved"), start = Number(q.get("start") || 0);
  if (saved !== null) {
    if (!isRid(saved) || !Number.isSafeInteger(start) || start < 0 || !process.env.BLOB_READ_WRITE_TOKEN) return Response.json({ saved: null }, { status: 404, headers: NO_STORE });
    try {
      const r = await get(transcriptPath(saved, start), { access: ACCESS, useCache: false });
      if (!r || r.statusCode !== 200) return Response.json({ saved: null }, { status: 404, headers: NO_STORE });
      return Response.json({ saved: JSON.parse(await new Response(r.stream).text()) }, { headers: NO_STORE });
    } catch {
      return Response.json({ saved: null }, { status: 502, headers: NO_STORE });
    }
  }
  const want = q.getAll("rid").filter(isRid).slice(0, 5);
  try {
    for (const r of q.getAll("read").slice(0, 5)) {
      const [rid, n] = r.split(":");
      await markRead(s, "o", rid, Number(n), now);
    }
    const at = q.get("at"), { live, unsaved } = await openState(s, now);
    if (isRid(at) && live.includes(at)) await markSeen(s, at, now);
    const rids = [...new Set([...live, ...want])];
    const chats = (await Promise.all(rids.map(r => read(s, r, now)))).filter(v => !!v);
    await Promise.all(unsaved.map(r => saveIfEnded(s, r, now))); // chats that ran out while nobody was looking
    return Response.json({ chats, now }, { headers: NO_STORE });
  } catch {
    return Response.json({ chats: [], now }, { status: 502, headers: NO_STORE });
  }
}

export async function POST(req: Request) {
  let b: { action?: unknown; rid?: unknown; t?: unknown; c?: unknown } = {};
  try { b = await req.json(); } catch {}
  if (!isRid(b.rid)) return Response.json({ ok: false, why: "bad" }, { status: 400, headers: NO_STORE });
  const s = chatStore(), now = Date.now(), rid = b.rid;
  try {
    if (b.action === "open") {
      await saveIfEnded(s, rid, now); // keep their last chat, in case a new one starts clean
      const r = await openChat(s, rid, now);
      return Response.json(r, { status: r.ok ? 200 : r.why === "full" ? 429 : 400, headers: NO_STORE });
    }
    if (b.action === "send") {
      const r = await send(s, "o", rid, b.t, now, b.c);
      if (r.ok) await markSeen(s, rid, now);
      return Response.json(r, { status: r.ok ? 200 : r.why === "bad" ? 400 : r.why === "full" ? 429 : 409, headers: NO_STORE });
    }
    if (b.action === "typing") {
      await setTyping(s, "o", rid, now);
      return Response.json({ ok: true }, { headers: NO_STORE });
    }
    if (b.action === "leave") {
      await leave(s, rid);
      return Response.json({ ok: true }, { headers: NO_STORE });
    }
    if (b.action === "end") {
      const m = await endChat(s, rid, now);
      if (m) await saveIfEnded(s, rid, now);
      return Response.json({ ok: !!m }, { status: m ? 200 : 404, headers: NO_STORE });
    }
    return Response.json({ ok: false, why: "bad" }, { status: 400, headers: NO_STORE });
  } catch {
    return Response.json({ ok: false, why: "down" }, { status: 502, headers: NO_STORE });
  }
}
