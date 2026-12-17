import { del, get, list, put } from "@vercel/blob";
import { isSegment, mergeSegment, monthKey, prune, type Segment } from "@/lib/analytics/crdt";
import { ACCESS, SEG_PREFIX, SNAP_PATH, configured, readSnapshot } from "@/lib/analytics/store";

// Daily compaction (vercel.json cron). Lists every segment, max-merges them into the snapshot,
// writes the snapshot, then deletes only the segments it listed. Running it twice, or while new
// segments land, is safe: merges are idempotent and unlisted segments wait for the next run.
export const maxDuration = 60;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const ok = secret ? req.headers.get("authorization") === `Bearer ${secret}` : (req.headers.get("user-agent") ?? "").startsWith("vercel-cron/");
  if (!ok) return new Response("Unauthorized", { status: 401 });
  if (!configured()) return Response.json({ skipped: "no Blob store connected" });

  const now = Date.now();
  const blobs: { url: string; pathname: string }[] = [];
  let cursor: string | undefined, lists = 0;
  do {
    const r = await list({ prefix: SEG_PREFIX, cursor, limit: 1000 });
    lists++;
    blobs.push(...r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);

  let snap = await readSnapshot(0);
  const merged: string[] = [];
  for (const b of blobs) {
    try {
      const r = await get(b.pathname, { access: ACCESS, useCache: false });
      if (!r || r.statusCode !== 200) continue;
      const seg: unknown = JSON.parse(await new Response(r.stream).text());
      if (isSegment(seg)) snap = mergeSegment(snap, seg as Segment);
      merged.push(b.url);
    } catch {} // unreadable now: leave it for the next run
  }

  const month = monthKey(now);
  const writes = (snap.budget.month === month ? snap.budget.writes : 0) + blobs.length + lists + 1; // segments + list calls + this snapshot
  snap = prune({ ...snap, at: now, budget: { month, writes } }, now);
  await put(SNAP_PATH, JSON.stringify(snap), {
    access: ACCESS, contentType: "application/json", addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 300,
  });
  for (let i = 0; i < merged.length; i += 100) await del(merged.slice(i, i + 100)); // deletes are free on Blob

  return Response.json({ segments: blobs.length, merged: merged.length, writesThisMonth: writes, days: Object.keys(snap.days).length });
}
