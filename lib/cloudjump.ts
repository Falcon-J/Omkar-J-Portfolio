// Cloud jump leaderboard rules: shared by the API route and its tests.
// The board is one small JSON file in Vercel Blob: the top 10 runs, initials and score only.

export type Entry = { n: string; s: number; at: number };
export type Run = { n: string; h: number; tr: number; gd: number; ms: number };

export const SIZE = 10;
const BAD = /^(ASS|FUK|FUC|FCK|SEX|CUM|DIK|DIC|KKK|NIG|FAG|TIT|POO|WTF|XXX)$/;

// The fastest a run can honestly climb or collect. Measured from the game: a perfect climb is
// about 6 m/s and a treat sits above roughly one cloud in three (a cloud every 2 to 5 m).
// The limits are well above that, so real runs always pass and made-up ones don't.
const MAX_M_PER_S = 12;
const MAX_ITEMS_PER_M = 1 / 3;

export const score = (r: Pick<Run, "h" | "tr" | "gd">) => r.h + r.tr * 10 + r.gd * 50;

export function check(body: unknown): { run: Run } | { error: string } {
  const b = body as Partial<Record<keyof Run, unknown>> | null;
  if (!b || typeof b !== "object") return { error: "Bad request." };
  const n = typeof b.n === "string" ? b.n.trim().toUpperCase() : "";
  if (!/^[A-Z]{1,3}$/.test(n)) return { error: "Use 1 to 3 letters." };
  if (BAD.test(n)) return { error: "Try different letters." };
  const int = (v: unknown, max: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max ? (v as number) : null);
  const h = int(b.h, 100_000), tr = int(b.tr, 10_000), gd = int(b.gd, 10_000), ms = int(b.ms, 86_400_000);
  if (h === null || tr === null || gd === null || ms === null) return { error: "Bad request." };
  if (ms < 1000 || h > (ms / 1000) * MAX_M_PER_S + 5 || tr + gd > h * MAX_ITEMS_PER_M + 3 || gd > tr / 2 + 2) {
    return { error: "That run doesn't add up." };
  }
  return { run: { n, h, tr, gd, ms } };
}

// Insert a run into a board: highest first, ties keep the earlier run on top.
export function insert(board: Entry[], e: Entry): { board: Entry[]; rank: number } {
  const next = [...board, e].sort((a, b) => b.s - a.s || a.at - b.at).slice(0, SIZE);
  return { board: next, rank: next.indexOf(e) + 1 };
}

export function fits(board: Entry[], s: number) {
  return s > 0 && (board.length < SIZE || s > board[board.length - 1].s);
}

export function parseBoard(raw: unknown): Entry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((e): e is Entry => !!e && typeof e.n === "string" && /^[A-Z]{1,3}$/.test(e.n) && Number.isInteger(e.s) && e.s >= 0 && typeof e.at === "number")
    .sort((a, b) => b.s - a.s || a.at - b.at)
    .slice(0, SIZE);
}
