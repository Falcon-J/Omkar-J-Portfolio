import { pingOwner, pushStatus } from "@/lib/push";

// Pings Omkar's phone (the site's own web push, set up on /me) when a visitor opens the thought of the day.
// The client sends at most one ping per visitor per thought; lib/push caps pings per instance per hour.
// No visitor details (IP, user agent, location) are forwarded.
export async function POST(req: Request) {
  let date = "";
  try {
    const body = await req.json();
    if (typeof body?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date)) date = body.date;
  } catch {}
  if (!date) return Response.json({ ok: false }, { status: 400 });

  const r = await pingOwner({
    title: "Someone read your thought of the day",
    body: `Your thought from ${date} was just opened on the portfolio.`,
    tag: "thought",
    url: "/#contact",
  });
  return Response.json({ result: r }, { status: pushStatus[r] });
}
