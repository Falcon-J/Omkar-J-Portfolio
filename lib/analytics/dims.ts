// Coarse, bounded dimensions for analytics. Every function maps to a small fixed set of values,
// so counters stay capped no matter what a client sends. Nothing here identifies a person.

export type Dims = { dev: string; os: string; br: string; cty: string };

export function device(ua: string): string {
  if (/iPad|Tablet|Android(?!.*Mobile)/i.test(ua)) return "tablet";
  if (/Mobi|iPhone|iPod|Android/i.test(ua)) return "phone";
  return "desktop";
}

export function os(ua: string): string {
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  if (/Windows/i.test(ua)) return "windows";
  if (/Mac OS X|Macintosh/i.test(ua)) return "macos";
  if (/CrOS/i.test(ua)) return "chromeos";
  if (/Linux/i.test(ua)) return "linux";
  return "other";
}

export function browser(ua: string): string {
  if (/Edg\//i.test(ua)) return "edge";
  if (/SamsungBrowser/i.test(ua)) return "samsung";
  if (/OPR\/|Opera/i.test(ua)) return "opera";
  if (/Firefox|FxiOS/i.test(ua)) return "firefox";
  if (/Chrome|CriOS/i.test(ua)) return "chrome";
  if (/Safari/i.test(ua)) return "safari";
  return "other";
}

/** Vercel's x-vercel-ip-country header: a two-letter code, or "other". */
export const country = (code: string | null | undefined): string => (code && /^[A-Z]{2}$/.test(code) ? code : "other");

const SOURCES: [RegExp, string][] = [
  [/(^|\.)linkedin\.com$|^lnkd\.in$/, "linkedin"],
  [/(^|\.)github\.com$/, "github"],
  [/(^|\.)google\./, "google"],
  [/(^|\.)bing\.com$/, "bing"],
  [/(^|\.)duckduckgo\.com$/, "duckduckgo"],
  [/(^|\.)(x|twitter)\.com$|^t\.co$/, "x"],
  [/(^|\.)reddit\.com$/, "reddit"],
  [/(^|\.)ycombinator\.com$/, "hackernews"],
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)chatgpt\.com$|(^|\.)openai\.com$|(^|\.)claude\.ai$|(^|\.)perplexity\.ai$/, "ai assistant"],
];

/** The referring host as sent by the page (already reduced to a host name there). */
export function source(ref: unknown): string {
  if (typeof ref !== "string" || !ref) return "direct";
  const host = ref.toLowerCase().slice(0, 100);
  for (const [re, name] of SOURCES) if (re.test(host)) return name;
  return "other";
}

export function dims(ua: string, cty: string | null | undefined): Dims {
  return { dev: device(ua), os: os(ua), br: browser(ua), cty: country(cty) };
}
