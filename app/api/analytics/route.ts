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
  record(ip, req.headers.get("user-agent") ?? "", ev, req.headers.get("x-vercel-ip-country"));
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
  // breakdowns: share of page views per value, top 5 plus "other"
  const group = (prefix: string) => {
    const m: Record<string, number> = {};
    for (const [, d] of recent) for (const [k, c] of Object.entries(d.c)) if (k.startsWith(prefix)) m[k.slice(prefix.length)] = (m[k.slice(prefix.length)] ?? 0) + gValue(c);
    const rows = Object.entries(m).sort((a, b) => b[1] - a[1]);
    const top = rows.filter(([k]) => k !== "other").slice(0, 5), rest = rows.reduce((s, r) => s + r[1], 0) - top.reduce((s, r) => s + r[1], 0);
    return rest > 0 ? [...top, ["other", rest] as [string, number]] : top;
  };
  const series = Array.from({ length: 30 }, (_, i) => { const d = merged.days[dayKey(now - (29 - i) * 864e5)]; return d ? hllCount(hllDecode(d.hll)) : 0; });
  const all = Object.values(merged.days), allSum = (m: string) => all.reduce((s, d) => s + gValue(d.c[m]), 0);
  const inst = instanceInfo();
  return Response.json({
    live: configured(),
    today: { visitors: t ? hllCount(hllDecode(t.hll)) : 0, views: t ? gValue(t.c.views) : 0 },
    last30: {
      visitorDays: recent.reduce((s, [, d]) => s + hllCount(hllDecode(d.hll)), 0),
      views: sum("views"), pets: sum("pets"), games: sum("games"),
      series, dur: sum("dur"),
      devices: group("dev:"), os: group("os:"), browsers: group("br:"), countries: group("cty:"), sources: group("src:"),
      funnel: { visits: sum("views"), projects: sum("f:projects"), open: sum("f:open"), contact: sum("f:contact"), game: sum("f:game"), all9: sum("f:all9") },
      goals: { resume: sum("f:resume"), email: sum("f:email"), profile: sum("f:profile"), code: sum("f:code") },
      topProjects: Object.entries(opens).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => ({ id, n })),
    },
    retained: { pets: allSum("pets"), games: allSum("games"), all9: allSum("f:all9"), days: all.length },
    visitorError: HLL_ERROR,
    system: {
      snapshotAt: snap.at || null,
      instance: inst.id, instanceSeq: inst.seq, instanceUnflushed: inst.unflushed, shedding: inst.shedding,
      writesThisMonth: snap.budget.writes, writeLimit: MONTHLY_WRITE_LIMIT,
      instancesMerged: Object.keys(snap.seen).length,
    },
  }, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
}
