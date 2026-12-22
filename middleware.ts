import { NextResponse, type NextRequest } from "next/server";
import { ME_COOKIE, isUnlocked } from "@/lib/me-auth";

// Private area: /me (and future pages under it), the test ping, the thought gift panel API and the chat admin API need the passcode cookie.
// The push worker, the app manifest and the app icons stay open: the browser fetches them without
// the cookie (manifests load with credentials omitted), and they hold no private data.
const PUBLIC = new Set(["/me/sw.js", "/me/manifest.webmanifest", "/me/icon-192.png", "/me/icon-512.png", "/me/icon-maskable-512.png", "/me/apple-touch-icon.png"]);

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.has(pathname)) return NextResponse.next();
  if (await isUnlocked(req.cookies.get(ME_COOKIE)?.value)) return NextResponse.next();

  if (pathname.startsWith("/api/")) return NextResponse.json({ result: "locked" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/me-lock.html";
  const res = NextResponse.rewrite(url);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export const config = { matcher: ["/me", "/me/:path*", "/api/push/test", "/api/push/subscribe", "/api/thought-admin", "/api/chat-admin", "/api/season-admin"] };
