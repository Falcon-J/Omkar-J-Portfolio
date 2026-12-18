import { getCache } from "@vercel/functions";
import { put } from "@vercel/blob";
import { takeTranscript, type Store } from "@/lib/chat";

// The live chat's store: Vercel Runtime Cache on Vercel, an in-memory map in local dev.
export const chatStore = (): Store => getCache({ namespace: "omkar-chat" });

const ACCESS = process.env.CLOUDJUMP_BLOB_ACCESS === "private" ? "private" : "public"; // the site's one Blob store

/** Writes the transcript of a chat that just ended, once. One Blob write per chat. */
export async function saveIfEnded(s: Store, rid: string, now: number): Promise<void> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return;
  try {
    const t = await takeTranscript(s, rid, now);
    if (t) await put(t.path, t.body, { access: ACCESS, contentType: "application/json", addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 60 });
  } catch {}
}
