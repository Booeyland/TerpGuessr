import { readJSON, writeJSON } from "../storage";
import { easternDay } from "../logic";
import type { Mystery, DetectiveStats, Investigation } from "./types";
export const DETECTIVE_KEYS = {
  stats: "campus-detective:stats:v1",
  mysteries: "campus-detective:mysteries:v1",
};
export const blankDetectiveStats = (): DetectiveStats => ({
  version: 1,
  games: [],
  best: 0,
  solved: 0,
  historySolved: 0,
  hardSolved: 0,
  uniqueSolved: [],
  dailyDays: [],
  achievements: [],
});
export function loadDetectiveStats() {
  const s = readJSON<DetectiveStats | null>(DETECTIVE_KEYS.stats, null);
  return s?.version === 1 &&
    Array.isArray(s.games) &&
    Array.isArray(s.dailyDays) &&
    Array.isArray(s.achievements) &&
    Array.isArray(s.uniqueSolved) &&
    Number.isFinite(s.best) &&
    Number.isFinite(s.solved) &&
    Number.isFinite(s.historySolved) &&
    Number.isFinite(s.hardSolved)
    ? s
    : blankDetectiveStats();
}
export function dayStreak(days: string[], today = easternDay()) {
  const set = new Set(days);
  let day = today;
  if (!set.has(day))
    day = new Date(Date.parse(day + "T12:00:00Z") - 86400000)
      .toISOString()
      .slice(0, 10);
  let streak = 0;
  while (set.has(day)) {
    streak++;
    day = new Date(Date.parse(day + "T12:00:00Z") - 86400000)
      .toISOString()
      .slice(0, 10);
  }
  return streak;
}
export const detectiveAchievements = [
  ["rookie", "Rookie Detective", "Solve your first mystery."],
  ["sherlock", "Sherlock Terp", "Solve a mystery using one clue."],
  ["perfect", "Perfect Investigation", "Score 25,000 in Classic."],
  ["historian", "Campus Historian", "Solve ten history-related mysteries."],
  ["undercover", "Undercover Terp", "Solve ten hard-mode mysteries."],
  ["closed", "Case Closed", "Solve 100 mysteries."],
  ["cold", "Cold Case Expert", "Solve a case with the final clue."],
  [
    "dedicated",
    "Dedicated Detective",
    "Complete seven consecutive daily mysteries.",
  ],
  ["encyclopedia", "UMD Encyclopedia", "Solve 50 unique locations."],
] as const;
export function recordInvestigation(
  stats: DetectiveStats,
  game: Investigation,
) {
  if (
    stats.games.some((g) => g.id === game.id) ||
    (game.mode === "daily" && stats.dailyDays.includes(game.day))
  )
    return stats;
  const wins = game.rounds.filter((r) => r.solved);
  const next = {
    ...stats,
    games: [game, ...stats.games].slice(0, 100),
    best:
      game.mode === "classic" || game.mode === "hard" || game.mode === "speed"
        ? Math.max(stats.best, game.score)
        : stats.best,
    solved: stats.solved + wins.length,
    historySolved:
      stats.historySolved + wins.filter((r) => r.historyRelated).length,
    hardSolved: stats.hardSolved + (game.mode === "hard" ? wins.length : 0),
    uniqueSolved: [
      ...new Set([...stats.uniqueSolved, ...wins.map((r) => r.answer)]),
    ],
    dailyDays:
      game.mode === "daily" ? [...stats.dailyDays, game.day] : stats.dailyDays,
  };
  const a = new Set(stats.achievements);
  if (next.solved) a.add("rookie");
  if (wins.some((r) => r.cluesUsed === 1)) a.add("sherlock");
  if (
    game.mode === "classic" &&
    game.rounds.length === 5 &&
    game.score === 25000
  )
    a.add("perfect");
  if (next.historySolved >= 10) a.add("historian");
  if (next.hardSolved >= 10) a.add("undercover");
  if (next.solved >= 100) a.add("closed");
  if (wins.some((r) => r.cluesUsed === 5)) a.add("cold");
  if (dayStreak(next.dailyDays, game.day) >= 7) a.add("dedicated");
  if (next.uniqueSolved.length >= 50) a.add("encyclopedia");
  return { ...next, achievements: [...a] };
}
export function validateMysteries(input: unknown): Mystery[] {
  const validUrl = (value: unknown) => {
    try {
      const u = new URL(String(value));
      return u.protocol === "https:" || u.protocol === "http:";
    } catch {
      return false;
    }
  };
  const raw = Array.isArray(input)
    ? input
    : (input as { mysteries?: unknown })?.mysteries;
  if (!Array.isArray(raw) || !raw.length || raw.length > 500)
    throw Error("Import a collection of 1–500 mysteries.");
  const seen = new Set<string>();
  return raw.map((value, i) => {
    const m = value as Mystery;
    const error = (text: string) => {
      throw Error(`Mystery ${i + 1}: ${text}`);
    };
    if (!m || typeof m.id !== "string" || !m.id.trim() || seen.has(m.id))
      error("unique ID required.");
    seen.add(m.id);
    if (
      typeof m.answer !== "string" ||
      !m.answer.trim() ||
      typeof m.category !== "string" ||
      !m.category.trim() ||
      typeof m.fact !== "string"
    )
      error("answer, category, and interesting fact are required.");
    if (
      !["easy", "medium", "hard"].includes(m.difficulty) ||
      typeof m.enabled !== "boolean" ||
      typeof m.historyRelated !== "boolean" ||
      !Array.isArray(m.aliases) ||
      m.aliases.some((a) => typeof a !== "string")
    )
      error("invalid difficulty, aliases, history flag, or enabled flag.");
    if (
      !Array.isArray(m.clues) ||
      m.clues.length !== 5 ||
      m.clues.some(
        (c) =>
          !c ||
          typeof c.text !== "string" ||
          !c.text.trim() ||
          !validUrl(c.sourceUrl),
      )
    )
      error("five sourced, nonempty clues required.");
    if (new Set(m.clues.map((c) => c.text.toLowerCase().trim())).size !== 5)
      error("all five clues must be distinct.");
    if (
      !Array.isArray(m.sources) ||
      !m.sources.length ||
      m.sources.some((s) => !validUrl(s))
    )
      error("valid source URLs required.");
    if (m.locationId !== undefined && typeof m.locationId !== "string")
      error("invalid linked location.");
    if((m.coordinateSource!==undefined||m.point)&&!validUrl(m.coordinateSource))error('coordinate source must be a web URL.');
    if (
      m.point &&
      (!Number.isFinite(m.point.lat) ||
        !Number.isFinite(m.point.lng) ||
        m.point.lat < 38.96 ||
        m.point.lat > 39.02 ||
        m.point.lng < -76.97 ||
        m.point.lng > -76.91)
    )
      error("point must be in College Park.");
    return m;
  });
}
export function loadMysteries(bundled: Mystery[]) {
  try {
    const saved = readJSON<unknown>(DETECTIVE_KEYS.mysteries, null);
    return saved ? validateMysteries(saved) : bundled;
  } catch {
    return bundled;
  }
}
export function saveMysteries(mysteries: Mystery[]) {
  return writeJSON(DETECTIVE_KEYS.mysteries, validateMysteries(mysteries));
}
export const exportMysteries = (mysteries: Mystery[]) =>
  JSON.stringify({ version: 1, mysteries }, null, 2);
