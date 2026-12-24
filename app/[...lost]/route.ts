import { readFile } from "node:fs/promises";
import path from "node:path";

// Every address nothing else answers lands here. The page is plain HTML like the rest of the site,
// and a route handler can send it with a real 404 (a rewrite to a file in public/ would say 200).
const page = readFile(path.join(process.cwd(), "app/[...lost]/page.html"), "utf8");

export async function GET() {
  return new Response(await page, {
    status: 404,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=3600", "X-Robots-Tag": "noindex" },
  });
}
