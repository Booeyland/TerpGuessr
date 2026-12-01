import { D, Decimal, ZERO } from "./num";
import type {
  Buff,
  ClickerState,
  Effect,
  GeneratorId,
  Rates,
  UpgradeDef,
} from "./types";
import {
  GENERATORS,
  GENERATOR_IDS,
  GEN,
  PRICE_GROWTH,
} from "./data/generators";
import { UPGRADE, UPGRADES } from "./data/upgrades";
import { COLLECTIBLES, COLLECTIBLE, RARITY_BONUS } from "./data/collectibles";
import {
  EVENT,
  EVENTS,
  EVENT_INTERVAL,
  GOLDEN_INTERVAL,
  GOLDEN_LIFETIME,
  GOLDEN_REWARDS,
} from "./data/events";
import {
  ALUMNI_BONUS,
  GRADUATION_MIN,
  POINT_SCALE,
  PRESTIGE,
  PRESTIGE_BY_ID,
} from "./data/prestige";
import { ACHIEVEMENTS } from "./data/achievements";
import { RANKS } from "./data/ranks";

export type Random = () => number;
export type BuyAmount = 1 | 10 | 100 | "max";
export interface Notice {
  kind: "achievement" | "collectible" | "event" | "golden" | "info";
  title: string;
  detail: string;
}

/** Gaps longer than this while the page is open (sleep, suspended tab) are paid as offline time. */
export const AWAY_THRESHOLD = 180_000;
export const BASE_OFFLINE_RATE = 0.5;
export const BASE_OFFLINE_HOURS = 8;

const between = ([min, max]: [number, number], random: Random) =>
  (min + (max - min) * random()) * 1000;

export function emptyGenerators() {
  return Object.fromEntries(GENERATOR_IDS.map((id) => [id, 0])) as Record<
    GeneratorId,
    number
  >;
}

export function newState(
  now = Date.now(),
  random: Random = Math.random,
): ClickerState {
  return {
    version: 1,
    createdAt: now,
    lastTick: now,
    offerings: ZERO,
    runEarned: ZERO,
    lifetime: ZERO,
    clickEarned: ZERO,
    autoEarned: ZERO,
    offlineEarned: ZERO,
    highestCps: ZERO,
    highestBalance: ZERO,
    generators: emptyGenerators(),
    upgrades: [],
    generatorsBought: 0,
    upgradesBought: 0,
    clicks: 0,
    runClicks: 0,
    playTime: 0,
    achievements: [],
    collectibles: [],
    graduations: 0,
    alumniPoints: 0,
    alumniEarned: 0,
    prestige: {},
    goldenClicked: 0,
    goldenMissed: 0,
    eventsSeen: 0,
    eventTypes: [],
    buffs: [],
    golden: null,
    // The first Golden Testudo and event arrive a little sooner.
    nextGoldenAt: now + between([90, 180], random),
    nextEventAt: now + between([150, 300], random),
    flags: {},
    settings: { sound: true, particles: true, buy: 1, background: null },
  };
}

export function rankIndex(s: Pick<ClickerState, "lifetime">) {
  let index = 0;
  RANKS.forEach((rank, i) => {
    if (s.lifetime.gte(rank.at)) index = i;
  });
  return index;
}

export const activeBuffs = (s: ClickerState, now: number) =>
  s.buffs.filter((b) => b.endsAt > now);

/** Every multiplier in the game is derived here from state, so nothing drifts. */
export function computeRates(s: ClickerState, now = Date.now()): Rates {
  let clickMult = 1,
    clickCps = 0,
    globalMult = 1,
    genCostMult = 1,
    upgradeCostMult = 1,
    goldenFreq = 1,
    goldenDuration = 1,
    eventDuration = 1,
    collectibleMult = 1,
    alumniBonus = ALUMNI_BONUS,
    offlineRate = BASE_OFFLINE_RATE,
    offlineHours = BASE_OFFLINE_HOURS;
  const genMult = Object.fromEntries(
    GENERATOR_IDS.map((g) => [g, 1]),
  ) as Record<GeneratorId, number>;
  const synergy = Object.fromEntries(
    GENERATOR_IDS.map((g) => [g, 0]),
  ) as Record<GeneratorId, number>;
  const apply = (e: Effect) => {
    switch (e.type) {
      case "click-mult":
        clickMult *= e.value;
        break;
      case "click-cps":
        clickCps += e.value;
        break;
      case "gen-mult":
        genMult[e.gen] *= e.value;
        break;
      case "group-mult":
        for (const g of GENERATORS)
          if (g.group === e.group) genMult[g.id] *= e.value;
        break;
      case "global-mult":
        globalMult *= e.value;
        break;
      case "synergy":
        synergy[e.gen] += e.value * s.generators[e.source];
        break;
      case "gen-cost":
        genCostMult *= e.value;
        break;
      case "upgrade-cost":
        upgradeCostMult *= e.value;
        break;
      case "golden-freq":
        goldenFreq *= e.value;
        break;
      case "golden-duration":
        goldenDuration *= e.value;
        break;
      case "event-duration":
        eventDuration *= e.value;
        break;
      case "collectible-mult":
        collectibleMult *= e.value;
        break;
      case "alumni-bonus":
        alumniBonus += e.value;
        break;
      case "offline-rate":
        offlineRate += e.value;
        break;
      case "offline-hours":
        offlineHours += e.value;
        break;
    }
  };
  for (const id of s.upgrades) UPGRADE[id]?.effects.forEach(apply);
  for (const p of PRESTIGE)
    for (let level = 0; level < (s.prestige[p.id] || 0); level++)
      p.effects.forEach(apply);

  const collectibleBonus =
    s.collectibles.reduce(
      (total, id) =>
        total + (COLLECTIBLE[id] ? RARITY_BONUS[COLLECTIBLE[id].rarity] : 0),
      0,
    ) * collectibleMult;
  const alumniMult = 1 + s.alumniEarned * alumniBonus;
  const permanent = globalMult * (1 + collectibleBonus) * alumniMult;

  let buffProduction = 1,
    buffClick = 1;
  const buffGen = Object.fromEntries(
    GENERATOR_IDS.map((g) => [g, 1]),
  ) as Record<GeneratorId, number>;
  for (const b of activeBuffs(s, now)) {
    if (b.production) buffProduction *= b.production;
    if (b.click) buffClick *= b.click;
    if (b.genMult && b.gen) buffGen[b.gen] *= b.genMult;
    if (b.genMult && b.group)
      for (const g of GENERATORS)
        if (g.group === b.group) buffGen[g.id] *= b.genMult;
  }

  let base = ZERO,
    unbuffed = ZERO;
  const perGenerator = {} as Record<GeneratorId, Decimal>;
  for (const g of GENERATORS) {
    const count = s.generators[g.id];
    const each = g.baseCps * genMult[g.id] * (1 + synergy[g.id]);
    const raw = D(each).mul(count);
    unbuffed = unbuffed.add(raw);
    const buffed = raw.mul(buffGen[g.id]);
    base = base.add(buffed);
    perGenerator[g.id] = buffed.mul(permanent * buffProduction);
  }
  const cps = base.mul(permanent * buffProduction);
  const click = D(clickMult).add(cps.mul(clickCps)).mul(buffClick);
  return {
    cps,
    baseCps: unbuffed.mul(permanent),
    click,
    perGenerator,
    globalMult: permanent * buffProduction,
    clickMult: clickMult * buffClick,
    collectibleBonus,
    alumniBonus: alumniMult - 1,
    genCostMult,
    upgradeCostMult,
    goldenFreq,
    goldenDuration,
    eventDuration,
    offlineRate: Math.min(1, offlineRate),
    offlineHours,
  };
}

const discount = (s: ClickerState, now: number) =>
  activeBuffs(s, now).reduce((m, b) => m * (1 - (b.discount || 0)), 1);

function earn(s: ClickerState, amount: Decimal) {
  s.offerings = s.offerings.add(amount);
  s.runEarned = s.runEarned.add(amount);
  s.lifetime = s.lifetime.add(amount);
  if (s.offerings.gt(s.highestBalance)) s.highestBalance = s.offerings;
}

// ---------- Clicking ----------
const recentClicks = new WeakMap<ClickerState, number[]>();
export function click(
  s: ClickerState,
  now = Date.now(),
  rates = computeRates(s, now),
) {
  const amount = rates.click;
  earn(s, amount);
  s.clickEarned = s.clickEarned.add(amount);
  s.clicks++;
  s.runClicks++;
  const hour = new Date(now).getHours();
  if (hour >= 2 && hour < 4) s.flags.nightOwl = true;
  const times = (recentClicks.get(s) || []).filter((t) => now - t < 1000);
  times.push(now);
  recentClicks.set(s, times);
  if (times.length >= 12) s.flags.caffeinated = true;
  return amount;
}

// ---------- Generators ----------
export function generatorQuote(
  s: ClickerState,
  gen: GeneratorId,
  amount: BuyAmount,
  rates: Rates,
  now = Date.now(),
): { count: number; cost: Decimal } {
  const owned = s.generators[gen];
  const first = D(GEN[gen].baseCost * rates.genCostMult * discount(s, now)).mul(
    Decimal.pow(PRICE_GROWTH, owned),
  );
  const costOf = (k: number) =>
    first.mul(Decimal.pow(PRICE_GROWTH, k).sub(1)).div(PRICE_GROWTH - 1);
  if (amount !== "max") return { count: amount, cost: costOf(amount) };
  if (s.offerings.lt(first)) return { count: 0, cost: first };
  let k = Math.floor(
    s.offerings
      .mul(PRICE_GROWTH - 1)
      .div(first)
      .add(1)
      .log10() / Math.log10(PRICE_GROWTH),
  );
  k = Math.max(1, Math.min(k, 10000));
  while (k > 1 && costOf(k).gt(s.offerings)) k--;
  return { count: k, cost: costOf(k) };
}

export function buyGenerator(
  s: ClickerState,
  gen: GeneratorId,
  amount: BuyAmount,
  rates = computeRates(s),
  now = Date.now(),
) {
  const quote = generatorQuote(s, gen, amount, rates, now);
  if (!quote.count || quote.cost.gt(s.offerings)) return 0;
  s.offerings = s.offerings.sub(quote.cost);
  s.generators[gen] += quote.count;
  s.generatorsBought += quote.count;
  return quote.count;
}

// ---------- Upgrades ----------
export function requirementMet(s: ClickerState, req: UpgradeDef["req"]) {
  return (
    (req.lifetime === undefined || s.lifetime.gte(req.lifetime)) &&
    (req.runEarned === undefined || s.runEarned.gte(req.runEarned)) &&
    (req.clicks === undefined || s.clicks >= req.clicks) &&
    (req.owned === undefined || s.generators[req.owned[0]] >= req.owned[1]) &&
    (req.golden === undefined || s.goldenClicked >= req.golden) &&
    (req.graduations === undefined || s.graduations >= req.graduations) &&
    (req.collectibles === undefined ||
      s.collectibles.length >= req.collectibles) &&
    (req.achievements === undefined ||
      s.achievements.length >= req.achievements)
  );
}

export type UpgradeStatus = "owned" | "available" | "locked" | "excluded";
export function upgradeStatus(s: ClickerState, def: UpgradeDef): UpgradeStatus {
  if (s.upgrades.includes(def.id)) return "owned";
  if (
    def.exclusive &&
    s.upgrades.some((id) => UPGRADE[id]?.exclusive === def.exclusive)
  )
    return "excluded";
  return requirementMet(s, def.req) ? "available" : "locked";
}

export const upgradeCost = (
  s: ClickerState,
  def: UpgradeDef,
  rates: Rates,
  now = Date.now(),
) => D(def.cost * rates.upgradeCostMult * discount(s, now));

export function buyUpgrade(
  s: ClickerState,
  id: string,
  rates = computeRates(s),
  now = Date.now(),
) {
  const def = UPGRADE[id];
  if (!def || upgradeStatus(s, def) !== "available") return false;
  const cost = upgradeCost(s, def, rates, now);
  if (cost.gt(s.offerings)) return false;
  s.offerings = s.offerings.sub(cost);
  s.upgrades.push(id);
  s.upgradesBought++;
  return true;
}

export function describeEffect(e: Effect) {
  const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;
  switch (e.type) {
    case "click-mult":
      return `Clicking power ×${e.value}`;
    case "click-cps":
      return `Clicks gain +${pct(e.value)} of offerings/sec`;
    case "gen-mult":
      return `${GEN[e.gen].plural} ×${e.value}`;
    case "group-mult":
      return `${e.group} ×${e.value}`;
    case "global-mult":
      return e.value >= 2
        ? `All production ×${e.value}`
        : `All production +${pct(e.value - 1)}`;
    case "synergy":
      return `${GEN[e.gen].plural} +${pct(e.value)} per ${GEN[e.source].name}`;
    case "gen-cost":
      return `Generators cost ${pct(1 - e.value)} less`;
    case "upgrade-cost":
      return `Upgrades cost ${pct(1 - e.value)} less`;
    case "golden-freq":
      return `Golden Testudos +${pct(e.value - 1)} more often`;
    case "golden-duration":
      return `Golden Testudos stay +${pct(e.value - 1)} longer`;
    case "event-duration":
      return `Events last +${pct(e.value - 1)} longer`;
    case "collectible-mult":
      return `Collectible bonuses ×${e.value}`;
    case "alumni-bonus":
      return `Alumni Points +${pct(e.value)} production each`;
    case "offline-rate":
      return `Offline production +${pct(e.value)}`;
    case "offline-hours":
      return `Offline limit +${e.value} hours`;
  }
}

export function describeRequirement(req: UpgradeDef["req"]) {
  const n = (v: number) =>
    v >= 1e6
      ? v.toExponential(1).replace("e+", "e")
      : v.toLocaleString("en-US");
  const parts: string[] = [];
  if (req.lifetime !== undefined)
    parts.push(`${n(req.lifetime)} all-time offerings`);
  if (req.runEarned !== undefined)
    parts.push(`${n(req.runEarned)} offerings this run`);
  if (req.clicks !== undefined) parts.push(`${n(req.clicks)} clicks`);
  if (req.owned)
    parts.push(
      `${req.owned[1]} ${req.owned[1] === 1 ? GEN[req.owned[0]].name : GEN[req.owned[0]].plural}`,
    );
  if (req.golden !== undefined)
    parts.push(`${req.golden} Golden Testudo${req.golden === 1 ? "" : "s"}`);
  if (req.graduations !== undefined)
    parts.push(
      `${req.graduations} graduation${req.graduations === 1 ? "" : "s"}`,
    );
  if (req.collectibles !== undefined)
    parts.push(`${req.collectibles} collectibles`);
  if (req.achievements !== undefined)
    parts.push(`${req.achievements} achievements`);
  return "Requires " + parts.join(", ");
}

// ---------- Golden Testudo ----------
export function scheduleGolden(
  s: ClickerState,
  now: number,
  rates: Rates,
  random: Random,
) {
  s.nextGoldenAt = now + between(GOLDEN_INTERVAL, random) / rates.goldenFreq;
}

export function spawnGolden(
  s: ClickerState,
  now: number,
  rates: Rates,
  random: Random,
) {
  s.golden = {
    x: 8 + random() * 76,
    y: 10 + random() * 70,
    spawnedAt: now,
    expiresAt: now + GOLDEN_LIFETIME * 1000 * rates.goldenDuration,
  };
}

function addBuff(s: ClickerState, buff: Omit<Buff, "endsAt">, now: number) {
  // Re-triggering the same effect refreshes it instead of stacking forever.
  s.buffs = s.buffs.filter((b) => b.id !== buff.id);
  s.buffs.push({ ...buff, endsAt: now + buff.duration * 1000 });
}

export function claimGolden(
  s: ClickerState,
  now = Date.now(),
  random: Random = Math.random,
): Notice | null {
  if (!s.golden || now > s.golden.expiresAt) return null;
  const rates = computeRates(s, now);
  s.golden = null;
  s.goldenClicked++;
  scheduleGolden(s, now, rates, random);
  const owned = GENERATORS.filter((g) => s.generators[g.id] > 0);
  const drops = COLLECTIBLES.filter(
    (c) => "drop" in c.unlock && !s.collectibles.includes(c.id),
  );
  const pool = GOLDEN_REWARDS.filter(
    (r) =>
      (r.id !== "gen" || owned.length) &&
      (r.id !== "collectible" || drops.length),
  );
  let roll = random() * pool.reduce((t, r) => t + r.weight, 0);
  const reward = pool.find((r) => (roll -= r.weight) < 0) || pool[0];
  switch (reward.id) {
    case "frenzy":
      addBuff(
        s,
        {
          id: "g-frenzy",
          label: "Turtle Frenzy",
          source: "golden",
          production: 7,
          duration: 60,
        },
        now,
      );
      return {
        kind: "golden",
        title: "Turtle Frenzy!",
        detail: "×7 production for 60 seconds.",
      };
    case "click":
      addBuff(
        s,
        {
          id: "g-click",
          label: "Bronze Fingers",
          source: "golden",
          click: 50,
          duration: 15,
        },
        now,
      );
      return {
        kind: "golden",
        title: "Bronze Fingers!",
        detail: "×50 clicking power for 15 seconds.",
      };
    case "gen": {
      const g = owned[Math.floor(random() * owned.length)];
      addBuff(
        s,
        {
          id: "g-gen",
          label: `${g.name} Rally`,
          source: "golden",
          gen: g.id,
          genMult: 10,
          duration: 45,
        },
        now,
      );
      return {
        kind: "golden",
        title: `${g.name} Rally!`,
        detail: `${g.plural} ×10 for 45 seconds.`,
      };
    }
    case "discount":
      addBuff(
        s,
        {
          id: "g-sale",
          label: "Bookstore Sale",
          source: "golden",
          discount: 0.25,
          duration: 60,
        },
        now,
      );
      return {
        kind: "golden",
        title: "Bookstore Sale!",
        detail: "Everything costs 25% less for 60 seconds.",
      };
    case "collectible": {
      const item = drops[Math.floor(random() * drops.length)];
      s.collectibles.push(item.id);
      return {
        kind: "collectible",
        title: `Found: ${item.name}`,
        detail: `${cap(item.rarity)} collectible from a Golden Testudo.`,
      };
    }
    default: {
      const amount = Decimal.min(s.offerings.mul(0.15), rates.cps.mul(900)).add(
        13,
      );
      earn(s, amount);
      return {
        kind: "golden",
        title: "Lucky Shell!",
        detail: `+${amount.lt(1e6) ? Math.floor(amount.toNumber()).toLocaleString("en-US") : amount.toExponential(2)} offerings.`,
      };
    }
  }
}
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);

// ---------- Random events ----------
export function startEvent(
  s: ClickerState,
  now: number,
  rates: Rates,
  random: Random,
): Notice {
  const rank = rankIndex(s);
  const last = s.buffs.find((b) => b.source === "event")?.id;
  const pool = EVENTS.filter(
    (e) => (e.minRank || 0) <= rank && "e-" + e.id !== last,
  );
  let roll = random() * pool.reduce((t, e) => t + e.weight, 0);
  const event = pool.find((e) => (roll -= e.weight) < 0) || pool[0];
  s.buffs = s.buffs.filter((b) => b.source !== "event");
  const duration = event.duration * rates.eventDuration;
  addBuff(
    s,
    {
      id: "e-" + event.id,
      label: event.name,
      source: "event",
      production: event.production,
      click: event.click,
      gen: event.gen,
      group: event.group,
      genMult: event.genMult,
      duration,
    },
    now,
  );
  if (event.instant) earn(s, rates.cps.mul(event.instant).add(100));
  s.eventsSeen++;
  if (!s.eventTypes.includes(event.id)) s.eventTypes.push(event.id);
  s.nextEventAt = now + duration * 1000 + between(EVENT_INTERVAL, random);
  return { kind: "event", title: event.name, detail: event.effect };
}

// ---------- Unlocks ----------
export function checkUnlocks(s: ClickerState, rates: Rates): Notice[] {
  const notices: Notice[] = [];
  if (s.runEarned.gte(1e6) && s.runClicks < 20) s.flags.handsOff = true;
  if (s.offerings.gte(1e6) && GENERATOR_IDS.every((g) => !s.generators[g]))
    s.flags.pennyPincher = true;
  for (const item of COLLECTIBLES) {
    if (s.collectibles.includes(item.id)) continue;
    const u = item.unlock;
    const earned =
      ("lifetime" in u && s.lifetime.gte(u.lifetime)) ||
      ("clicks" in u && s.clicks >= u.clicks) ||
      ("event" in u && s.eventTypes.includes(u.event)) ||
      ("graduations" in u && s.graduations >= u.graduations) ||
      ("owned" in u && s.generators[u.owned[0]] >= u.owned[1]);
    if (earned) {
      s.collectibles.push(item.id);
      notices.push({
        kind: "collectible",
        title: `New collectible: ${item.name}`,
        detail: `${cap(item.rarity)} · +${RARITY_BONUS[item.rarity] * 100}% production`,
      });
    }
  }
  for (const def of ACHIEVEMENTS) {
    if (s.achievements.includes(def.id)) continue;
    if (def.check(s, rates)) {
      s.achievements.push(def.id);
      notices.push({
        kind: "achievement",
        title: def.name,
        detail: def.description,
      });
    }
  }
  return notices;
}

// ---------- Ticking ----------
export interface TickResult {
  notices: Notice[];
  away?: OfflineReport;
}

export function tick(
  s: ClickerState,
  now = Date.now(),
  random: Random = Math.random,
): TickResult {
  const dt = now - s.lastTick;
  if (dt < 0) {
    // The clock moved backwards. Never pay negative time; just resync.
    s.lastTick = now;
    return { notices: [] };
  }
  if (dt > AWAY_THRESHOLD) {
    const away = applyOffline(s, now);
    return { notices: [], away: away || undefined };
  }
  const notices: Notice[] = [];
  // Credit production up to each buff's expiry separately so a 60s frenzy pays exactly 60s.
  let cursor = s.lastTick;
  const boundaries = s.buffs
    .map((b) => b.endsAt)
    .filter((t) => t > cursor && t < now)
    .sort((a, b) => a - b);
  for (const boundary of [...boundaries, now]) {
    const rates = computeRates(s, cursor);
    const earned = rates.cps.mul((boundary - cursor) / 1000);
    earn(s, earned);
    s.autoEarned = s.autoEarned.add(earned);
    cursor = boundary;
  }
  s.playTime += dt;
  s.lastTick = now;
  s.buffs = activeBuffs(s, now);
  const rates = computeRates(s, now);
  if (rates.cps.gt(s.highestCps)) s.highestCps = rates.cps;

  if (s.golden && now > s.golden.expiresAt) {
    s.golden = null;
    s.goldenMissed++;
    scheduleGolden(s, now, rates, random);
  } else if (!s.golden && now >= s.nextGoldenAt)
    spawnGolden(s, now, rates, random);
  if (now >= s.nextEventAt) notices.push(startEvent(s, now, rates, random));
  notices.push(...checkUnlocks(s, rates));
  return { notices };
}

// ---------- Offline ----------
export interface OfflineReport {
  elapsed: number;
  credited: number;
  earned: Decimal;
  rate: Decimal;
  ratePercent: number;
  capHours: number;
}

export function applyOffline(
  s: ClickerState,
  now = Date.now(),
  random: Random = Math.random,
): OfflineReport | null {
  const elapsed = Math.max(0, now - s.lastTick);
  // Short gaps are paid at full rate by the next tick instead.
  if (elapsed < AWAY_THRESHOLD) return null;
  s.lastTick = now;
  s.buffs = activeBuffs(s, now);
  if (s.golden && s.golden.expiresAt < now) s.golden = null;
  const rates = computeRates(s, now);
  const credited = Math.min(elapsed, rates.offlineHours * 3600_000);
  const rate = rates.baseCps.mul(rates.offlineRate);
  const earned = rate.mul(credited / 1000);
  earn(s, earned);
  s.offlineEarned = s.offlineEarned.add(earned);
  if (elapsed >= 24 * 3600_000) s.flags.touchGrass = true;
  // Don't greet a returning player with an instant Golden Testudo and event at once.
  if (s.nextGoldenAt < now) s.nextGoldenAt = now + between([30, 90], random);
  if (s.nextEventAt < now) s.nextEventAt = now + between([60, 180], random);
  return {
    elapsed,
    credited,
    earned,
    rate,
    ratePercent: Math.round(rates.offlineRate * 100),
    capHours: rates.offlineHours,
  };
}

// ---------- Graduation ----------
export function alumniPreview(s: ClickerState) {
  const doctorate = s.prestige.doctorate || 0;
  const mult = 1 + (PRESTIGE_BY_ID.doctorate.pointMult || 0) * doctorate;
  const total = Math.floor(
    Math.cbrt(s.lifetime.div(POINT_SCALE).toNumber()) * mult,
  );
  const pending = Math.max(0, total - s.alumniEarned);
  return {
    total,
    pending,
    canGraduate: s.runEarned.gte(GRADUATION_MIN) && pending >= 1,
    progress: Math.min(1, s.runEarned.div(GRADUATION_MIN).toNumber()),
  };
}

export function startingKit(s: ClickerState) {
  const generators = emptyGenerators();
  const legacy = PRESTIGE_BY_ID.legacy;
  const level = s.prestige.legacy || 0;
  if (level && legacy.start)
    for (const [gen, n] of Object.entries(legacy.start[level - 1]))
      generators[gen as GeneratorId] = n || 0;
  const donor = s.prestige.donor || 0;
  const offerings = donor
    ? D(PRESTIGE_BY_ID.donor.startOfferings![donor - 1])
    : ZERO;
  return { generators, offerings };
}

export function graduate(
  s: ClickerState,
  now = Date.now(),
  random: Random = Math.random,
) {
  const preview = alumniPreview(s);
  if (!preview.canGraduate) return false;
  if (!s.upgrades.some((u) => u.startsWith("major-")))
    s.flags.undeclared = true;
  s.alumniPoints += preview.pending;
  s.alumniEarned += preview.pending;
  s.graduations++;
  const kit = startingKit(s);
  s.offerings = kit.offerings;
  s.generators = kit.generators;
  s.runEarned = ZERO;
  s.upgrades = [];
  s.buffs = [];
  s.golden = null;
  s.runClicks = 0;
  s.nextGoldenAt = now + between([60, 150], random);
  s.nextEventAt = now + between([120, 240], random);
  s.lastTick = now;
  return true;
}

export function buyPrestige(s: ClickerState, id: string) {
  const def = PRESTIGE_BY_ID[id];
  const level = s.prestige[id] || 0;
  if (!def || level >= def.costs.length || s.alumniPoints < def.costs[level])
    return false;
  s.alumniPoints -= def.costs[level];
  s.prestige[id] = level + 1;
  // Starting-kit upgrades apply at once if the run has barely started.
  if ((id === "legacy" || id === "donor") && s.runEarned.lt(1000)) {
    const kit = startingKit(s);
    for (const g of GENERATOR_IDS)
      s.generators[g] = Math.max(s.generators[g], kit.generators[g]);
    if (kit.offerings.gt(s.offerings)) s.offerings = kit.offerings;
  }
  return true;
}

export const visibleUpgrades = (s: ClickerState) =>
  UPGRADES.filter((u) => upgradeStatus(s, u) === "available");
export const ownedGeneratorTypes = (s: ClickerState) =>
  GENERATOR_IDS.filter((g) => s.generators[g] > 0).length;
export { EVENT };
