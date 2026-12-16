// Pings Omkar's phone (ntfy push) when a visitor opens the thought of the day.
// The client sends at most one ping per visitor per thought; this route also caps pings per instance per hour.
// No visitor details (IP, user agent, location) are forwarded.

const LIMIT_PER_HOUR = 30;
let windowStart = 0;
let count = 0;

export async function POST(req: Request) {
  const topic = process.env.NTFY_TOPIC;
  if (!topic) return Response.json({ ok: false }, { status: 503 });

  let date = "";
  try {
    const body = await req.json();
    if (typeof body?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date)) date = body.date;
  } catch {}
  if (!date) return Response.json({ ok: false }, { status: 400 });

  const now = Date.now();
  if (now - windowStart > 3_600_000) { windowStart = now; count = 0; }
  if (++count > LIMIT_PER_HOUR) return Response.json({ ok: false }, { status: 429 });

  try {
    const res = await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
      method: "POST",
      headers: { Title: "Someone read your thought of the day", Tags: "speech_balloon", Priority: "default" },
      body: `Your thought from ${date} was just opened on the portfolio.`,
    });
    return Response.json({ ok: res.ok }, { status: res.ok ? 200 : 502 });
  } catch {
    return Response.json({ ok: false }, { status: 502 });
  }
}
