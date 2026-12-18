import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import { check, fits, insert, parseBoard, score, type Entry } from "@/lib/cloudjump";

// Cloud jump leaderboard. One JSON file in the site's Vercel Blob store holds the top 10.
// Reads are cached for a few seconds; a write happens only when a run makes the top 10, and uses
// the file's ETag so two saves at the same moment can't overwrite each other.
// Stores a short name, score and time only. No IP addresses or other visitor details.
// Needs BLOB_READ_WRITE_TOKEN (set when a Blob store is connected to the project). Without it the
// game keeps a board on each visitor's own device and nothing here is called for writes.

const PATH = "cloudjump/board.json";
const ACCESS = process.env.CLOUDJUMP_BLOB_ACCESS === "private" ? "private" : "public";
const WRITES_PER_HOUR = 40; // per server instance; keeps Blob writes far inside the Hobby plan's budget

let cache: { board: Entry[]; at: number } | null = null;
let windowStart = 0, writes = 0;

const configured = () => !!process.env.BLOB_READ_WRITE_TOKEN;

async function read(fresh: boolean): Promise<{ board: Entry[]; etag?: string }> {
  if (!fresh && cache && Date.now() - cache.at < 15_000) return { board: cache.board };
  const r = await get(PATH, { access: ACCESS, useCache: !fresh });
  if (!r || r.statusCode !== 200) { cache = { board: [], at: Date.now() }; return { board: [] }; }
  const board = parseBoard(JSON.parse(await new Response(r.stream).text()));
  cache = { board, at: Date.now() };
  return { board, etag: r.blob.etag };
}

const view = (board: Entry[]) => board.map(({ n, s }) => ({ n, s }));

export async function GET() {
  if (!configured()) return Response.json({ live: false, board: [] });
  try {
    const { board } = await read(false);
    return Response.json({ live: true, board: view(board) }, { headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=120" } });
  } catch {
    return Response.json({ live: false, board: [] });
  }
}

export async function POST(req: Request) {
  if (!configured()) return Response.json({ error: "The board isn't set up yet." }, { status: 503 });
  let body: unknown = null;
  try { body = await req.json(); } catch {}
  const c = check(body);
  if ("error" in c) return Response.json({ error: c.error }, { status: 400 });
  const s = score(c.run);

  const now = Date.now();
  if (now - windowStart > 3_600_000) { windowStart = now; writes = 0; }

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const { board, etag } = await read(true);
      if (!fits(board, s)) return Response.json({ board: view(board), rank: 0 });
      if (writes >= WRITES_PER_HOUR) return Response.json({ error: "The board is busy. Try again in a while." }, { status: 429 });
      const { board: next, rank } = insert(board, { n: c.run.n, s, at: now });
      writes++;
      await put(PATH, JSON.stringify(next), {
        access: ACCESS, contentType: "application/json", addRandomSuffix: false, cacheControlMaxAge: 60,
        ...(etag ? { allowOverwrite: true, ifMatch: etag } : { allowOverwrite: false }),
      });
      cache = { board: next, at: Date.now() };
      return Response.json({ board: view(next), rank });
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError || (e as Error)?.message?.includes("already exists")) continue; // someone saved first: re-read and retry
      return Response.json({ error: "The board is busy. Try again in a moment." }, { status: 502 });
    }
  }
  return Response.json({ error: "The board is busy. Try again in a moment." }, { status: 409 });
}
