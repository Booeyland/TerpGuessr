import { easternDay, seededRandom, shuffle, dailyNumber } from "../logic.js";
import { caseRow, shareExtras } from "../platform/share.js";
import type {
  CaseState,
  CaseResult,
  Mystery,
  DetectiveMode,
  Investigation,
} from "./types";
export const MODES: Record<
  DetectiveMode,
  { label: string; description: string }
> = {
  classic: {
    label: "Classic",
    description: "Five cases. Five clues each. Follow your instincts.",
  },
  daily: {
    label: "Daily mystery",
    description: "One shared case. A fresh mystery at midnight Eastern.",
  },
  hard: {
    label: "Hard mode",
    description: "Obscure corners and deeper campus knowledge.",
  },
  speed: {
    label: "Speed detective",
    description: "Thirty seconds per case. Think on your feet.",
  },
  unlimited: {
    label: "Unlimited",
    description: "Keep investigating. Finish whenever you like.",
  },
};
export const initialCase = (): CaseState => ({
  revealed: 1,
  guesses: [],
  status: "open",
  score: 0,
});
export const clueScore = (count: number) =>
  Number.isInteger(count) && count >= 1 && count <= 5 ? (6 - count) * 1000 : 0;
export const normalize = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]/g, "");
export function editDistance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const next = row[j];
      row[j] = Math.min(
        row[j] + 1,
        row[j - 1] + 1,
        previous + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      previous = next;
    }
  }
  return row[b.length];
}
export function matchesAnswer(input: string, mystery: Mystery) {
  const value = normalize(input);
  if (!value) return false;
  return [mystery.answer, ...mystery.aliases].some((answer) => {
    const target = normalize(answer);
    return (
      value === target ||
      (Math.min(value.length, target.length) >= 5 &&
        Math.abs(value.length - target.length) <= 2 &&
        editDistance(value, target) <= (target.length >= 10 ? 2 : 1))
    );
  });
}
export function resolveAnswer(input: string, bank: Mystery[]) {
  const exact = bank.find((m) =>
    [m.answer, ...m.aliases].some((a) => normalize(a) === normalize(input)),
  );
  if (exact) return exact;
  const matches = bank.filter((m) => matchesAnswer(input, m));
  return matches.length === 1 ? matches[0] : null;
}
export function suggestAnswers(input: string, bank: Mystery[]) {
  const term = normalize(input);
  if (!term) return [];
  const answers = new Map<string, Mystery>();
  for (const m of bank)
    if (m.enabled && !answers.has(normalize(m.answer)))
      answers.set(normalize(m.answer), m);
  return [...answers.values()]
    .filter(
      (m) =>
        [m.answer, ...m.aliases].some((a) => normalize(a).includes(term)) ||
        matchesAnswer(input, m),
    )
    .sort((a, b) => a.answer.localeCompare(b.answer))
    .slice(0, 8);
}
export function advanceCase(
  state: CaseState,
  action:
    | { type: "reveal" | "timeout" | "giveup" }
    | { type: "guess"; value: string; correct: boolean },
): CaseState {
  if (state.status !== "open") return state;
  if (action.type === "timeout" || action.type === "giveup")
    return { ...state, status: "failed" };
  if (action.type === "reveal")
    return state.revealed < 5
      ? { ...state, revealed: state.revealed + 1 }
      : state;
  if (action.type !== "guess") return state;
  const value = action.value.trim();
  if (!value || state.guesses.some((g) => normalize(g) === normalize(value)))
    return state;
  if (action.correct)
    return { ...state, status: "solved", score: clueScore(state.revealed) };
  return {
    ...state,
    guesses: [...state.guesses, value],
    revealed: Math.min(5, state.revealed + 1),
    status: state.revealed === 5 ? "failed" : "open",
  };
}
export function toCaseResult(m: Mystery, s: CaseState): CaseResult {
  return {
    mysteryId: m.id,
    answer: m.answer,
    cluesUsed: s.revealed,
    solved: s.status === "solved",
    score: s.score,
    historyRelated: m.historyRelated,
    hard: m.difficulty === "hard",
  };
}
export function chooseMysteries(
  bank: Mystery[],
  mode: DetectiveMode,
  day = easternDay(),
  randomSource?: () => number,
) {
  const random =
    mode === "daily"
      ? seededRandom("campus-detective-v1-" + day)
      : randomSource || Math.random;
  const pool = bank.filter(
    (m) => m.enabled && (mode !== "hard" || m.difficulty === "hard"),
  );
  const shuffled = shuffle(pool, random);
  const seen = new Set<string>();
  const unique = shuffled.filter((m) => {
    const key = m.locationId || normalize(m.answer);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return unique.slice(
    0,
    mode === "daily" ? 1 : mode === "unlimited" ? unique.length : 5,
  );
}
export function summarizeInvestigation(game: Investigation) {
  const solved = game.rounds.filter((r) => r.solved);
  return {
    solved: solved.length,
    accuracy: game.rounds.length
      ? Math.round((solved.length / game.rounds.length) * 100)
      : 0,
    averageClues: solved.length
      ? solved.reduce((s, r) => s + r.cluesUsed, 0) / solved.length
      : 0,
    best: game.rounds.reduce<CaseResult | null>(
      (best, r) => (!best || r.score > best.score ? r : best),
      null,
    ),
  };
}
export function shareInvestigation(
  game: Investigation,
  url = typeof location === "undefined" ? "" : location.origin,
  streak = 0,
) {
  const lines = game.rounds.map(caseRow);
  return `🔎 Campus Detective — ${MODES[game.mode].label}${game.mode === "daily" ? " #" + dailyNumber(game.day) : ""}\n\n${lines.join("\n")}\n\n${game.mode === "daily" ? (game.rounds[0]?.solved ? `Solved in ${game.rounds[0].cluesUsed}/5 clues` : "Case unsolved") + "\n" : ""}${game.score.toLocaleString()}/${(game.rounds.length * 5000).toLocaleString()} points\n\n${shareExtras("detective", game, streak)}Think you know UMD better than me?\n${url}`;
}
