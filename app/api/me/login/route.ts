import { ME_COOKIE, cookieFor, passcodeMatches } from "@/lib/me-auth";

// Unlocks /me on this device. A few tries per 10 minutes per server instance, to slow guessing.
const MAX_TRIES = 8;
let windowStart = 0;
let tries = 0;

export async function POST(req: Request) {
  const pass = (process.env.ME_PASSCODE || "").trim();
  if (!pass) return Response.json({ result: "not-configured" }, { status: 503 });

  const now = Date.now();
  if (now - windowStart > 600_000) { windowStart = now; tries = 0; }
  if (++tries > MAX_TRIES) return Response.json({ result: "slow-down" }, { status: 429 });

  let given = "";
  try { given = String((await req.json())?.passcode ?? ""); } catch {}
  if (!(await passcodeMatches(given))) return Response.json({ result: "wrong" }, { status: 401 });

  const value = await cookieFor(pass);
  return new Response(JSON.stringify({ result: "ok" }), {
    headers: {
      "content-type": "application/json",
      "set-cookie": `${ME_COOKIE}=${value}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Strict`,
    },
  });
}
