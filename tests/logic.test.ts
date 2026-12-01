import { beforeEach, describe, expect, it } from "vitest";
import {
  distanceFeet,
  easternDay,
  formatDistance,
  inBounds,
  makeResult,
  nextEasternMidnight,
  rank,
  SCORE_ANCHORS,
  scoreDistance,
  selectLocations,
  hasCameraPosition,
} from "../src/logic";
import {
  activeStreak,
  emptyStats,
  exportDatabase,
  KEYS,
  loadDaily,
  loadStats,
  readJSON,
  recordGame,
  validateLocations,
  writeJSON,
  loadLocations,
  reconcileStarterLocations,
} from "../src/storage";
import type { CampusLocation, GameRecord } from "../src/types";
import starter from "../src/locations.json";
import { LEGACY_BUNDLED_POINTS } from "../src/locationRevision";
const locations = starter as CampusLocation[];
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
describe("campus scoring", () => {
  it.each(SCORE_ANCHORS)("scores %s feet as %s points", (feet, score) =>
    expect(scoreDistance(feet)).toBe(score),
  );
  it("interpolates and never exceeds the score range", () => {
    expect(scoreDistance(62.5)).toBe(4750);
    expect(scoreDistance(1750)).toBe(500);
    expect(scoreDistance(10000)).toBe(0);
    expect(scoreDistance(NaN)).toBe(0);
    let last = 5000;
    for (let f = 0; f < 3000; f++) {
      const n = scoreDistance(f);
      expect(n).toBeLessThanOrEqual(last);
      expect(n).toBeGreaterThanOrEqual(0);
      last = n;
    }
  });
  it("uses Haversine distance in feet", () => {
    expect(distanceFeet(locations[0], locations[0])).toBe(0);
    expect(distanceFeet({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBeCloseTo(
      364813,
      0,
    );
    expect(distanceFeet(locations[0], locations[1])).toBeCloseTo(
      distanceFeet(locations[1], locations[0]),
      8,
    );
  });
  it("scores missing timer guesses as zero", () =>
    expect(makeResult(locations[0], null)).toMatchObject({
      score: 0,
      guess: null,
      distance: null,
    }));
  it("scores a perfect pin and formats campus distances", () => {
    expect(makeResult(locations[0], locations[0]).score).toBe(5000);
    expect(formatDistance(5280)).toBe("1.00 mi");
    expect(formatDistance(null)).toBe("No guess");
  });
  it("assigns all rank boundaries", () => {
    expect(rank(4999)).toBe("Visiting Parent");
    expect(rank(5000)).toBe("Freshman");
    expect(rank(10000)).toBe("Sophomore");
    expect(rank(15000)).toBe("Upperclassman");
    expect(rank(20000)).toBe("Campus Expert");
    expect(rank(23000)).toBe("Certified Terp");
    expect(rank(24500)).toBe("Testudo Himself");
  });
});
describe("daily selection and Eastern resets", () => {
  it("never selects unverified camera positions, including enabled imported landmark pins", () => {
    const pool = locations.map((l) => ({
      ...l,
      enabled: true,
      cameraStatus: "needs-review" as const,
    }));
    expect(selectLocations(pool, "classic")).toEqual([]);
    for (const mode of ["classic", "daily", "hard", "unlimited"] as const)
      expect(
        selectLocations(locations, mode).every(
          (l) => l.enabled && hasCameraPosition(l),
        ),
      ).toBe(true);
  });
  it("retires the old landmark-only chapel and uses the distinct camera GPS viewpoint", () => {
    expect(locations.find((l) => l.id === "p02")?.enabled).toBe(false);
    const chapel = locations.find((l) => l.id === "p13")!;
    expect(chapel.enabled).toBe(true);
    expect(chapel.lng).toBeCloseTo(-76.9401057, 7);
    expect(
      distanceFeet(
        chapel,
        locations.find((l) => l.id === "p02")!,
      ),
    ).toBeGreaterThan(200);
    expect(makeResult(chapel, chapel).score).toBe(5000);
  });
  it("is consistent across players and selects unique photos", () => {
    const a = selectLocations(locations, "daily", "2026-11-30");
    const b = selectLocations(locations, "daily", "2026-11-30");
    expect(a.map((l) => l.id)).toEqual(b.map((l) => l.id));
    expect(new Set(a.map((l) => l.id)).size).toBe(5);
    expect(a.map((l) => l.id)).not.toEqual(
      selectLocations(locations, "daily", "2026-12-01").map((l) => l.id),
    );
  });
  it("uses Eastern rather than UTC days", () => {
    expect(easternDay(new Date("2026-12-01T04:59:59Z"))).toBe("2026-11-30");
    expect(easternDay(new Date("2026-12-01T05:00:00Z"))).toBe("2026-12-01");
    expect(easternDay(new Date("2026-07-01T03:59:59Z"))).toBe("2026-06-30");
    expect(easternDay(new Date("2026-07-01T04:00:00Z"))).toBe("2026-07-01");
  });
  it.each([
    ["2026-03-08T05:00:00Z", "2026-03-09T04:00:00Z"],
    ["2026-11-01T04:00:00Z", "2026-11-02T05:00:00Z"],
    ["2026-11-30T22:12:00Z", "2026-12-01T05:00:00Z"],
  ])("finds the next midnight even through DST (%s)", (now, expected) =>
    expect(
      Math.abs(nextEasternMidnight(new Date(now)) - Date.parse(expected)),
    ).toBeLessThan(1100),
  );
  it("filters hard mode and disabled locations", () => {
    const hard = selectLocations(locations, "hard");
    expect(hard).toHaveLength(5);
    expect(hard.every((l) => l.difficulty === "hard")).toBe(true);
    expect(
      selectLocations(
        locations.map((l) => ({ ...l, enabled: false })),
        "classic",
      ),
    ).toEqual([]);
  });
  it("never repeats in unlimited collection", () => {
    const all = selectLocations(locations, "unlimited");
    expect(new Set(all.map((l) => l.id)).size).toBe(all.length);
    expect(new Set(all.map((l) => l.siteId || l.id)).size).toBe(all.length);
  });
  it("chooses just one photo per physical site in every mode", () => {
    const duplicates = locations
      .filter((l) => l.enabled)
      .flatMap((l) => [
        l,
        { ...l, id: l.id + "-alternative", siteId: l.siteId || l.id },
      ])
      .map((l) => ({ ...l, siteId: l.siteId || l.id }));
    for (const mode of ["classic", "daily", "hard", "unlimited"] as const) {
      const selected = selectLocations(duplicates, mode);
      expect(new Set(selected.map((l) => l.siteId || l.id)).size).toBe(
        selected.length,
      );
    }
  });
  it("stores a daily snapshot and expires it the following day", () => {
    const selected = selectLocations(locations, "daily", "2026-11-30");
    writeJSON(KEYS.daily, {
      version: 1,
      day: "2026-11-30",
      locations: selected,
    });
    expect(loadDaily("2026-11-30")?.locations).toEqual(selected);
    expect(loadDaily("2026-12-01")).toBeNull();
  });
});
const game = (day: string, mode: GameRecord["mode"] = "daily"): GameRecord => ({
  id: crypto.randomUUID(),
  mode,
  day,
  date: day + "T12:00:00Z",
  score: 25000,
  rounds: locations.slice(0, 5).map((l) => makeResult(l, l)),
});
describe("player persistence", () => {
  it("saves and reloads a complete game", () => {
    const stats = recordGame(emptyStats(), game("2026-11-30"));
    expect(writeJSON(KEYS.stats, stats)).toBe(true);
    expect(loadStats()).toEqual(stats);
    expect(stats.best).toBe(25000);
    expect(stats.achievements).toContain("perfect-game");
    expect(stats.achievements).toContain("first");
  });
  it("deduplicates records and daily streaks", () => {
    const g = game("2026-11-30");
    let s = recordGame(emptyStats(), g);
    s = recordGame(s, g);
    expect(s.games).toHaveLength(1);
    s = recordGame(s, game("2026-11-30"));
    expect(s.streak).toBe(1);
    s = recordGame(s, game("2026-12-01"));
    expect(s.streak).toBe(2);
    s = recordGame(s, game("2026-12-03"));
    expect(s.streak).toBe(1);
    expect(activeStreak(s, "2026-12-05")).toBe(0);
  });
  it("unlocks seven-day streak and preserves classic streak", () => {
    let s = emptyStats();
    for (let d = 1; d <= 7; d++) s = recordGame(s, game(`2026-11-0${d}`));
    expect(s.achievements).toContain("streak");
    s = recordGame(s, game("2026-11-08", "classic"));
    expect(s.lastDaily).toBe("2026-11-07");
  });
  it("does not treat unlimited scores as a five-round personal best", () => {
    const g = game("2026-11-30", "unlimited");
    expect(recordGame(emptyStats(), g).best).toBe(0);
  });
  it("recovers from corrupted local storage", () => {
    memory.set(KEYS.stats, "{bad");
    expect(loadStats()).toEqual(emptyStats());
    memory.set(KEYS.stats, "null");
    expect(loadStats()).toEqual(emptyStats());
    expect(readJSON("unknown", 42)).toBe(42);
  });
});
describe("location import and export", () => {
  it("requires legacy photo imports to be camera-reviewed before use", () => {
    const { cameraStatus: _status, ...legacy } = locations[0];
    expect(validateLocations([legacy])[0]).toMatchObject({
      cameraStatus: "needs-review",
      enabled: false,
    });
  });
  it("upgrades untouched bundled pins while preserving custom photos, adjusted pins, disabled choices and scores", () => {
    const original = locations
      .filter((l) => LEGACY_BUNDLED_POINTS[l.id])
      .map((l) => {
        const {
          cameraStatus: _status,
          cameraDescription: _description,
          cameraReviewNote: _note,
          ...legacy
        } = l;
        return {
          ...legacy,
          ...LEGACY_BUNDLED_POINTS[l.id],
          enabled: true,
          coordinateSource:
            "Published Wikimedia Commons geotag; accuracy varies by contributor.",
        };
      });
    const custom = {
      ...original[0],
      id: "custom",
      name: "My own photo",
      lat: 38.986123,
    };
    const adjusted = { ...original[2], lat: 38.9889 };
    const saved = original.map((l) =>
      l.id === adjusted.id
        ? adjusted
        : l.id === "p04"
          ? { ...l, enabled: false }
          : l,
    );
    const upgraded = reconcileStarterLocations([...saved, custom], locations);
    expect(upgraded.find((l) => l.id === "p13")?.enabled).toBe(true);
    expect(upgraded.find((l) => l.id === "p02")?.enabled).toBe(false);
    expect(upgraded.find((l) => l.id === "p04")?.enabled).toBe(false);
    expect(upgraded.find((l) => l.id === adjusted.id)?.lat).toBe(adjusted.lat);
    expect(upgraded.find((l) => l.id === "custom")).toEqual(custom);
    writeJSON(KEYS.locations, [...saved, custom]);
    expect(loadLocations(locations).find((l) => l.id === "p13")?.enabled).toBe(
      true,
    );
  });
  it("does not add bundled locations to an unrelated imported custom collection", () => {
    const custom = { ...locations[0], id: "custom" };
    expect(reconcileStarterLocations([custom], locations)).toEqual([custom]);
  });
  it("adds site grouping to older reviewed bundled photos without moving their pins", () => {
    const original = { ...locations[0], siteId: undefined };
    const upgraded = reconcileStarterLocations([original], locations)[0];
    expect(upgraded.siteId).toBe(locations[0].siteId);
    expect(upgraded.lat).toBe(original.lat);
  });
  it("round trips the database without losing photos or coordinates", () => {
    const parsed = validateLocations(JSON.parse(exportDatabase(locations)));
    expect(parsed).toEqual(locations);
  });
  it("requires all coordinates to stay within College Park", () => {
    expect(locations.every(inBounds)).toBe(true);
    expect(() => validateLocations([{ ...locations[0], lat: 0 }])).toThrow(
      "College Park",
    );
  });
  it("rejects duplicates, invalid fields, unsafe images and links", () => {
    expect(() => validateLocations([locations[0], locations[0]])).toThrow(
      "unique ID",
    );
    expect(() =>
      validateLocations([{ ...locations[0], image: "javascript:alert(1)" }]),
    ).toThrow("uploaded photo");
    expect(() =>
      validateLocations([
        { ...locations[0], sourceUrl: "javascript:alert(1)" },
      ]),
    ).toThrow("HTTP");
    expect(() => validateLocations([{ ...locations[0], name: "" }])).toThrow(
      "name",
    );
    expect(() =>
      validateLocations([{ ...locations[0], category: "Somewhere" }]),
    ).toThrow("category");
  });
  it("has real attribution and verified coordinate provenance for every bundled photo", () => {
    expect(locations.length).toBeGreaterThanOrEqual(10);
    expect(
      locations.every(
        (l) =>
          l.sourceUrl?.startsWith("https://commons.wikimedia.org/") &&
          l.photographer &&
          l.license &&
          l.coordinateSource,
      ),
    ).toBe(true);
  });
});
