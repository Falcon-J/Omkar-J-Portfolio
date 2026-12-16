import { after } from "next/server";
import { HLL_ERROR, dayKey, gValue, hllCount, hllDecode, mergeSegment } from "@/lib/analytics/crdt";
import { MONTHLY_WRITE_LIMIT, configured, instanceInfo, localSegment, maybeFlush, parseEvents, readSnapshot, record } from "@/lib/analytics/store";

// First-party analytics. POST: one beacon per visit from the Stella page. GET: the merged numbers.
// How it works: lib/analytics/store.ts (per-instance counting and flushes), lib/analytics/crdt.ts (merges),
// app/api/analytics/compact (the daily merge).

export async function POST(req: Request) {
  let body: unknown = null;
  try { body = JSON.parse(await req.text()); } catch {}
  const ev = parseEvents(body);
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  record(ip, req.headers.get("user-agent") ?? "", ev);
  after(() => maybeFlush()); // runs after the response is sent; a failed flush never slows the visitor
  return new Response(null, { status: 204 });
}

export async function GET() {
  const now = Date.now();
  const snap = await readSnapshot(60_000);
  const merged = mergeSegment(snap, localSegment(now)); // the snapshot plus this instance's unflushed counts
  const today = dayKey(now), from = dayKey(now - 29 * 864e5);
  const recent = Object.entries(merged.days).filter(([d]) => d >= from);
  const sum = (metric: string) => recent.reduce((s, [, d]) => s + gValue(d.c[metric]), 0);
  const opens: Record<string, number> = {};
  for (const [, d] of recent) for (const [k, c] of Object.entries(d.c)) if (k.startsWith("open:")) opens[k.slice(5)] = (opens[k.slice(5)] ?? 0) + gValue(c);
  const t = merged.days[today];
  const inst = instanceInfo();
  return Response.json({
    live: configured(),
    today: { visitors: t ? hllCount(hllDecode(t.hll)) : 0, views: t ? gValue(t.c.views) : 0 },
    last30: {
      visitorDays: recent.reduce((s, [, d]) => s + hllCount(hllDecode(d.hll)), 0),
      views: sum("views"), pets: sum("pets"), games: sum("games"),
      topProjects: Object.entries(opens).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => ({ id, n })),
    },
    visitorError: HLL_ERROR,
    system: {
      snapshotAt: snap.at || null,
      instance: inst.id, instanceSeq: inst.seq, instanceUnflushed: inst.unflushed, shedding: inst.shedding,
      writesThisMonth: snap.budget.writes, writeLimit: MONTHLY_WRITE_LIMIT,
      instancesMerged: Object.keys(snap.seen).length,
    },
  }, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
}
