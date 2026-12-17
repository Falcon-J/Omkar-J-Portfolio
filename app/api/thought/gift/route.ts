import { get } from "@vercel/blob";
import { giftPath, isRid, parseGift } from "@/lib/thought";

// A reader's page asks whether Omkar sent them a gift. Reads one small Blob file; no list().
const ACCESS = process.env.CLOUDJUMP_BLOB_ACCESS === "private" ? "private" : "public";
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(req: Request) {
  const rid = new URL(req.url).searchParams.get("rid");
  if (!isRid(rid)) return Response.json({ gift: null }, { status: 400, headers: NO_STORE });
  if (!process.env.BLOB_READ_WRITE_TOKEN) return Response.json({ gift: null }, { headers: NO_STORE });
  try {
    const r = await get(giftPath(rid), { access: ACCESS, useCache: false });
    if (!r || r.statusCode !== 200) return Response.json({ gift: null }, { headers: NO_STORE });
    return Response.json({ gift: parseGift(JSON.parse(await new Response(r.stream).text())) }, { headers: NO_STORE });
  } catch {
    return Response.json({ gift: null }, { headers: NO_STORE });
  }
}
