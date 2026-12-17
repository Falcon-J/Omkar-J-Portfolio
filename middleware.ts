import { NextResponse, type NextRequest } from "next/server";
import { ME_COOKIE, isUnlocked } from "@/lib/me-auth";

// Private area: /me (and future pages under it), the test ping and the thought gift panel API need the passcode cookie.
// /me/sw.js stays open so the phone's push worker can update; it holds no private data.
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === "/me/sw.js") return NextResponse.next();
  if (await isUnlocked(req.cookies.get(ME_COOKIE)?.value)) return NextResponse.next();

  if (pathname.startsWith("/api/")) return NextResponse.json({ result: "locked" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/me-lock.html";
  const res = NextResponse.rewrite(url);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export const config = { matcher: ["/me", "/me/:path*", "/api/push/test", "/api/thought-admin"] };
