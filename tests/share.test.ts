import { beforeEach, describe, expect, it } from "vitest";
import {
  caseRow,
  dailyRecap,
  placementFor,
  placeText,
  rememberPlacement,
  shareExtras,
  terpSquares,
} from "../src/platform/share";
import { shareText } from "../src/platform/share";
import { shareInvestigation } from "../src/detective/logic";
import { dailyNumber } from "../src/logic";
import type { GameRecord } from "../src/types";
import type { Investigation } from "../src/detective/types";

const memory = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  value: {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => memory.set(key, value),
    removeItem: (key: string) => memory.delete(key),
  },
  configurable: true,
});
beforeEach(() => memory.clear());

const DAY = "2026-11-30";
const terp = (mode: GameRecord["mode"] = "daily") =>
  ({
    id: "g",
    mode,
    day: DAY,
    date: DAY,
    score: 15500,
    rounds: [5000, 4000, 3000, 2500, 1000].map((score) => ({ score })),
  }) as unknown as GameRecord;
const detective: Investigation = {
  id: "d",
  mode: "daily",
  day: DAY,
  date: DAY,
  score: 3000,
  rounds: [
    {
      mysteryId: "m",
      answer: "x",
      cluesUsed: 3,
      solved: true,
      score: 3000,
      historyRelated: false,
      hard: false,
    },
  ],
};

describe("share text", () => {
  it("builds emoji rows", () => {
    expect(terpSquares(terp().rounds)).toBe("🟩🟩🟨🟨🟧");
    expect(caseRow({ solved: true, cluesUsed: 2 })).toBe("🟨🟩⬛⬛⬛");
    expect(caseRow({ solved: false, cluesUsed: 5 })).toBe("🟥🟥🟥🟥🟥");
  });

  it("remembers daily placements and adds them with the streak", () => {
    expect(shareExtras("terpguessr", { mode: "daily", day: DAY }, 1)).toBe("");
    rememberPlacement("terpguessr", "daily", DAY, 3, 12);
    expect(placementFor("terpguessr", "daily", DAY)).toEqual({
      rank: 3,
      players: 12,
    });
    const text = shareText(terp(), "https://x.test", 4);
    expect(text).toContain("🏆 #3 of 12 on today's leaderboard");
    expect(text).toContain("🔥 4-day streak");
    expect(text.endsWith("https://x.test")).toBe(true);
  });

  it("leaves placements out of non-daily modes", () => {
    rememberPlacement("terpguessr", "classic", DAY, 1, 5);
    expect(shareText(terp("classic"), "https://x.test", 9)).not.toMatch(
      /🏆|🔥/,
    );
  });

  it("formats places with and without a board size", () => {
    expect(placeText({ rank: 2, players: 7 })).toBe("#2 of 7");
    expect(placeText({ rank: 2, players: null })).toBe("#2");
  });

  it("adds placements to Campus Detective dailies", () => {
    rememberPlacement("detective", "daily", DAY, 1, 4);
    const text = shareInvestigation(detective, "https://x.test", 2);
    expect(text).toContain("Solved in 3/5 clues");
    expect(text).toContain("🏆 #1 of 4 on today's leaderboard");
    expect(text).toContain("🔥 2-day streak");
  });

  it("combines both dailies on the homepage", () => {
    expect(
      dailyRecap({ day: DAY, terp: null, detective: null, streak: 0, url: "" }),
    ).toBeNull();
    rememberPlacement("terpguessr", "daily", DAY, 2, 10);
    const text = dailyRecap({
      day: DAY,
      terp: terp(),
      detective,
      streak: 5,
      url: "https://x.test",
    })!;
    expect(text).toContain(`#${dailyNumber(DAY)}`);
    expect(text).toContain("📍 TerpGuessr 🟩🟩🟨🟨🟧");
    expect(text).toContain("15,500/25,000 · #2 of 10");
    expect(text).toContain("🔎 Detective 🟨🟨🟩⬛⬛");
    expect(text).toContain("Solved in 3/5 clues");
    expect(text).toContain("🔥 5-day streak");
    const onlyOne = dailyRecap({
      day: DAY,
      terp: null,
      detective,
      streak: 1,
      url: "",
    })!;
    expect(onlyOne).not.toContain("TerpGuessr");
    expect(onlyOne).not.toContain("streak");
  });
});
