import { pingOwner, pushStatus } from "@/lib/push";

// "Send a test ping" on the private /me page. Shares the hourly cap with real pings.
export async function POST() {
  const r = await pingOwner({ title: "Test ping", body: "Pings from your site are working.", tag: "test" });
  return Response.json({ result: r }, { status: pushStatus[r] });
}
