import { dailyHistory, loadStats, readJSON, writeJSON } from "../storage";
import { easternDay, dailyNumber } from "../logic";
import { dayStreak, loadDetectiveStats } from "../detective/storage";
import { GAMES, type GameId, PLATFORM } from "./config";
import { track } from "./analytics";
export const DAILY_KEY = "terp-arcade:daily:v1";
export const ARCADE_EVENT = "terp-arcade:changed";
export interface DailyResult {
  raw: number;
  score: number;
  completedAt: string;
  source: "device" | "recalculated" | "replayed";
}
export interface DailyEntry {
  day: string;
  games: Partial<Record<GameId, DailyResult>>;
}
export interface DailyStore {
  version: 1;
  days: Record<string, DailyEntry>;
  unlocked: string[];
}
export const normalizeDaily = (game: GameId, raw: number) =>
  Math.max(
    0,
    Math.min(
      1000,
      Math.round(
        Number.isFinite(raw)
          ? raw / (GAMES.find((g) => g.id === game)!.maxScore / 1000)
          : 0,
      ),
    ),
  );
const validDay = (day: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  Number.isFinite(Date.parse(day + "T12:00:00Z")) &&
  new Date(day + "T12:00:00Z").toISOString().slice(0, 10) === day;
export function loadDailyStore(): DailyStore {
  const raw = readJSON<DailyStore | null>(DAILY_KEY, null);
  const days: Record<string, DailyEntry> = {};
  if (raw?.version === 1 && raw.days && typeof raw.days === "object")
    for (const [day, e] of Object.entries(raw.days)) {
      if (!validDay(day) || !e?.games) continue;
      const games: DailyEntry["games"] = {};
      for (const g of GAMES) {
        const r = e.games[g.id];
        if (r && Number.isFinite(r.raw) && r.raw >= 0)
          games[g.id] = {
            raw: r.raw,
            score: normalizeDaily(g.id, r.raw),
            completedAt:
              typeof r.completedAt === "string"
                ? r.completedAt
                : day + "T12:00:00Z",
            source: ["recalculated", "replayed"].includes(r.source)
              ? r.source
              : "device",
          };
      }
      days[day] = { day, games };
    }
  // Read existing first-completed dailies without altering their save namespaces.
  for (const [key, game] of [
    ["terpguessr:stats:v1", "terpguessr"],
    ["campus-detective:stats:v1", "detective"],
  ] as const) {
    const old = readJSON<{
      games?: { mode: string; day: string; score: number; date: string }[];
    }>(key, {});
    if (Array.isArray(old?.games))
      for (const r of [...old.games].reverse()) {
        if (
          r?.mode !== "daily" ||
          !validDay(r.day) ||
          !Number.isFinite(r.score)
        )
          continue;
        const d = (days[r.day] ||= { day: r.day, games: {} });
        d.games[game] ||= {
          raw: r.score,
          score: normalizeDaily(game, r.score),
          completedAt: r.date,
          source: "device",
        };
      }
  }
  return {
    version: 1,
    days,
    unlocked: Array.isArray(raw?.unlocked)
      ? raw.unlocked.filter(
          (id) => id === "trio-perfect" || dailyBadges.some((b) => b[0] === id),
        )
      : [],
  };
}
export const dailyTotal = (entry: DailyEntry) =>
  Object.values(entry.games).reduce((s, r) => s + r.score, 0);
export const completeDaily = (entry: DailyEntry) =>
  GAMES.every((g) => !!entry.games[g.id]);
export const entryFor = (store: DailyStore, day = easternDay()): DailyEntry =>
  store.days[day] || { day, games: {} };
export const completedDays = (store: DailyStore) =>
  Object.values(store.days)
    .filter(completeDaily)
    .map((e) => e.day);
export function individualDailyStreak(
  game: GameId,
  store: DailyStore,
  day = easternDay(),
) {
  const legacy =
    game === "terpguessr"
      ? dailyHistory(loadStats())
      : game === "detective"
        ? loadDetectiveStats().dailyDays
        : [];
  return dayStreak(
    [
      ...legacy,
      ...Object.values(store.days)
        .filter((e) => e.games[game])
        .map((e) => e.day),
    ],
    day,
  );
}
export function dailySummary(store = loadDailyStore(), day = easternDay()) {
  const entry = entryFor(store, day);
  return {
    entry,
    total: dailyTotal(entry),
    completed: Object.keys(entry.games).length,
    streak: dayStreak(completedDays(store), day),
    best: Math.max(
      0,
      ...Object.values(store.days).filter(completeDaily).map(dailyTotal),
    ),
    fullDays: completedDays(store).length,
  };
}
export const dailyBadges = [
  ["trio-first", "Finish the daily trio", 1],
  ["trio-3", "Three-day rhythm", 3],
  ["trio-7", "One week on campus", 7],
  ["trio-14", "Fortnight regular", 14],
  ["trio-30", "Month of Maryland", 30],
  ["trio-50", "Fifty-day Terp", 50],
  ["trio-100", "Century streak", 100],
] as const;
export function recordDaily(
  game: GameId,
  raw: number,
  day = easternDay(),
  source: DailyResult["source"] = "device",
) {
  const store = loadDailyStore();
  const entry = entryFor(store, day);
  if (entry.games[game]) return { store, accepted: false, saved: true };
  if (!validDay(day) || !Number.isFinite(raw) || raw < 0)
    return { store, accepted: false, saved: false };
  entry.games[game] = {
    raw,
    score: normalizeDaily(game, raw),
    completedAt: new Date().toISOString(),
    source,
  };
  store.days[day] = entry;
  const streak = dayStreak(completedDays(store), day);
  const badges = new Set(store.unlocked);
  if (completeDaily(entry)) {
    track(
      "daily_challenge_completed",
      { score: dailyTotal(entry), challenge_type: "daily" },
      "trio:" + day,
    );
    track(
      "daily_streak_extended",
      { streak, challenge_type: "daily" },
      "trio-streak:" + day,
    );
    for (const [id, , n] of dailyBadges) if (streak >= n) badges.add(id);
    if (dailyTotal(entry) === 3000) badges.add("trio-perfect");
  }
  store.unlocked = [...badges];
  for (const achievement of store.unlocked.filter(
    (a) => !loadDailyStore().unlocked.includes(a),
  ))
    track("achievement_unlocked", { game: "daily", achievement });
  const saved = writeJSON(DAILY_KEY, store);
  if (typeof window !== "undefined")
    window.dispatchEvent(new Event(ARCADE_EVENT));
  return { store, accepted: true, saved };
}
export function combinedShare(
  store: DailyStore,
  day: string,
  url = PLATFORM.url + "/#daily",
) {
  const s = dailySummary(store, day);
  return `🐢 Daily Terp Challenge #${dailyNumber(day)}\n\n${GAMES.map((g, i) => `${["🗺️", "🔎", "🐢"][i]} ${g.name}: ${s.entry.games[g.id] ? s.entry.games[g.id]!.score.toLocaleString() + "/1,000" : "Not played"}`).join("\n")}\n\nTotal: ${s.total.toLocaleString()}/3,000\n\n🔥 ${s.streak}-day streak\n\nCan you beat my score?\n${url}`;
}
