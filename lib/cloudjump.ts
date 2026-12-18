// Cloud jump leaderboard rules: shared by the API route and its tests.
// The board is one small JSON file in Vercel Blob: the top 10 runs, a short name and score only.

export type Entry = { n: string; s: number; at: number };
export type Run = { n: string; h: number; tr: number; gd: number; ms: number };

export const SIZE = 10;
export const NAME_MAX = 12;
// Names: 1 to 12 characters, capital letters and digits, single spaces between words, at least one letter.
// Old 3-letter initials still match, so boards saved before names got longer keep loading.
export const NAME_RE = /^(?=.*[A-Z])[A-Z0-9]+( [A-Z0-9]+)*$/;
export const tidyName = (v: string) => v.toUpperCase().replace(/[^A-Z0-9 ]/g, "").replace(/ +/g, " ").trim();
// Short words are only blocked as a whole word (so CLASSIC and BASS stay fine); long ones anywhere,
// after undoing the usual digit swaps (0->O, 1->I, 3->E, 4->A, 5->S, 7->T) and dropping spaces.
const BAD_WORD = /^(ASS|FUK|FUC|FCK|SEX|CUM|DIK|DIC|KKK|NIG|FAG|TIT|POO|WTF|XXX|STD|GAY|HOE|PUSSY|ANUS|ANAL|PORN|NAZI|DICK|COCK|TITS|SHIT|PISS)$/;
const BAD_PART = /FUCK|FUK|SHIT|CUNT|NIGG|NIGA|FAGG|BITCH|WHORE|SLUT|RAPE|PENIS|VAGINA|BOOB|DILDO|HITLER|NAZI|RETARD|WANK|TWAT|PORN|PUSSY|COCK|DICKH|ASSHOLE|MOTHERF|KILLYOU|KYS/;
const unleet = (s: string) => s.replace(/0/g, "O").replace(/1/g, "I").replace(/3/g, "E").replace(/4/g, "A").replace(/5/g, "S").replace(/7/g, "T");
export const rude = (n: string) => n.split(" ").some(w => BAD_WORD.test(w) || BAD_WORD.test(unleet(w))) || BAD_PART.test(unleet(n.replace(/ /g, "")));

// The fastest a run can honestly climb or collect. Measured from the game: a perfect climb is
// about 6 m/s and a treat sits above roughly one cloud in three (a cloud every 2 to 5 m).
// The limits are well above that, so real runs always pass and made-up ones don't.
const MAX_M_PER_S = 12;
const MAX_ITEMS_PER_M = 1 / 3;

export const score = (r: Pick<Run, "h" | "tr" | "gd">) => r.h + r.tr * 10 + r.gd * 50;

export function check(body: unknown): { run: Run } | { error: string } {
  const b = body as Partial<Record<keyof Run, unknown>> | null;
  if (!b || typeof b !== "object") return { error: "Bad request." };
  const n = typeof b.n === "string" ? tidyName(b.n) : "";
  if (!n || n.length > NAME_MAX || !NAME_RE.test(n)) return { error: `Use 1 to ${NAME_MAX} letters or numbers.` };
  if (rude(n)) return { error: "Try a different name." };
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
    .filter((e): e is Entry => !!e && typeof e.n === "string" && e.n.length <= NAME_MAX && NAME_RE.test(e.n) && Number.isInteger(e.s) && e.s >= 0 && typeof e.at === "number")
    .sort((a, b) => b.s - a.s || a.at - b.at)
    .slice(0, SIZE);
}
