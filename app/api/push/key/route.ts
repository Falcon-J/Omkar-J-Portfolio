import { vapidPublicKey } from "@/lib/push";

// The public half of the site's push keys, used by the private /me page to subscribe.
export function GET() {
  return Response.json({ key: vapidPublicKey() });
}
