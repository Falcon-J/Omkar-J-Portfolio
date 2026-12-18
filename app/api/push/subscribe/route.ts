import { currentSubscription, fingerprint, parseSubscription, saveSubscription } from "@/lib/push";

// Private (passcode cookie, see middleware). The /me app checks whether the site has this phone's
// current push subscription (GET compares a fingerprint, no Blob write) and saves it when it doesn't.
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET() {
  return Response.json({ fp: await fingerprint(await currentSubscription()) }, { headers: NO_STORE });
}

export async function POST(req: Request) {
  let body: unknown = null;
  try { body = await req.json(); } catch {}
  const sub = parseSubscription((body as { subscription?: unknown } | null)?.subscription);
  if (!sub) return Response.json({ result: "bad" }, { status: 400, headers: NO_STORE });
  const r = await saveSubscription(sub);
  return Response.json({ result: r, fp: await fingerprint(sub) }, { status: r === "saved" ? 200 : r === "no-store" ? 503 : 502, headers: NO_STORE });
}
