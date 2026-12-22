import { after } from "next/server";
import { get, put } from "@vercel/blob";
import { pingOwner } from "@/lib/push";
import { cardPath, isSig, pingForSign, signPath } from "@/lib/paw-card";
import { isRid } from "@/lib/thought";

// A reader signs the paw card Omkar sent them. Only a reader with a card can, and only once.
// POST { rid, sig } (sig: see lib/paw-card.ts).
const ACCESS = process.env.CLOUDJUMP_BLOB_ACCESS === "private" ? "private" : "public";
const NO_STORE = { "Cache-Control": "no-store" };
const there = async (path: string) => { const r = await get(path, { access: ACCESS, useCache: false }); return !!r && r.statusCode === 200; };

export async function POST(req: Request) {
  let b: { rid?: unknown; sig?: unknown } = {};
  try { b = (await req.json()) ?? {}; } catch {}
  if (!isRid(b.rid) || !isSig(b.sig)) return Response.json({ ok: false, why: "bad" }, { status: 400, headers: NO_STORE });
  if (!process.env.BLOB_READ_WRITE_TOKEN) return Response.json({ ok: false, why: "down" }, { status: 503, headers: NO_STORE });
  const rid = b.rid;
  try {
    const [card, signed] = await Promise.all([there(cardPath(rid)), there(signPath(rid))]);
    if (!card) return Response.json({ ok: false, why: "none" }, { status: 409, headers: NO_STORE });
    if (signed) return Response.json({ ok: false, why: "signed" }, { status: 409, headers: NO_STORE });
    // no overwrite: if two tabs sign at once, the first one stands
    await put(signPath(rid), JSON.stringify({ at: Date.now(), sig: b.sig }), { access: ACCESS, contentType: "application/json", addRandomSuffix: false, allowOverwrite: false, cacheControlMaxAge: 60 });
    after(() => pingOwner(pingForSign(rid)));
    return Response.json({ ok: true }, { headers: NO_STORE });
  } catch {
    return Response.json({ ok: false, why: "down" }, { status: 502, headers: NO_STORE });
  }
}
