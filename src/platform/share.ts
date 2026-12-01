/**
 * Share-text helpers shared by TerpGuessr, Campus Detective, and the hub's
 * combined daily recap. Leaderboard placements come back from the score API
 * after a game; they're remembered here so share text can include them.
 */
import type { GameRecord, RoundResult } from "../types";
import type { CaseResult, Investigation } from "../detective/types";
// .js extension: the server imports this file (via detective/logic) under
// Node ESM, which needs explicit extensions.
import { dailyNumber, modeInfo, rank } from "../logic.js";

export type ShareGame = "terpguessr" | "detective";
export interface Placement {
  rank: number;
  players: number | null;
}

const KEY = "campus-games:placements:v1";
const KEEP = 40;

function readAll(): Record<string, Placement> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}
const slot = (game: ShareGame, mode: string, day: string) =>
  `${game}:${mode}:${mode === "daily" ? day : "best"}`;

export function rememberPlacement(
  game: ShareGame,
  mode: string,
  day: string,
  rank: number | null | undefined,
  players: number | null | undefined,
) {
  if (!rank || rank < 1) return;
  try {
    const all = readAll();
    delete all[slot(game, mode, day)];
    all[slot(game, mode, day)] = { rank, players: players || null };
    const keys = Object.keys(all);
    for (const k of keys.slice(0, Math.max(0, keys.length - KEEP)))
      delete all[k];
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Storage full or blocked: share text simply omits the placement.
  }
}

export function placementFor(
  game: ShareGame,
  mode: string,
  day: string,
): Placement | null {
  const p = readAll()[slot(game, mode, day)];
  return p && Number.isInteger(p.rank) && p.rank > 0 ? p : null;
}

/** "#3 of 12" (or "#3" when the board size is unknown). */
export function placeText(p: Placement) {
  return p.players && p.players >= p.rank
    ? `#${p.rank} of ${p.players}`
    : `#${p.rank}`;
}

/**
 * Extra share lines for a daily: leaderboard place and streak, when known.
 * Other modes rank by personal best, which may not be this game, so they
 * get no placement line.
 */
export function shareExtras(
  game: ShareGame,
  { mode, day }: { mode: string; day: string },
  streak = 0,
) {
  if (mode !== "daily") return "";
  const lines: string[] = [];
  const placement = placementFor(game, mode, day);
  if (placement)
    lines.push(`🏆 ${placeText(placement)} on today's leaderboard`);
  if (streak > 1) lines.push(`🔥 ${streak}-day streak`);
  return lines.length ? lines.join("\n") + "\n\n" : "";
}

export function terpSquares(rounds: Pick<RoundResult, "score">[]) {
  return rounds
    .map((r) =>
      r.score >= 4000
        ? "🟩"
        : r.score >= 2500
          ? "🟨"
          : r.score >= 1000
            ? "🟧"
            : "🟥",
    )
    .join("");
}

export function shareText(
  game: GameRecord,
  url = typeof location === "undefined" ? "" : location.origin,
  streak = 0,
) {
  return `🐢 TerpGuessr — ${modeInfo[game.mode].label}${game.mode === "daily" ? ` #${dailyNumber(game.day)}` : ""}\n\n${terpSquares(game.rounds)}\n\nScore: ${game.score.toLocaleString()}/${(game.rounds.length * 5000).toLocaleString()}\n${game.mode === "unlimited" ? "" : `Rank: ${rank(game.score)}\n`}\n${shareExtras("terpguessr", game, streak)}Think you know UMD better than me?\n${url}`;
}

export function caseRow(r: Pick<CaseResult, "solved" | "cluesUsed">) {
  return r.solved
    ? "🟨".repeat(r.cluesUsed - 1) + "🟩" + "⬛".repeat(5 - r.cluesUsed)
    : "🟥🟥🟥🟥🟥";
}

/**
 * One message covering today's TerpGuessr and Campus Detective dailies.
 * Returns null when neither has been played today.
 */
export function dailyRecap({
  day,
  terp,
  detective,
  streak,
  url,
}: {
  day: string;
  terp: GameRecord | null;
  detective: Investigation | null;
  streak: number;
  url: string;
}) {
  if (!terp && !detective) return null;
  const place = (game: ShareGame) => {
    const p = placementFor(game, "daily", day);
    return p ? ` · ${placeText(p)}` : "";
  };
  const lines = [`🐢 UMD campus dailies #${dailyNumber(day)}`, ""];
  if (terp)
    lines.push(
      `📍 TerpGuessr ${terpSquares(terp.rounds)}`,
      `   ${terp.score.toLocaleString("en-US")}/${(terp.rounds.length * 5000).toLocaleString("en-US")}${place("terpguessr")}`,
    );
  if (detective) {
    const r = detective.rounds[0];
    lines.push(
      `🔎 Detective ${r ? caseRow(r) : ""}`,
      `   ${r?.solved ? `Solved in ${r.cluesUsed}/5 clues` : "Case unsolved"}${place("detective")}`,
    );
  }
  if (streak > 1) lines.push("", `🔥 ${streak}-day streak`);
  lines.push("", "Think you know UMD better than me?", url);
  return lines.join("\n");
}

/** Native share sheet on phones, clipboard elsewhere; false if both fail. */
export async function shareOrCopy(title: string, text: string) {
  try {
    if (navigator.share) {
      await navigator.share({ title, text });
      return "shared" as const;
    }
    await navigator.clipboard.writeText(text);
    return "copied" as const;
  } catch (e) {
    return (e as Error).name === "AbortError"
      ? ("cancelled" as const)
      : ("failed" as const);
  }
}
