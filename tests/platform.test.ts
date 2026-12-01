import { beforeEach, describe, it, expect } from "vitest";
import {
  actSprint,
  advanceSprint,
  newSprint,
  replaySprint,
  sprintCps,
  sprintPrice,
  sprintScore,
  SPRINT_GENERATORS,
  SPRINT_UPGRADES,
  type SprintState,
  type SprintAction,
} from "../src/platform/sprint";
import {
  normalizeDaily,
  recordDaily,
  loadDailyStore,
  dailySummary,
  combinedShare,
  DAILY_KEY,
  individualDailyStreak,
} from "../src/platform/daily";
import {
  challengeRandom,
  decodeChallenge,
  encodeChallenge,
} from "../src/platform/challenges";
import { selectLocations, easternDay, nextEasternMidnight } from "../src/logic";
import { chooseMysteries } from "../src/detective/logic";
import { bundledMysteries } from "../src/detective/bank";
import locations from "../src/locations.json";
import type { CampusLocation } from "../src/types";
import { readCheckpoint, saveCheckpoint } from "../src/platform/checkpoints";
const memory = new Map<string, string>();
beforeEach(() => {
  memory.clear();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => memory.get(k) ?? null,
      setItem: (k: string, v: string) => memory.set(k, v),
      removeItem: (k: string) => memory.delete(k),
    },
  });
});
import { bot } from "./helpers/sprint-bot";

describe("sixty-second sprint", () => {
  it("starts every player identically and rewards only one tap per step", () => {
    const first = actSprint(newSprint(), { type: "tap", step: 0 });
    expect(first.earned).toBe(1000);
    expect(actSprint(first, { type: "tap", step: 0 })).toEqual(first);
    expect(newSprint().generators).toEqual([0, 0, 0]);
  });
  it("rejects invalid and unaffordable purchases without logging them", () => {
    const s = newSprint();
    expect(
      actSprint(s, { type: "generator", id: 999, step: 0 }).actions,
    ).toHaveLength(0);
    expect(
      actSprint(s, { type: "upgrade", id: "spirit", step: 0 }).actions,
    ).toHaveLength(0);
    expect(() =>
      replaySprint([{ type: "generator", id: 0, step: 0 }]),
    ).toThrow();
  });
  it("matches exactly across frame sizes, upgrades, purchases, and reload replay", () => {
    const result = bot(4);
    expect(replaySprint(result.actions)).toEqual(result);
    let segmented: SprintState = {
      ...newSprint(),
      generators: [0, 1, 0],
      upgrades: ["spirit"],
    };
    const direct = advanceSprint(segmented, 240);
    for (let t = 1; t <= 240; t++) segmented = advanceSprint(segmented, t);
    expect(segmented).toEqual(direct);
  });
  it("has a fixed deadline, no actions after it, and monotonic capped scoring", () => {
    const done = advanceSprint(newSprint(), 240);
    expect(actSprint(done, { type: "tap", step: 240 })).toEqual(done);
    expect(() => replaySprint([{ type: "tap", step: 240 }])).toThrow();
    expect(sprintScore(0)).toBe(0);
    expect(sprintScore(18000000)).toBe(1000);
    expect(sprintScore(Infinity)).toBe(1000);
    expect(sprintScore(100000)).toBeLessThan(sprintScore(200000));
  });
  it("strategic production matters more than additional rapid taps", () => {
    const strategic = bot(1);
    const tapping = bot(4, "none");
    expect(strategic.earned).toBeGreaterThan(tapping.earned * 3);
    expect(strategic.actions.some((a) => a.type === "generator")).toBe(true);
    expect(strategic.actions.some((a) => a.type === "upgrade")).toBe(true);
    const calibration = [0.5, 1, 2, 4].map((rate) => ({
      tapsPerSecond: rate,
      offerings: Math.round(bot(rate).earned / 1000),
      score: sprintScore(bot(rate).earned),
      tapOnly: Math.round(bot(rate, "none").earned / 1000),
    }));
    console.info(
      "Sprint v1 deterministic playtesting:",
      JSON.stringify(calibration),
    );
  });
});
describe("combined daily record", () => {
  it("normalizes and clamps each game independently", () => {
    expect(normalizeDaily("terpguessr", 23450)).toBe(938);
    expect(normalizeDaily("detective", 4000)).toBe(800);
    expect(normalizeDaily("clicker", 912)).toBe(912);
    expect(normalizeDaily("clicker", 99999)).toBe(1000);
    expect(normalizeDaily("terpguessr", NaN)).toBe(0);
  });
  it("adopts existing saved daily scores without modifying their old keys", () => {
    const old = JSON.stringify({
      games: [
        {
          mode: "daily",
          day: "2026-12-01",
          score: 22500,
          date: "2026-12-01T18:00:00Z",
        },
      ],
    });
    memory.set("terpguessr:stats:v1", old);
    expect(dailySummary(loadDailyStore(), "2026-12-01").total).toBe(900);
    expect(memory.get("terpguessr:stats:v1")).toBe(old);
  });
  it("preserves individual daily streaks from legacy saves beyond recent history", () => {
    memory.set(
      "terpguessr:stats:v1",
      JSON.stringify({
        version: 1,
        games: [],
        achievements: [],
        best: 0,
        streak: 120,
        lastDaily: "2026-12-01",
      }),
    );
    expect(
      individualDailyStreak("terpguessr", loadDailyStore(), "2026-12-01"),
    ).toBe(120);
    expect(dailySummary(loadDailyStore(), "2026-12-01").streak).toBe(0);
    expect(recordDaily("clicker", 1, "2026-02-31").saved).toBe(false);
  });
  it("counts first results only and unlocks full trio achievements", () => {
    for (const game of ["terpguessr", "detective", "clicker"] as const)
      recordDaily(
        game,
        game === "terpguessr" ? 25000 : game === "detective" ? 5000 : 1000,
        "2026-12-01",
      );
    const s = dailySummary(loadDailyStore(), "2026-12-01");
    expect(s).toMatchObject({
      total: 3000,
      completed: 3,
      streak: 1,
      best: 3000,
    });
    expect(loadDailyStore().unlocked).toEqual(
      expect.arrayContaining(["trio-first", "trio-perfect"]),
    );
    expect(recordDaily("clicker", 0, "2026-12-01").accepted).toBe(false);
    expect(dailySummary(loadDailyStore(), "2026-12-01").total).toBe(3000);
  });
  it("keeps separate dates and builds complete-trio streaks across DST", () => {
    for (const day of ["2026-10-31", "2026-11-01", "2026-11-02"])
      for (const game of ["terpguessr", "detective", "clicker"] as const)
        recordDaily(game, 0, day);
    expect(dailySummary(loadDailyStore(), "2026-11-02").streak).toBe(3);
    expect(loadDailyStore().unlocked).toContain("trio-3");
    expect(easternDay(new Date("2026-12-02T04:59:59Z"))).toBe("2026-12-01");
    expect(easternDay(new Date("2026-12-02T05:00:00Z"))).toBe("2026-12-02");
    expect(
      nextEasternMidnight(new Date("2026-03-08T05:00:00Z")) -
        Date.parse("2026-03-08T05:00:00Z"),
    ).toBe(23 * 3600000);
  });
  it("shares only results and handles corrupt local data", () => {
    recordDaily("clicker", 912, "2026-12-01");
    const text = combinedShare(
      loadDailyStore(),
      "2026-12-01",
      "https://example.com/#daily",
    );
    expect(text).toContain("912/1,000");
    expect(text).not.toContain("answer");
    memory.set(DAILY_KEY, individualDailyStreak, "{bad");
    expect(loadDailyStore().days).toEqual({});
  });
});
describe("friend challenges and sessions", () => {
  const challenge = {
    version: 1 as const,
    game: "terpguessr" as const,
    mode: "classic" as const,
    seed: "12345678-abcd",
    hostScores: [1000, 2000, 3000, 4000, 5000],
    createdAt: "2026-12-01T18:00:00Z",
    rulesVersion: 1 as const,
  };
  it("round trips safe seeds and reported scores without answers or coordinates", () => {
    const token = encodeChallenge(challenge);
    expect(decodeChallenge(token)).toEqual(challenge);
    const json = atob(token.replaceAll("-", "+").replaceAll("_", "/"));
    expect(json).not.toMatch(/lat|lng|answer|solution|clue|token|playerId/);
    expect(() => decodeChallenge("broken")).toThrow();
    expect(() =>
      encodeChallenge({ ...challenge, hostScores: [999999] }),
    ).toThrow();
  });
  it("produces the exact same locations and mysteries in order for both players", () => {
    const bank = locations as CampusLocation[];
    expect(
      selectLocations(
        bank,
        "classic",
        "2026-12-01",
        challengeRandom(challenge.seed),
      ).map((l) => l.id),
    ).toEqual(
      selectLocations(
        bank,
        "classic",
        "2026-12-01",
        challengeRandom(challenge.seed),
      ).map((l) => l.id),
    );
    expect(
      chooseMysteries(
        bundledMysteries,
        "hard",
        "2026-12-01",
        challengeRandom(challenge.seed),
      ),
    ).toEqual(
      chooseMysteries(
        bundledMysteries,
        "hard",
        "2026-12-01",
        challengeRandom(challenge.seed),
      ),
    );
  });
  it("keeps paused sessions outside existing score and Clicker save namespaces", () => {
    memory.set("testudo-clicker:save:v1", "original");
    saveCheckpoint("detective", { round: 2, clues: 3 });
    expect(readCheckpoint("detective")).toEqual({ round: 2, clues: 3 });
    expect(memory.get("testudo-clicker:save:v1")).toBe("original");
  });
});
