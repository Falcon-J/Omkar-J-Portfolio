import { list, put } from "@vercel/blob";
import { G_PREFIX, R_PREFIX, checkGift, latestPerReader, parseReactionPath, type Reaction } from "@/lib/thought";
import { cardPath, parseCardPath } from "@/lib/paw-card";
import { C_PREFIX, Q_PREFIX, isRid, parseTranscriptPath } from "@/lib/chat";

// Private (passcode cookie, see middleware): the /me panel's view of reactions, and sending a flip or a paw card.
// POST { rid, g, date, ... } sends a gift; POST { rid, card: 1 } sends Stella's paw card (one per reader).
// GET is one list() over tod/, which covers reactions, sent gifts and cards, signatures and saved chat transcripts at once.
const ACCESS = process.env.CLOUDJUMP_BLOB_ACCESS === "private" ? "private" : "public";
const today = () => new Date(Date.now() + 14 * 3_600_000).toISOString().slice(0, 10);

export async function GET() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return Response.json({ live: false, readers: [], gifts: {}, chats: {}, asks: {}, cards: {}, signs: {} });
  try {
    const all: Reaction[] = [];
    const gifts: Record<string, number> = {};
    const chats: Record<string, [number, number][]> = {}; // rid -> [start, when it was saved] of each saved chat, newest first (start 0 = saved before chats had their own files)
    const asks: Record<string, number> = {}; // rid -> when they last asked to chat again
    const cards: Record<string, number> = {}, signs: Record<string, number> = {}; // rid -> when the paw card went out, and came back signed
    let cursor: string | undefined;
    for (let page = 0; page < 3; page++) {
      const r = await list({ prefix: "tod/", limit: 1000, cursor });
      for (const b of r.blobs) {
        if (b.pathname.startsWith(R_PREFIX)) {
          const x = parseReactionPath(b.pathname, new Date(b.uploadedAt).getTime());
          if (x) all.push(x);
        } else if (b.pathname.startsWith(G_PREFIX)) {
          const rid = b.pathname.slice(G_PREFIX.length).replace(/\.json$/, "");
          gifts[rid] = new Date(b.uploadedAt).getTime();
        } else if (b.pathname.startsWith(C_PREFIX)) {
          const c = parseTranscriptPath(b.pathname);
          if (c) (chats[c.rid] ??= []).push([c.start, new Date(b.uploadedAt).getTime()]);
        } else if (b.pathname.startsWith(Q_PREFIX)) {
          const rid = b.pathname.slice(Q_PREFIX.length).replace(/\.json$/, "");
          if (isRid(rid)) asks[rid] = new Date(b.uploadedAt).getTime();
        } else {
          const c = parseCardPath(b.pathname);
          if (c) (c.signed ? signs : cards)[c.rid] = new Date(b.uploadedAt).getTime();
        }
      }
      if (!r.hasMore) break;
      cursor = r.cursor;
    }
    for (const l of Object.values(chats)) l.sort((a, b) => b[0] - a[0]);
    return Response.json({ live: true, readers: latestPerReader(all).slice(0, 200), gifts, chats, asks, cards, signs }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ live: false, readers: [], gifts: {}, chats: {}, asks: {}, cards: {}, signs: {} }, { status: 502 });
  }
}

export async function POST(req: Request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return Response.json({ ok: false }, { status: 503 });
  let body: unknown = null;
  try { body = await req.json(); } catch {}
  const p = (body ?? {}) as { rid?: unknown; card?: unknown };
  if (p.card) {
    if (!isRid(p.rid)) return Response.json({ ok: false }, { status: 400 });
    const at = Date.now();
    try {
      await put(cardPath(p.rid), JSON.stringify({ at }), { access: ACCESS, contentType: "application/json", addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 60 });
      return Response.json({ ok: true, card: { at } });
    } catch {
      return Response.json({ ok: false }, { status: 502 });
    }
  }
  const c = checkGift(body, today());
  if (!c) return Response.json({ ok: false }, { status: 400 });
  const gift = { ...c.gift, at: Date.now() };
  try {
    await put(`${G_PREFIX}${c.rid}.json`, JSON.stringify(gift), { access: ACCESS, contentType: "application/json", addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 60 });
    return Response.json({ ok: true, gift });
  } catch {
    return Response.json({ ok: false }, { status: 502 });
  }
}
