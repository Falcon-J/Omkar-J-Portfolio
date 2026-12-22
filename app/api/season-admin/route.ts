import { get, put } from "@vercel/blob";
import { PATH, checkConfig, parseStored } from "@/lib/seasons";

// Private (passcode cookie, see middleware): the /me Seasons sheet reads and saves the schedule.
// A save is one Blob write of one small file. seasons: null means "use the site's built-in dates".
const ACCESS = process.env.CLOUDJUMP_BLOB_ACCESS === "private" ? "private" : "public";
const NO_STORE = { "Cache-Control": "no-store" };
const WRITES_PER_HOUR = 30; // per server instance, far inside the Hobby Blob budget
let windowStart = 0, writes = 0;

export async function GET() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return Response.json({ live: false, on: true, seasons: null }, { headers: NO_STORE });
  try {
    const r = await get(PATH, { access: ACCESS, useCache: false });
    if (!r || r.statusCode !== 200) return Response.json({ live: true, on: true, seasons: null }, { headers: NO_STORE });
    const c = parseStored(JSON.parse(await new Response(r.stream).text()));
    return Response.json({ live: true, ...c }, { headers: NO_STORE });
  } catch {
    return Response.json({ live: false, on: true, seasons: null }, { status: 502, headers: NO_STORE });
  }
}

export async function POST(req: Request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return Response.json({ saved: false, error: "no store" }, { status: 503, headers: NO_STORE });
  const c = checkConfig(await req.json().catch(() => null));
  if (!c) return Response.json({ saved: false, error: "invalid" }, { status: 400, headers: NO_STORE });
  const now = Date.now();
  if (now - windowStart > 3_600_000) { windowStart = now; writes = 0; }
  if (++writes > WRITES_PER_HOUR) return Response.json({ saved: false, error: "too many saves" }, { status: 429, headers: NO_STORE });
  try {
    const at = Date.now();
    await put(PATH, JSON.stringify({ ...c, at }), { access: ACCESS, contentType: "application/json", addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 60 });
    return Response.json({ saved: true, at }, { headers: NO_STORE });
  } catch {
    return Response.json({ saved: false, error: "store" }, { status: 502, headers: NO_STORE });
  }
}
