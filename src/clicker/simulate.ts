import {
  buyGenerator,
  buyUpgrade,
  claimGolden,
  click,
  computeRates,
  generatorQuote,
  newState,
  ownedGeneratorTypes,
  tick,
  alumniPreview,
  upgradeCost,
  upgradeStatus,
} from "./engine";
import { GENERATORS } from "./data/generators";
import { UPGRADES } from "./data/upgrades";
import type { ClickerState } from "./types";

/** Deterministic pseudo-random numbers so simulations are reproducible. */
export function seeded(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SimulationReport {
  milestones: Record<string, number | null>;
  state: ClickerState;
}

/**
 * A greedy bot: clicks `cps` times per second, claims Golden Testudos, and buys
 * whatever pays for itself fastest. Use it to catch broken pacing.
 */
export function simulate({
  seconds = 6 * 3600,
  clicksPerSecond = 5,
  golden = true,
  seed = 7,
  state,
}: {
  seconds?: number;
  clicksPerSecond?: number;
  golden?: boolean;
  seed?: number;
  state?: ClickerState;
} = {}): SimulationReport {
  const random = seeded(seed);
  let now = 1_700_000_000_000;
  const s = state || newState(now, random);
  s.lastTick = now;
  if (state) {
    s.nextGoldenAt = now + 60_000;
    s.nextEventAt = now + 120_000;
  }
  if (!golden) s.nextGoldenAt = s.nextEventAt = Infinity;
  const milestones: Record<string, number | null> = {
    firstGenerator: null,
    firstUpgrade: null,
    threeGeneratorTypes: null,
    fiveGeneratorTypes: null,
    lifetime1e6: null,
    lifetime1e9: null,
    canGraduate: null,
  };
  const mark = (key: string, t: number) => {
    if (milestones[key] === null) milestones[key] = t;
  };
  for (let t = 1; t <= seconds; t++) {
    now += 1000;
    tick(s, now, random);
    if (s.golden && golden) claimGolden(s, now, random);
    let rates = computeRates(s, now);
    for (let i = 0; i < clicksPerSecond; i++) click(s, now, rates);
    // Greedy purchase loop: best payback first.
    for (let guard = 0; guard < 50; guard++) {
      rates = computeRates(s, now);
      const base = rates.cps.add(rates.click.mul(clicksPerSecond));
      let best: {
        kind: "gen" | "up";
        id: string;
        payback: number;
        cost: number;
      } | null = null;
      for (const g of GENERATORS) {
        const q = generatorQuote(s, g.id, 1, rates, now);
        s.generators[g.id]++;
        const r2 = computeRates(s, now);
        s.generators[g.id]--;
        const gain = r2.cps
          .add(r2.click.mul(clicksPerSecond))
          .sub(base)
          .toNumber();
        if (gain <= 0) continue;
        const payback = q.cost.toNumber() / gain;
        if (!best || payback < best.payback)
          best = { kind: "gen", id: g.id, payback, cost: q.cost.toNumber() };
      }
      for (const u of UPGRADES) {
        if (upgradeStatus(s, u) !== "available") continue;
        s.upgrades.push(u.id);
        const r2 = computeRates(s, now);
        s.upgrades.pop();
        const gain = r2.cps
          .add(r2.click.mul(clicksPerSecond))
          .sub(base)
          .toNumber();
        const cost = upgradeCost(s, u, rates, now).toNumber();
        // Utility upgrades (golden, cost) get a nominal value so bots still buy them.
        const payback =
          gain > 0
            ? cost / gain
            : cost / Math.max(1e-9, base.toNumber() * 0.02);
        if (!best || payback < best.payback)
          best = { kind: "up", id: u.id, payback, cost };
      }
      if (!best || s.offerings.lt(best.cost)) break;
      const bought =
        best.kind === "gen"
          ? buyGenerator(s, best.id as never, 1, rates, now) > 0
          : buyUpgrade(s, best.id, rates, now);
      if (!bought) break;
      if (best.kind === "gen") mark("firstGenerator", t);
      else mark("firstUpgrade", t);
    }
    if (ownedGeneratorTypes(s) >= 3) mark("threeGeneratorTypes", t);
    if (ownedGeneratorTypes(s) >= 5) mark("fiveGeneratorTypes", t);
    if (s.lifetime.gte(1e6)) mark("lifetime1e6", t);
    if (s.lifetime.gte(1e9)) mark("lifetime1e9", t);
    if (alumniPreview(s).canGraduate) {
      mark("canGraduate", t);
      break;
    }
  }
  return { milestones, state: s };
}
