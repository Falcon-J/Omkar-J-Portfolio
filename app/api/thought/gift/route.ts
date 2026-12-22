import { get } from "@vercel/blob";
import { giftPath, isRid, parseGift } from "@/lib/thought";
import { cardPath, parseCard, signPath } from "@/lib/paw-card";

// A reader's page asks whether Omkar sent them something: { gift, card }. Reads small Blob files; no list().
// The signature is only looked up for a reader who has a card.
const ACCESS = process.env.CLOUDJUMP_BLOB_ACCESS === "private" ? "private" : "public";
const NO_STORE = { "Cache-Control": "no-store" };

async function file(path: string): Promise<unknown> {
  try {
    const r = await get(path, { access: ACCESS, useCache: false });
    return r && r.statusCode === 200 ? JSON.parse(await new Response(r.stream).text()) : null;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const rid = new URL(req.url).searchParams.get("rid");
  if (!isRid(rid)) return Response.json({ gift: null, card: null }, { status: 400, headers: NO_STORE });
  if (!process.env.BLOB_READ_WRITE_TOKEN) return Response.json({ gift: null, card: null }, { headers: NO_STORE });
  const [gift, card] = await Promise.all([file(giftPath(rid)), file(cardPath(rid))]);
  return Response.json({ gift: parseGift(gift), card: parseCard(card, card ? await file(signPath(rid)) : null) }, { headers: NO_STORE });
}
