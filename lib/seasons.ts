// Seasonal effects schedule saved from the /me app: one small JSON file in the Blob store.
// The home page reads it through /api/season; /me writes it through /api/season-admin.
// Pieces are names from a fixed library drawn in public/stella/seasons.js, never code or HTML,
// so a typo in /me can't break the page. Keep these lists in step with public/stella/seasons-data.js.

export const PATH = "site/seasons.json";
export const PIECES = {
  sky: ["none", "snow", "fireworks", "kites", "tricolour", "gulal", "lanterns", "petals", "crescent", "moon", "sun"],
  stella: ["none", "santa", "party", "garland", "splash", "rakhi", "feather", "dandiya"],
  patio: ["none", "snowlights", "lights", "trilights", "diyas", "kandil", "rangoli", "pookalam", "toran", "gudi", "modak", "bonfire", "wheat", "splash", "handi"],
} as const;
export const MAX_SEASONS = 60;

export type Season = { id: string; name: string; from: string; to: string; sky: string; stella: string; patio: string; greet: string; check?: 1 };
export type Config = { on: boolean; seasons: Season[] | null; at?: number };

const FULL = /^\d{4}-\d{2}-\d{2}$/, ANNUAL = /^\d{2}-\d{2}$/, ID = /^[a-z0-9-]{1,40}$/;
const text = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const t = v.replace(/[\u0000-\u001f\u007f<>]/g, "").trim();
  return t.length <= max ? t : null;
};
const validDay = (s: string) => {
  const [m, d] = s.slice(-5).split("-").map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  if (FULL.test(s)) return !isNaN(Date.parse(s + "T00:00:00Z")) && new Date(s + "T00:00:00Z").toISOString().startsWith(s);
  return true;
};

/** One season from /me, cleaned; null if anything is off. */
export function checkSeason(v: unknown): Season | null {
  const b = (v ?? {}) as Record<string, unknown>;
  const id = typeof b.id === "string" && ID.test(b.id) ? b.id : null;
  const name = text(b.name, 40), greet = text(b.greet ?? "", 40);
  if (!id || !name || greet === null) return null;
  const from = typeof b.from === "string" ? b.from : "", to = typeof b.to === "string" ? b.to : "";
  const full = FULL.test(from) && FULL.test(to), annual = ANNUAL.test(from) && ANNUAL.test(to);
  const unset = from === "" && to === "";
  if (!full && !annual && !unset) return null;
  if (!unset && (!validDay(from) || !validDay(to))) return null;
  if (full && to < from) return null;
  if (full && Date.parse(to) - Date.parse(from) > 31 * 864e5) return null; // a window is a few days, not months
  const pick = (k: keyof typeof PIECES) => (typeof b[k] === "string" && (PIECES[k] as readonly string[]).includes(b[k] as string) ? (b[k] as string) : null);
  const sky = pick("sky"), stella = pick("stella"), patio = pick("patio");
  if (!sky || !stella || !patio) return null;
  return { id, name, from, to, sky, stella, patio, greet, ...(b.check === 1 ? { check: 1 as const } : {}) };
}

/** The whole schedule from /me; null if any season is invalid or ids repeat. */
export function checkConfig(v: unknown): Config | null {
  const b = (v ?? {}) as Record<string, unknown>;
  if (typeof b.on !== "boolean") return null;
  if (b.seasons === null) return { on: b.on, seasons: null };
  if (!Array.isArray(b.seasons) || b.seasons.length > MAX_SEASONS) return null;
  const out: Season[] = [], ids = new Set<string>();
  for (const s of b.seasons) { const c = checkSeason(s); if (!c || ids.has(c.id)) return null; ids.add(c.id); out.push(c); }
  return { on: b.on, seasons: out };
}

/** What the page reads back. A missing or broken file means "on, with the built-in dates". */
export function parseStored(v: unknown): Config {
  const c = checkConfig(v);
  return c ? { ...c, at: typeof (v as { at?: unknown })?.at === "number" ? (v as { at: number }).at : undefined } : { on: true, seasons: null };
}
