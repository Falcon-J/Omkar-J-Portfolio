// Passcode lock for Omkar's private pages (/me and anything under it) and the test ping.
// ME_PASSCODE lives in Vercel; a valid cookie is an HMAC of a fixed label with that passcode,
// so changing ME_PASSCODE signs every device out. Works in the edge middleware and in route handlers.

export const ME_COOKIE = "me_key";
const LABEL = "omkar-me-v1";

async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig), b => b.toString(16).padStart(2, "0")).join("");
}

function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function cookieFor(passcode: string): Promise<string> {
  return hmac(passcode, LABEL);
}

// trimmed, so a stray space or newline pasted into Vercel doesn't break the passcode
const secret = () => (process.env.ME_PASSCODE || "").trim();

export async function isUnlocked(cookie: string | undefined): Promise<boolean> {
  const pass = secret();
  if (!pass || !cookie) return false;
  return same(cookie, await cookieFor(pass));
}

export async function passcodeMatches(given: string): Promise<boolean> {
  const pass = secret();
  if (!pass || typeof given !== "string") return false;
  given = given.trim();
  // compare HMACs so the timing doesn't depend on where the strings differ
  return same(await hmac(pass, "check:" + given), await hmac(pass, "check:" + pass));
}
