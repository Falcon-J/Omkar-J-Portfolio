import { vapidPublicKey } from "@/lib/push";

// What the site is connected to, as yes/no only (no names or values), for checking a deploy.
export function GET() {
  return Response.json(
    { blob: !!process.env.BLOB_READ_WRITE_TOKEN, pushKeys: !!vapidPublicKey() && !!process.env.VAPID_PRIVATE_KEY, passcode: !!(process.env.ME_PASSCODE || "").trim() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
