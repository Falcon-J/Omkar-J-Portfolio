import { list, put } from "@vercel/blob";
import { G_PREFIX, R_PREFIX, checkGift, latestPerReader, parseReactionPath, type Reaction } from "@/lib/thought";
import { C_PREFIX, parseTranscriptPath } from "@/lib/chat";

// Private (passcode cookie, see middleware): the /me panel's view of reactions, and sending a gift.
// GET is one list() over tod/, which covers reactions, sent gifts and saved chat transcripts at once.
const ACCESS = process.env.CLOUDJUMP_BLOB_ACCESS === "private" ? "private" : "public";
const today = () => new Date(Date.now() + 14 * 3_600_000).toISOString().slice(0, 10);

export async function GET() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return Response.json({ live: false, readers: [], gifts: {}, chats: {} });
  try {
    const all: Reaction[] = [];
    const gifts: Record<string, number> = {};
    const chats: Record<string, number[]> = {}; // rid -> start times of the saved chats, newest first (0 = saved before chats had their own files)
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
          if (c) (chats[c.rid] ??= []).push(c.start);
        }
      }
      if (!r.hasMore) break;
      cursor = r.cursor;
    }
    for (const l of Object.values(chats)) l.sort((a, b) => b - a);
    return Response.json({ live: true, readers: latestPerReader(all).slice(0, 200), gifts, chats }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ live: false, readers: [], gifts: {}, chats: {} }, { status: 502 });
  }
}

export async function POST(req: Request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return Response.json({ ok: false }, { status: 503 });
  let body: unknown = null;
  try { body = await req.json(); } catch {}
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
