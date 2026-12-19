// Runs once when a server instance starts. Vercel names a connected Blob store's token
// BLOB_READ_WRITE_TOKEN unless the store was connected with a custom prefix (e.g. STORE_READ_WRITE_TOKEN).
// The site's code and @vercel/blob read BLOB_READ_WRITE_TOKEN, so map a prefixed one onto it.
export function register() {
  if (process.env.BLOB_READ_WRITE_TOKEN) return;
  for (const [k, v] of Object.entries(process.env)) {
    if (k.endsWith("_READ_WRITE_TOKEN") && typeof v === "string" && v.startsWith("vercel_blob_rw_")) {
      process.env.BLOB_READ_WRITE_TOKEN = v;
      return;
    }
  }
}
