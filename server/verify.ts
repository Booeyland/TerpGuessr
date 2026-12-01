/**
 * Server-side score verification. Scores are recomputed from raw inputs
 * against the bundled datasets; client-claimed totals are ignored.
 *
 * Note: imports use explicit .js extensions so Vercel's Node ESM runtime can
 * resolve them after TypeScript compilation.
 */
import starterData from "../src/locations.json" with { type: "json" };
import {
  easternDay,
  hasCameraPosition,
  makeResult,
  selectLocations,
} from "../src/logic.js";
import { bundledMysteries } from "../src/detective/bank.js";
import {
  chooseMysteries,
  clueScore,
  normalize,
} from "../src/detective/logic.js";
import type { CampusLocation, Mode } from "../src/types";

const starter = starterData as CampusLocation[];
const locationById = new Map(starter.map((l) => [l.id, l]));
const mysteryById = new Map(bundledMysteries.map((m) => [m.id, m]));

export class InvalidSubmission extends Error {}
const fail = (message: string): never => {
  throw new InvalidSubmission(message);
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export function dayBefore(day: string) {
  return new Date(Date.parse(day + "T12:00:00Z") - 86400000)
    .toISOString()
    .slice(0, 10);
}
/** Monday of the Eastern-time week containing `day`. */
export function weekStart(day: string) {
  const d = new Date(day + "T12:00:00Z");
  const offset = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - offset * 86400000).toISOString().slice(0, 10);
}
/** A daily started just before midnight may finish just after it. */
function checkDailyDay(day: unknown, now: number) {
  const today = easternDay(new Date(now));
  if (
    typeof day !== "string" ||
    !DAY.test(day) ||
    (day !== today && day !== dayBefore(today))
  )
    fail("This daily challenge has closed.");
  return day as string;
}

export interface Verified {
  game: "terpguessr" | "detective";
  mode: string;
  day: string;
  score: number;
}

export function verifyTerpGuessr(
  body: Record<string, unknown>,
  now: number,
): Verified {
  const mode = body.mode as Mode;
  if (!["classic", "daily", "speed", "hard"].includes(mode))
    fail("Only Classic, Daily, Speed, and Hard games are ranked.");
  const rounds = body.rounds;
  if (!Array.isArray(rounds) || rounds.length !== 5)
    fail("A ranked game has five rounds.");
  const day =
    mode === "daily" ? checkDailyDay(body.day, now) : easternDay(new Date(now));
  const sites = new Set<string>();
  let score = 0;
  const ids: string[] = [];
  for (const raw of rounds as Record<string, unknown>[]) {
    const location = locationById.get(String(raw?.id));
    if (!location || !location.enabled || !hasCameraPosition(location))
      fail("Custom or retired locations aren't eligible for the leaderboard.");
    const l = location as CampusLocation;
    if (mode === "hard" && l.difficulty !== "hard")
      fail("Hard mode uses hard locations only.");
    const site = l.siteId || l.id;
    if (sites.has(site)) fail("Locations repeat.");
    sites.add(site);
    ids.push(l.id);
    const g = raw.guess as { lat?: unknown; lng?: unknown } | null;
    let guess = null;
    if (g !== null && g !== undefined) {
      if (
        typeof g !== "object" ||
        !Number.isFinite(g.lat) ||
        !Number.isFinite(g.lng)
      )
        fail("Invalid guess.");
      guess = { lat: Number(g.lat), lng: Number(g.lng) };
    }
    score += makeResult(l, guess).score;
  }
  if (mode === "daily") {
    const expected = selectLocations(starter, "daily", day).map((l) => l.id);
    if (expected.join() !== ids.join())
      fail("That isn't today's daily challenge.");
  }
  return { game: "terpguessr", mode, day, score };
}

export function verifyDetective(
  body: Record<string, unknown>,
  now: number,
): Verified {
  const mode = String(body.mode);
  if (!["classic", "daily", "speed", "hard"].includes(mode))
    fail("Only Classic, Daily, Speed, and Hard investigations are ranked.");
  const rounds = body.rounds;
  const count = mode === "daily" ? 1 : 5;
  if (!Array.isArray(rounds) || rounds.length !== count)
    fail(`A ranked investigation has ${count} case${count === 1 ? "" : "s"}.`);
  const day =
    mode === "daily" ? checkDailyDay(body.day, now) : easternDay(new Date(now));
  const seen = new Set<string>();
  let score = 0;
  for (const raw of rounds as Record<string, unknown>[]) {
    const mystery = mysteryById.get(String(raw?.id));
    if (!mystery || !mystery.enabled)
      fail("Custom or retired mysteries aren't eligible for the leaderboard.");
    const m = mystery!;
    if (mode === "hard" && m.difficulty !== "hard")
      fail("Hard mode uses hard mysteries only.");
    const key = m.locationId || normalize(m.answer);
    if (seen.has(key)) fail("Cases repeat.");
    seen.add(key);
    const clues = Number(raw.cluesUsed);
    if (!Number.isInteger(clues) || clues < 1 || clues > 5)
      fail("Invalid clue count.");
    if (typeof raw.solved !== "boolean") fail("Invalid case result.");
    score += raw.solved ? clueScore(clues) : 0;
  }
  if (mode === "daily") {
    const expected = chooseMysteries(bundledMysteries, "daily", day)[0]?.id;
    if ((rounds as { id: string }[])[0].id !== expected)
      fail("That isn't today's daily mystery.");
  }
  return { game: "detective", mode, day, score };
}

/** Parse a non-negative decimal/scientific string into log10 (works past 1e308). */
export function log10Of(value: unknown) {
  if (typeof value !== "string" || value.length > 40) return null;
  const m = /^(\d+(?:\.\d+)?)(?:e\+?(\d+))?$/i.exec(value.trim());
  if (!m) return null;
  const mantissa = Number(m[1]);
  if (!Number.isFinite(mantissa)) return null;
  if (mantissa === 0) return 0;
  return Math.log10(mantissa) + Number(m[2] || 0);
}

const NAMES = [
  "Million",
  "Billion",
  "Trillion",
  "Quadrillion",
  "Quintillion",
  "Sextillion",
  "Septillion",
  "Octillion",
  "Nonillion",
  "Decillion",
  "Undecillion",
  "Duodecillion",
  "Tredecillion",
  "Quattuordecillion",
  "Quindecillion",
];
export function formatLog(log: number) {
  if (log < 6) return Math.floor(10 ** log).toLocaleString("en-US");
  const exp = Math.floor(log + 1e-9);
  const group = Math.floor(exp / 3) - 2;
  if (group < NAMES.length) {
    const scaled = 10 ** (log - (group + 2) * 3);
    return `${Number(scaled.toFixed(scaled >= 100 ? 1 : 2))} ${NAMES[group]}`;
  }
  return `${(10 ** (log - exp)).toFixed(2)}e${exp}`;
}
