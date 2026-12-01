import { describe, it, expect, beforeEach } from "vitest";
import { bundledMysteries } from "../src/detective/bank";
import {
  advanceCase,
  initialCase,
  clueScore,
  matchesAnswer,
  resolveAnswer,
  suggestAnswers,
  chooseMysteries,
  toCaseResult,
  shareInvestigation,
  summarizeInvestigation,
} from "../src/detective/logic";
import {
  blankDetectiveStats,
  recordInvestigation,
  validateMysteries,
  dayStreak,
  exportMysteries,
  loadMysteries,
  saveMysteries,
  loadDetectiveStats,
  DETECTIVE_KEYS,
} from "../src/detective/storage";
import { emptyStats, writeJSON, dailyHistory } from "../src/storage";
import { easternDay, nextEasternMidnight } from "../src/logic";
import type { Investigation, CaseResult } from "../src/detective/types";
const m = bundledMysteries[0];
function game(overrides: Partial<Investigation> = {}): Investigation {
  const rounds = Array.from({ length: 5 }, (_, i) => ({
    ...toCaseResult(bundledMysteries[i], {
      ...initialCase(),
      status: "solved",
      score: 5000,
    }),
    historyRelated: true,
  }));
  return {
    id: crypto.randomUUID(),
    mode: "classic",
    day: "2026-11-30",
    date: "2026-11-30T18:00:00Z",
    score: 25000,
    rounds,
    ...overrides,
  };
}
beforeEach(() => {
  const memory = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    value: {
      getItem: (k: string) => memory.get(k) ?? null,
      setItem: (k: string, v: string) => memory.set(k, v),
      removeItem: (k: string) => memory.delete(k),
    },
    configurable: true,
  });
});
describe("case progression and scoring", () => {
  it.each([1, 2, 3, 4, 5])(
    "correct on clue %i locks the expected score",
    (n) => {
      let state = initialCase();
      for (let i = 1; i < n; i++)
        state = advanceCase(state, { type: "reveal" });
      const solved = advanceCase(state, {
        type: "guess",
        value: m.answer,
        correct: true,
      });
      expect(solved).toMatchObject({
        status: "solved",
        revealed: n,
        score: (6 - n) * 1000,
      });
      expect(
        advanceCase(solved, { type: "guess", value: "wrong", correct: false }),
      ).toBe(solved);
    },
  );
  it("wrong guesses open clues, duplicates are inert, fifth wrong closes case", () => {
    let state = initialCase();
    state = advanceCase(state, {
      type: "guess",
      value: "not here",
      correct: false,
    });
    expect(state.revealed).toBe(2);
    expect(
      advanceCase(state, { type: "guess", value: "Not Here!", correct: false }),
    ).toBe(state);
    for (let i = 2; i <= 5; i++)
      state = advanceCase(state, {
        type: "guess",
        value: `wrong ${i}`,
        correct: false,
      });
    expect(state).toMatchObject({ status: "failed", revealed: 5, score: 0 });
    expect(state.guesses).toHaveLength(5);
  });
  it("voluntary reveal never loses the fifth clue opportunity", () => {
    let s = initialCase();
    for (let i = 0; i < 10; i++) s = advanceCase(s, { type: "reveal" });
    expect(s).toMatchObject({ status: "open", revealed: 5 });
    expect(
      advanceCase(s, { type: "guess", value: m.answer, correct: true }).score,
    ).toBe(1000);
  });
  it.each(["timeout", "giveup"] as const)(
    "%s fails once and keeps zero",
    (type) => {
      const s = advanceCase(initialCase(), { type });
      expect(s).toMatchObject({ status: "failed", score: 0 });
      expect(
        advanceCase(s, { type: "guess", value: m.answer, correct: true }),
      ).toBe(s);
    },
  );
  it("empty input does nothing and invalid clue counts score zero", () => {
    const s = initialCase();
    expect(advanceCase(s, { type: "guess", value: " ", correct: false })).toBe(
      s,
    );
    for (const n of [0, 6, 1.5, NaN]) expect(clueScore(n)).toBe(0);
  });
});
describe("answer matching and catalog", () => {
  it("has sixty-two distinct researched cases and 310 distinct per-case clues", () => {
    expect(validateMysteries(bundledMysteries)).toHaveLength(62);
    expect(new Set(bundledMysteries.map((x) => x.answer)).size).toBe(62);
    expect(
      bundledMysteries.filter((x) => x.difficulty === "hard").length,
    ).toBeGreaterThanOrEqual(5);
  });
  it("resolves every canonical answer and alias to its own case", () => {
    for (const mystery of bundledMysteries)
      for (const alias of [mystery.answer, ...mystery.aliases])
        expect(resolveAnswer(alias, bundledMysteries)?.id, alias).toBe(
          mystery.id,
        );
  });
  it("accepts case, punctuation, abbreviations and minor typos without short fuzzy guesses", () => {
    expect(matchesAnswer("MCKELDIN LIBRARY!", m)).toBe(true);
    expect(matchesAnswer("Mckeldin Libray", m)).toBe(true);
    expect(resolveAnswer("ESJ", bundledMysteries)?.id).toBe("edward-st-john");
    expect(resolveAnswer("VMH", bundledMysteries)?.id).toBe(
      "van-munching-hall",
    );
    expect(resolveAnswer("stmp", bundledMysteries)).toBeNull();
    expect(matchesAnswer("", m)).toBe(false);
  });
  it("rejects ambiguous fuzzy matches instead of choosing whichever is correct", () => {
    const bank = [
      { ...m, id: "a", answer: "Test Hall", aliases: [] },
      { ...m, id: "b", answer: "Text Hall", aliases: [] },
    ];
    expect(resolveAnswer("Tent Hall", bank)).toBeNull();
  });
  it("sorts autocomplete alphabetically and excludes disabled records", () => {
    const result = suggestAnswers("hall", bundledMysteries);
    expect(result.map((x) => x.answer)).toEqual(
      result.map((x) => x.answer).sort((a, b) => a.localeCompare(b)),
    );
    expect(suggestAnswers(m.answer, [{ ...m, enabled: false }])).toEqual([]);
  });
  it("keeps daily deterministic, unique and separate from random mode", () => {
    expect(chooseMysteries(bundledMysteries, "daily", "2026-11-30")).toEqual(
      chooseMysteries(bundledMysteries, "daily", "2026-11-30"),
    );
    for (const mode of ["classic", "hard", "speed"] as const) {
      const cases = chooseMysteries(bundledMysteries, mode);
      expect(cases).toHaveLength(5);
      expect(new Set(cases.map((c) => c.locationId || c.answer)).size).toBe(5);
      if (mode === "hard")
        expect(cases.every((c) => c.difficulty === "hard")).toBe(true);
    }
    expect(chooseMysteries(bundledMysteries, "unlimited")).toHaveLength(62);
    expect(chooseMysteries(bundledMysteries, "daily")).toHaveLength(1);
  });
  it("handles Eastern midnight and both DST transitions", () => {
    expect(easternDay(new Date("2026-12-01T04:59:59Z"))).toBe("2026-11-30");
    expect(easternDay(new Date("2026-12-01T05:00:00Z"))).toBe("2026-12-01");
    expect(
      new Date(
        nextEasternMidnight(new Date("2026-03-08T05:00:00Z")),
      ).toISOString(),
    ).toBe("2026-03-09T04:00:00.000Z");
    expect(
      new Date(
        nextEasternMidnight(new Date("2026-11-01T04:00:00Z")),
      ).toISOString(),
    ).toBe("2026-11-02T05:00:00.000Z");
  });
});
describe("results, achievements, streaks and persistence", () => {
  it("summarizes solves only for average clues, total cases for accuracy", () => {
    const g = game();
    g.rounds[1] = { ...g.rounds[1], solved: false, score: 0, cluesUsed: 5 };
    expect(summarizeInvestigation(g)).toMatchObject({
      solved: 4,
      accuracy: 80,
      averageClues: 1,
      best: g.rounds[0],
    });
  });
  it("never shares the answer or clue text", () => {
    const g = game();
    const text = shareInvestigation(g, "https://example.com/#detective");
    expect(text).toContain("25,000/25,000");
    for (const r of g.rounds) expect(text).not.toContain(r.answer);
    expect(text).not.toContain(m.clues[0].text);
    const daily = shareInvestigation(
      game({ mode: "daily", rounds: [g.rounds[0]], score: 5000 }),
    );
    expect(daily).toContain("Solved in 1/5 clues");
    expect(daily).toContain("5,000/5,000");
  });
  it("awards rookie, sherlock and perfect once; repeat save is inert", () => {
    const g = game();
    const s = recordInvestigation(blankDetectiveStats(), g);
    expect(s.achievements).toEqual(
      expect.arrayContaining(["rookie", "sherlock", "perfect"]),
    );
    expect(recordInvestigation(s, g)).toBe(s);
    expect(s.best).toBe(25000);
  });
  it("awards all cumulative milestones from actual solves", () => {
    const rounds: CaseResult[] = bundledMysteries.map((m, i) => ({
      ...toCaseResult(m, {
        revealed: 5,
        status: "solved",
        score: 1000,
        guesses: [],
      }),
      historyRelated: i < 10,
    }));
    let s = blankDetectiveStats();
    for (let i = 0; i < 2; i++)
      s = recordInvestigation(s, game({ mode: "hard", rounds, score: 50000 }));
    expect(s.achievements).toEqual(
      expect.arrayContaining([
        "historian",
        "undercover",
        "closed",
        "cold",
        "encyclopedia",
      ]),
    );
    expect(s.uniqueSolved).toHaveLength(62);
    expect(s.solved).toBe(124);
  });
  it("daily is counted once per date and seven consecutive days unlock dedication", () => {
    let s = blankDetectiveStats();
    for (let i = 24; i <= 30; i++)
      s = recordInvestigation(
        s,
        game({
          mode: "daily",
          day: `2026-11-${i}`,
          score: 5000,
          rounds: game().rounds.slice(0, 1),
        }),
      );
    expect(dayStreak(s.dailyDays, "2026-11-30")).toBe(7);
    expect(s.achievements).toContain("dedicated");
    expect(recordInvestigation(s, game({ mode: "daily" }))).toBe(s);
    expect(s.best).toBe(0);
    expect(s.games).toHaveLength(7);
  });
  it("combined streak counts calendar days once and allows yesterday before midnight", () => {
    const days = ["2026-11-28", "2026-11-29", "2026-11-29", "2026-11-30"];
    expect(dayStreak(days, "2026-11-30")).toBe(3);
    expect(dayStreak(days, "2026-12-01")).toBe(3);
    expect(dayStreak(days, "2026-12-02")).toBe(0);
    const legacy = { ...emptyStats(), streak: 120, lastDaily: "2026-11-30" };
    expect(dailyHistory(legacy)).toHaveLength(120);
  });
  it("stats and JSON collection survive storage without overwriting TerpGuessr", () => {
    localStorage.setItem("terpguessr:stats:v1", "old-save");
    expect(saveMysteries(bundledMysteries)).toBe(true);
    expect(loadMysteries([])).toHaveLength(62);
    expect(
      validateMysteries(JSON.parse(exportMysteries(bundledMysteries))),
    ).toHaveLength(62);
    const s = recordInvestigation(blankDetectiveStats(), game());
    writeJSON(DETECTIVE_KEYS.stats, s);
    expect(loadDetectiveStats()).toEqual(s);
    expect(localStorage.getItem("terpguessr:stats:v1")).toBe("old-save");
  });
  it("invalid imports never replace a good collection; corrupted storage falls back", () => {
    saveMysteries(bundledMysteries);
    for (const patch of [
      { clues: m.clues.slice(1) },
      { clues: Array(5).fill(m.clues[0]) },
      { answer: "" },
      { sources: ["javascript:alert(1)"] },
      { clues: m.clues.map((c) => ({ ...c, sourceUrl: "http://" })) },
      { point: { lat: 0, lng: 0 } },
    ])
      expect(() => saveMysteries([{ ...m, ...patch }])).toThrow();
    expect(loadMysteries([])).toHaveLength(62);
    localStorage.setItem(DETECTIVE_KEYS.stats, "{broken");
    expect(loadDetectiveStats()).toEqual(blankDetectiveStats());
    localStorage.setItem(DETECTIVE_KEYS.mysteries, "{broken");
    expect(loadMysteries(bundledMysteries)).toHaveLength(62);
  });
});
