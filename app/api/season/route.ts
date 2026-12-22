import { get } from "@vercel/blob";
import { PATH, parseStored } from "@/lib/seasons";

// Public: the seasonal effects schedule the home page reads once per visit.
// The CDN keeps it for 5 minutes, so a save in /me shows on the site within about 5 minutes,
// and the Blob store sees at most a few reads an hour. No file, or no store: { on: true, seasons: null },
// which tells the page to use its built-in dates.
const ACCESS = process.env.CLOUDJUMP_BLOB_ACCESS === "private" ? "private" : "public";
const CACHE = { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" };

export async function GET() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return Response.json({ on: true, seasons: null }, { headers: CACHE });
  try {
    const r = await get(PATH, { access: ACCESS });
    if (!r || r.statusCode !== 200) return Response.json({ on: true, seasons: null }, { headers: CACHE });
    const c = parseStored(JSON.parse(await new Response(r.stream).text()));
    return Response.json({ on: c.on, seasons: c.seasons }, { headers: CACHE });
  } catch {
    return Response.json({ on: true, seasons: null }, { headers: { "Cache-Control": "public, s-maxage=60" } });
  }
}
