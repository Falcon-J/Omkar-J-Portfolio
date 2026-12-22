import { getCache } from "@vercel/functions";
import { put } from "@vercel/blob";
import { markSaved, transcriptOf, type Store } from "@/lib/chat";

// The live chat's store: Vercel Runtime Cache on Vercel. Off Vercel (local dev) one in-memory map shared
// by every route through globalThis, since dev bundles each route separately and @vercel/functions'
// own fallback would give each route its own empty cache.
type Entry = { v: unknown; until: number };
const g = globalThis as unknown as { __chatMem?: Map<string, Entry> };
const local: Store = {
  async get(k) { const m = (g.__chatMem ??= new Map()), e = m.get(k); if (!e || e.until < Date.now()) { m.delete(k); return null; } return structuredClone(e.v); },
  async set(k, v, o) { (g.__chatMem ??= new Map()).set(k, { v: structuredClone(v), until: Date.now() + (o?.ttl ?? 3600) * 1000 }); },
  async delete(k) { g.__chatMem?.delete(k); },
};
export const chatStore = (): Store => (process.env.VERCEL ? getCache({ namespace: "omkar-chat" }) : local);

const ACCESS = process.env.CLOUDJUMP_BLOB_ACCESS === "private" ? "private" : "public"; // the site's one Blob store

/** Writes the transcript of a chat that ended, if it has none yet. Marked saved only after the write worked, so a failed one is tried again. */
export async function saveIfEnded(s: Store, rid: string, now: number): Promise<void> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return;
  try {
    const t = await transcriptOf(s, rid, now);
    if (!t) return;
    await put(t.path, t.body, { access: ACCESS, contentType: "application/json", addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 60 });
    await markSaved(s, rid, t.start);
  } catch {}
}
