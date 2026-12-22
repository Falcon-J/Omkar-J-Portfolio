// Stella's paw card: a trading card Omkar sends a reader, who can sign the back. Rules shared by the API routes and
// their tests. Two tiny Blob files per reader; the signature is written once:
//   tod/p/<rid>.json -> { at }        the card was sent
//   tod/s/<rid>.json -> { at, sig }   the reader signed it
// A signature is a 72 x 24 grid of on/off pixels in 432 hex characters, so nothing but a small drawing can be sent.

export const P_PREFIX = "tod/p/";
export const S_PREFIX = "tod/s/";
export type Card = { at: number; sig?: string; signedAt?: number };

export const cardPath = (rid: string) => `${P_PREFIX}${rid}.json`;
export const signPath = (rid: string) => `${S_PREFIX}${rid}.json`;

/** A usable signature: the right size, and neither blank nor solid black. */
export const isSig = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{432}$/.test(v) && !/^0*$/.test(v) && !/^f*$/.test(v);

/** What the reader's page and the inbox get, from the two files as read. */
export function parseCard(card: unknown, sign: unknown): Card | null {
  const c = card as { at?: unknown } | null, s = sign as { at?: unknown; sig?: unknown } | null;
  if (!c || typeof c.at !== "number") return null;
  return s && isSig(s.sig) && typeof s.at === "number" ? { at: c.at, sig: s.sig, signedAt: s.at } : { at: c.at };
}

/** tod/p/<rid>.json or tod/s/<rid>.json -> the reader, for the inbox's listing. */
export function parseCardPath(pathname: string): { rid: string; signed: boolean } | null {
  const m = pathname.match(/^tod\/([ps])\/([a-f0-9]{8})\.json$/);
  return m ? { rid: m[2], signed: m[1] === "s" } : null;
}

export const pingForSign = (rid: string) => ({ title: `Reader ${rid.slice(0, 3)} signed Stella's card`, body: "It's in your inbox.", tag: "card-" + rid, url: "/me#chat-" + rid });
