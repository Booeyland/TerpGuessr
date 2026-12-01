import { beforeEach, describe, expect, it } from "vitest";
import { D, Decimal, formatNumber, formatDuration } from "../src/clicker/num";
import {
  alumniPreview,
  applyOffline,
  buyGenerator,
  buyPrestige,
  buyUpgrade,
  claimGolden,
  click,
  computeRates,
  generatorQuote,
  graduate,
  newState,
  startEvent,
  tick,
  upgradeStatus,
} from "../src/clicker/engine";
import {
  CLICKER_KEYS,
  deserialize,
  exportSave,
  importSave,
  loadClicker,
  saveClicker,
  serialize,
} from "../src/clicker/save";
import { readClickerSnapshot } from "../src/clicker/summary";
import { GENERATORS, PRICE_GROWTH } from "../src/clicker/data/generators";
import { UPGRADE, UPGRADES } from "../src/clicker/data/upgrades";
import { ACHIEVEMENTS } from "../src/clicker/data/achievements";
import { COLLECTIBLES, RARITIES } from "../src/clicker/data/collectibles";
import { NEWS_COUNT } from "../src/clicker/data/news";
import { EVENTS } from "../src/clicker/data/events";
import { GRADUATION_MIN } from "../src/clicker/data/prestige";
import { seeded, simulate } from "../src/clicker/simulate";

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

const T0 = 1_750_000_000_000;
const fresh = () => {
  const s = newState(T0, seeded(1));
  // Keep random visitors out of deterministic tests unless a test wants them.
  s.nextGoldenAt = s.nextEventAt = Infinity;
  return s;
};

describe("content", () => {
  it("ships the requested generator table", () => {
    expect(GENERATORS.map((g) => [g.name, g.baseCost, g.baseCps])).toEqual([
      ["Lost Freshman", 15, 0.1],
      ["Sleep-Deprived Student", 100, 1],
      ["McKeldin Study Group", 1100, 8],
      ["Dining Hall Worker", 12000, 47],
      ["Route 1 Restaurant", 130000, 260],
      ["Student Organization", 1.4e6, 1400],
      ["Fraternity House", 2e7, 7800],
      ["Business School", 3.3e8, 44000],
      ["DOTS Department", 5.1e9, 260000],
      ["University Administration", 7.5e10, 1.6e6],
      ["Testudo Factory", 1e12, 1e7],
      ["Alumni Network", 1.4e13, 6.5e7],
      ["Testudo Research Laboratory", 1.7e14, 4.3e8],
      ["Terrapin Space Program", 2.1e15, 2.9e9],
      ["Interdimensional Testudo", 2.6e16, 2.1e10],
    ]);
    expect(PRICE_GROWTH).toBe(1.15);
  });
  it("has enough upgrades, achievements, headlines, events, and collectibles", () => {
    expect(UPGRADES.length).toBeGreaterThanOrEqual(60);
    expect(new Set(UPGRADES.map((u) => u.id)).size).toBe(UPGRADES.length);
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(75);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(
      ACHIEVEMENTS.length,
    );
    expect(ACHIEVEMENTS.some((a) => a.secret)).toBe(true);
    expect(NEWS_COUNT).toBeGreaterThanOrEqual(100);
    expect(EVENTS.length).toBeGreaterThanOrEqual(10);
    expect(COLLECTIBLES.length).toBeGreaterThanOrEqual(50);
    for (const r of RARITIES)
      expect(COLLECTIBLES.some((c) => c.rarity === r)).toBe(true);
    // Every generator has several upgrade tiers.
    for (const g of GENERATORS)
      expect(
        UPGRADES.filter((u) => u.kind === "generator" && u.gen === g.id).length,
      ).toBeGreaterThanOrEqual(4);
  });
});

describe("number formatting", () => {
  it.each([
    [1250, "1,250"],
    [999999, "999,999"],
    [1.25e6, "1.25 Million"],
    [1.25e9, "1.25 Billion"],
    [1.25e12, "1.25 Trillion"],
    [1.25e15, "1.25 Quadrillion"],
    [4.7e10, "47 Billion"],
  ])("formats %s as %s", (n, text) => expect(formatNumber(n)).toBe(text));
  it("switches to scientific notation and supports values past 1e308", () => {
    expect(formatNumber(D("1.25e51"))).toBe("1.25e51");
    const huge = D("3.5e400");
    expect(huge.gt(D("1e308"))).toBe(true);
    expect(formatNumber(huge)).toBe("3.5e400");
    expect(formatNumber(0.1, { decimals: 1 })).toBe("0.1");
    expect(formatNumber(1.5e6, { short: true })).toBe("1.5M");
  });
  it("formats durations", () => {
    expect(formatDuration(65_000)).toBe("1m 5s");
    expect(formatDuration(3 * 3600_000 + 60_000)).toBe("3h 1m");
    expect(formatDuration(-5)).toBe("0s");
  });
});

describe("clicking and buying", () => {
  it("earns offerings per click and applies click multipliers", () => {
    const s = fresh();
    expect(click(s, T0).toNumber()).toBe(1);
    s.clicks = 30;
    s.offerings = D(100);
    expect(upgradeStatus(s, UPGRADE["rub-nose"])).toBe("available");
    expect(buyUpgrade(s, "rub-nose", computeRates(s, T0), T0)).toBe(true);
    expect(computeRates(s, T0).click.toNumber()).toBe(2);
    expect(s.offerings.toNumber()).toBe(0);
  });
  it("scales generator prices exponentially and quotes bulk purchases exactly", () => {
    const s = fresh();
    const rates = computeRates(s, T0);
    expect(generatorQuote(s, "freshman", 1, rates, T0).cost.toNumber()).toBe(
      15,
    );
    s.generators.freshman = 1;
    expect(
      generatorQuote(s, "freshman", 1, rates, T0).cost.toNumber(),
    ).toBeCloseTo(17.25);
    s.generators.freshman = 0;
    const ten = generatorQuote(s, "freshman", 10, rates, T0).cost.toNumber();
    let manual = 0;
    for (let i = 0; i < 10; i++) manual += 15 * 1.15 ** i;
    expect(ten).toBeCloseTo(manual, 6);
  });
  it("buys the maximum affordable quantity and no more", () => {
    const s = fresh();
    s.offerings = D(1000);
    const rates = computeRates(s, T0);
    const quote = generatorQuote(s, "freshman", "max", rates, T0);
    s.generators.freshman = 0;
    const next = generatorQuote(s, "freshman", quote.count + 1, rates, T0);
    expect(quote.cost.lte(1000)).toBe(true);
    expect(next.cost.gt(1000)).toBe(true);
    expect(buyGenerator(s, "freshman", "max", rates, T0)).toBe(quote.count);
    expect(s.offerings.toNumber()).toBeCloseTo(1000 - quote.cost.toNumber());
    expect(buyGenerator(s, "interdim", 1, rates, T0)).toBe(0);
  });
  it("applies generator upgrades, synergies, and global multipliers", () => {
    const s = fresh();
    s.generators.freshman = 10;
    expect(computeRates(s, T0).cps.toNumber()).toBeCloseTo(1);
    s.upgrades.push("freshman-1");
    expect(computeRates(s, T0).cps.toNumber()).toBeCloseTo(2);
    s.upgrades.push("alumni-donation");
    expect(computeRates(s, T0).cps.toNumber()).toBeCloseTo(2.2);
    s.generators.study = 1;
    s.upgrades.push("group-project");
    // Study group: 8 × (1 + 0.01 × 10 freshmen) × 1.1
    expect(computeRates(s, T0).perGenerator.study.toNumber()).toBeCloseTo(
      8 * 1.1 * 1.1,
    );
  });
  it("enforces requirements and exclusive choices", () => {
    const s = fresh();
    s.offerings = D(1e6);
    expect(buyUpgrade(s, "rub-nose", computeRates(s, T0), T0)).toBe(false);
    s.runEarned = D(5000);
    expect(buyUpgrade(s, "major-cs", computeRates(s, T0), T0)).toBe(true);
    expect(upgradeStatus(s, UPGRADE["major-business"])).toBe("excluded");
    expect(buyUpgrade(s, "major-business", computeRates(s, T0), T0)).toBe(
      false,
    );
  });

  it("adds late tiers and a capstone choice", () => {
    for (const g of GENERATORS) {
      const t6 = UPGRADE[`${g.id}-6`];
      const t7 = UPGRADE[`${g.id}-7`];
      expect(t6.req).toEqual({ owned: [g.id, 150] });
      expect(t7.req).toEqual({ owned: [g.id, 200] });
      // Each late tier costs less than the purchase that unlocks it.
      expect(t6.cost).toBeLessThan(g.baseCost * PRICE_GROWTH ** 149);
      expect(t7.cost).toBeLessThan(g.baseCost * PRICE_GROWTH ** 199);
    }
    const s = fresh();
    s.offerings = D(1e19);
    s.runEarned = D(1e18);
    expect(buyUpgrade(s, "capstone-thesis", computeRates(s, T0), T0)).toBe(
      true,
    );
    expect(upgradeStatus(s, UPGRADE["capstone-honors"])).toBe("excluded");
  });

  it("links every event collectible to a real event", () => {
    const ids = new Set(EVENTS.map((e) => e.id));
    for (const c of COLLECTIBLES)
      if ("event" in c.unlock) expect(ids.has(c.unlock.event), c.id).toBe(true);
  });

  it("checks the state-based secret achievements", () => {
    const s = fresh();
    const get = (id: string) => ACHIEVEMENTS.find((x) => x.id === id)!;
    const r = computeRates(s, T0);
    s.generators.freshman = 42;
    expect(get("answer-42").check(s, r)).toBe(true);
    s.clicks = 12321;
    expect(get("palindrome").check(s, r)).toBe(true);
    s.clicks = 12345;
    expect(get("palindrome").check(s, r)).toBe(false);
    for (const g of GENERATORS) s.generators[g.id] = 10;
    expect(get("balanced").check(s, r)).toBe(true);
    s.generators.freshman = 11;
    expect(get("balanced").check(s, r)).toBe(false);
  });
});

describe("time, events, and Golden Testudos", () => {
  it("pays production from elapsed time, not timer counts", () => {
    const s = fresh();
    s.generators.sleepy = 10;
    tick(s, T0 + 2500);
    expect(s.offerings.toNumber()).toBeCloseTo(25);
    tick(s, T0 + 2500); // a duplicate timer callback earns nothing extra
    expect(s.offerings.toNumber()).toBeCloseTo(25);
    tick(s, T0 + 1000); // clock moved backwards
    expect(s.offerings.toNumber()).toBeCloseTo(25);
  });
  it("runs events for exactly their duration", () => {
    const s = fresh();
    s.generators.sleepy = 10;
    // Unlock everything first so collectible bonuses stay constant.
    s.collectibles = COLLECTIBLES.map((c) => c.id);
    const bonus = 1 + computeRates(s, T0).collectibleBonus;
    const random = () => 0; // first eligible event: Finals Week (×4 for 60s)
    startEvent(s, T0, computeRates(s, T0), random);
    expect(s.buffs[0].id).toBe("e-finals");
    expect(computeRates(s, T0 + 1000).cps.toNumber()).toBeCloseTo(40 * bonus);
    let t = T0;
    while (t < T0 + 90_000) tick(s, (t += 500));
    // 60s at 40/s + 30s at 10/s
    expect(s.offerings.toNumber()).toBeCloseTo((2400 + 300) * bonus, 4);
    expect(s.buffs).toHaveLength(0);
    expect(s.eventsSeen).toBe(1);
  });
  it("spawns, rewards, and expires Golden Testudos", () => {
    const s = fresh();
    s.generators.sleepy = 10;
    s.collectibles = COLLECTIBLES.filter((c) => !("drop" in c.unlock)).map(
      (c) => c.id,
    );
    const bonus = 1 + computeRates(s, T0).collectibleBonus;
    s.nextGoldenAt = T0 + 1000;
    tick(s, T0 + 1000, seeded(3));
    expect(s.golden).not.toBeNull();
    const notice = claimGolden(s, T0 + 2000, () => 0);
    expect(notice?.title).toMatch(/Frenzy/);
    expect(computeRates(s, T0 + 3000).cps.toNumber()).toBeCloseTo(70 * bonus);
    expect(s.goldenClicked).toBe(1);
    expect(s.golden).toBeNull();
    // Let the next one expire.
    s.nextGoldenAt = T0 + 3000;
    tick(s, T0 + 3000);
    tick(s, s.golden!.expiresAt + 1);
    expect(s.goldenMissed).toBe(1);
  });
});

describe("unlocks", () => {
  it("unlocks achievements and collectibles", () => {
    const s = fresh();
    click(s, T0);
    s.lifetime = D(150);
    const { notices } = tick(s, T0 + 100);
    expect(s.achievements).toContain("clicks-1");
    expect(s.collectibles).toContain("coffee");
    expect(notices.some((n) => n.kind === "achievement")).toBe(true);
    // Collectibles add permanent production.
    s.generators.sleepy = 100;
    expect(computeRates(s, T0).collectibleBonus).toBeGreaterThan(0);
  });
  it("hides secret achievements behind flags", () => {
    const s = fresh();
    const t = new Date(T0);
    t.setHours(2, 30, 0, 0);
    click(s, t.getTime());
    tick(s, T0 + 100);
    expect(s.achievements).toContain("night-owl");
  });
});

describe("graduation and prestige", () => {
  it("requires enough offerings in the run", () => {
    const s = fresh();
    s.lifetime = s.runEarned = D(GRADUATION_MIN / 2);
    expect(alumniPreview(s).canGraduate).toBe(false);
    expect(graduate(s, T0)).toBe(false);
  });
  it("resets the run and keeps permanent progress", () => {
    const s = fresh();
    s.lifetime = s.runEarned = s.offerings = D(GRADUATION_MIN);
    s.generators.freshman = 50;
    s.upgrades.push("rub-nose");
    s.achievements.push("clicks-1");
    s.collectibles.push("coffee");
    const points = alumniPreview(s).pending;
    expect(points).toBe(10);
    expect(graduate(s, T0)).toBe(true);
    expect(s.offerings.toNumber()).toBe(0);
    expect(s.generators.freshman).toBe(0);
    expect(s.upgrades).toEqual([]);
    expect(s.achievements).toContain("clicks-1");
    expect(s.collectibles).toContain("coffee");
    expect(s.lifetime.toNumber()).toBe(GRADUATION_MIN);
    expect(s.graduations).toBe(1);
    expect(s.alumniPoints).toBe(10);
    expect(alumniPreview(s).pending).toBe(0);
    expect(s.flags.undeclared).toBe(true);
    // Points ever earned raise production even before they are spent.
    s.generators.sleepy = 1;
    expect(computeRates(s, T0).cps.toNumber()).toBeCloseTo(1.2 * 1.005); // +2%×10 points, coffee +0.5%
  });
  it("applies permanent upgrades, including starting kits", () => {
    const s = fresh();
    s.alumniPoints = 20;
    s.generators.sleepy = 1;
    expect(buyPrestige(s, "distinguished")).toBe(true);
    expect(computeRates(s, T0).cps.toNumber()).toBeCloseTo(1.1);
    expect(buyPrestige(s, "legacy")).toBe(true);
    expect(s.generators.freshman).toBe(10);
    expect(buyPrestige(s, "donor")).toBe(true);
    expect(s.offerings.toNumber()).toBe(1e4);
    expect(s.alumniPoints).toBe(20 - 1 - 2 - 1);
    s.alumniPoints = 0;
    expect(buyPrestige(s, "distinguished")).toBe(false);
  });
});

describe("offline progress", () => {
  it("pays 50% for up to eight hours, once", () => {
    const s = fresh();
    s.generators.sleepy = 10; // 10/s
    const report = applyOffline(s, T0 + 2 * 3600_000)!;
    expect(report.earned.toNumber()).toBeCloseTo(10 * 0.5 * 7200);
    expect(applyOffline(s, T0 + 2 * 3600_000)).toBeNull();
    const s2 = fresh();
    s2.generators.sleepy = 10;
    const long = applyOffline(s2, T0 + 30 * 3600_000)!;
    expect(long.credited).toBe(8 * 3600_000);
    expect(long.earned.toNumber()).toBeCloseTo(10 * 0.5 * 8 * 3600);
    expect(s2.flags.touchGrass).toBe(true);
  });
  it("never pays negative time and treats short gaps as normal play", () => {
    const s = fresh();
    s.generators.sleepy = 10;
    expect(applyOffline(s, T0 - 5000)).toBeNull();
    expect(applyOffline(s, T0 + 30_000)).toBeNull();
    tick(s, T0 + 30_000);
    expect(s.offerings.toNumber()).toBeCloseTo(300);
  });
  it("improves with permanent upgrades", () => {
    const s = fresh();
    s.prestige.diamond = 2;
    const rates = computeRates(s, T0);
    expect(rates.offlineRate).toBeCloseTo(0.7);
    expect(rates.offlineHours).toBe(16);
  });
});

describe("saving", () => {
  it("round-trips through storage, including huge numbers", () => {
    const s = fresh();
    s.offerings = D("4.2e512");
    s.lifetime = D("9e512");
    s.generators.lab = 3;
    s.upgrades.push("rub-nose");
    expect(saveClicker(s)).toBe(true);
    const loaded = loadClicker(T0 + 1000).state!;
    expect(loaded.offerings.eq(s.offerings)).toBe(true);
    expect(loaded.generators.lab).toBe(3);
    expect(loaded.upgrades).toEqual(["rub-nose"]);
    expect(readClickerSnapshot()?.rank).toBe("Testudo Incarnate");
  });
  it("exports and imports save codes", () => {
    const s = fresh();
    s.offerings = D(1234);
    s.lifetime = D(5000);
    const restored = importSave(exportSave(s), T0);
    expect(restored.offerings.toNumber()).toBe(1234);
    expect(() => importSave("not a save")).toThrow(/doesn't look like/);
    expect(() => importSave(btoa(JSON.stringify({ game: "other" })))).toThrow(
      /different game/,
    );
  });
  it("handles corrupted saves without losing them", () => {
    memory.set(CLICKER_KEYS.save, "{oops");
    const result = loadClicker();
    expect(result.state).toBeNull();
    expect(result.error).toMatch(/couldn't be read/);
    expect(memory.get(CLICKER_KEYS.backup)).toBe("{oops");
  });
  it("sanitizes edited or future data", () => {
    const s = fresh();
    const raw = serialize(s);
    expect(() => deserialize({ ...raw, version: 99 })).toThrow(/newer version/);
    const cleaned = deserialize(
      {
        ...raw,
        lastTick: T0 + 1e12,
        generators: { freshman: -5, sleepy: "lots", made_up: 9 },
        upgrades: ["rub-nose", "not-real", "rub-nose"],
        prestige: { distinguished: 99, fake: 3 },
        buffs: [
          {
            id: "x",
            label: "Forever",
            endsAt: T0 + 1e12,
            duration: 9e9,
            production: 1e9,
          },
        ],
      },
      T0,
    );
    expect(cleaned.lastTick).toBe(T0);
    expect(cleaned.generators.freshman).toBe(0);
    expect(cleaned.generators.sleepy).toBe(0);
    expect(cleaned.upgrades).toEqual(["rub-nose"]);
    expect(cleaned.prestige).toEqual({ distinguished: 5 });
    expect(cleaned.buffs).toEqual([]);
    expect(cleaned.offerings).toBeInstanceOf(Decimal);
  });
});

describe("economy simulation", () => {
  it("hits the pacing targets for an active new player", () => {
    const { milestones } = simulate({ seconds: 4 * 3600, clicksPerSecond: 5 });
    expect(milestones.firstUpgrade).toBeLessThanOrEqual(60);
    expect(milestones.firstGenerator).toBeLessThanOrEqual(120);
    expect(milestones.threeGeneratorTypes).toBeLessThanOrEqual(5 * 60);
    expect(milestones.lifetime1e6).toBeLessThanOrEqual(15 * 60);
    expect(milestones.lifetime1e9).toBeGreaterThanOrEqual(15 * 60);
    // First graduation after a couple of hours of optimal play (longer for people).
    expect(milestones.canGraduate).toBeGreaterThanOrEqual(1.5 * 3600);
    expect(milestones.canGraduate).toBeLessThanOrEqual(4 * 3600);
  }, 60_000);
  it("makes the second run faster than the first", () => {
    const first = simulate({ seconds: 4 * 3600, clicksPerSecond: 5 });
    const s = first.state;
    graduate(s, 1_700_000_000_000);
    for (const id of [
      "distinguished",
      "distinguished",
      "favorite",
      "legacy",
      "donor",
      "lifetime-terp",
    ])
      buyPrestige(s, id);
    s.runEarned = D(0);
    const second = simulate({
      seconds: 4 * 3600,
      clicksPerSecond: 5,
      state: s,
    });
    expect(second.milestones.canGraduate).not.toBeNull();
    expect(second.milestones.canGraduate!).toBeLessThan(
      first.milestones.canGraduate! * 0.8,
    );
  }, 60_000);
});
