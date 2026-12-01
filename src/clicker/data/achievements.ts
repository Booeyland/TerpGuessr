import type { ClickerState, GeneratorId, Rates } from "../types";
import { GENERATORS } from "./generators";
import { COLLECTIBLES } from "./collectibles";
import { EVENTS } from "./events";
import { PRESTIGE } from "./prestige";
import { RANKS } from "./ranks";
import { formatNumber } from "../num";

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  /** Hidden achievements show as "???" until unlocked. */
  secret?: boolean;
  check: (s: ClickerState, r: Rates) => boolean;
}

const a = (
  id: string,
  name: string,
  description: string,
  check: AchievementDef["check"],
  secret = false,
): AchievementDef => ({ id, name, description, check, secret });

const fmt = (n: number) => formatNumber(n).toLowerCase();

const lifetime: [number, string][] = [
  [100, "Spare Change"],
  [1000, "Pocket Offerings"],
  [10000, "Small Shrine"],
  [1e5, "Midterm Crisis"],
  [1e6, "Finals Week Survivor"],
  [1e7, "Dean's List"],
  [1e8, "Honors College"],
  [1e9, "Campus Economist"],
  [1e10, "Thesis Defense"],
  [1e11, "Tenure Track"],
  [1e12, "Testudo Trillionaire"],
  [1e15, "Quadrillion Quad"],
  [1e18, "Endowment Envy"],
  [1e21, "Shell Shock"],
  [1e24, "Bronze Age"],
  [1e30, "Beyond Numbers"],
];
const clicks: [number, string][] = [
  [1, "Fear the Turtle"],
  [100, "Freshman Energy"],
  [1000, "Nose Polisher"],
  [10000, "Carpal Tunnel Terp"],
  [50000, "Bronze Fingertips"],
  [100000, "The Nose Knows"],
];
const cps: [number, string][] = [
  [10, "Trickle of Tribute"],
  [100, "Steady Stream"],
  [1000, "Offering Pipeline"],
  [1e5, "Tribute Torrent"],
  [1e7, "Industrial Devotion"],
  [1e9, "Billion a Second"],
  [1e12, "Trillion a Second"],
  [1e15, "Relativistic Reverence"],
];
const enrolled: Record<GeneratorId, [string, string]> = {
  freshman: ["Welcome Week", "Campus Tour Guide"],
  sleepy: ["Pulling an All-Nighter", "Collective Insomnia"],
  study: ["Group Study", "Quiet Floor Regulars"],
  dining: ["Meal Plan", "All-You-Can-Offer"],
  restaurant: ["Late-Night Order", "Route 1 Mogul"],
  org: ["Joined a Club", "Activities Fair Overlord"],
  frat: ["Bid Day", "Greek Life Empire"],
  business: ["Business Casual", "Hostile Takeover"],
  dots: ["First Citation", "Parking Ticket Industrial Complex"],
  admin: ["Strategic Planning", "Bureaucratic Singularity"],
  factory: ["Assembly Required", "Bronze Industrial Revolution"],
  alumni: ["Stay Connected", "Six Degrees of Testudo"],
  lab: ["Hypothesis", "Nobel-Adjacent"],
  space: ["Liftoff", "Interplanetary Terp"],
  interdim: ["Rift Opened", "Multiverse Manager"],
};
const totalOwned = (s: ClickerState) =>
  Object.values(s.generators).reduce((t, n) => t + n, 0);

export const ACHIEVEMENTS: AchievementDef[] = [
  ...lifetime.map(([n, name]) =>
    a(`life-${n}`, name, `Earn ${fmt(n)} offerings in total.`, (s) =>
      s.lifetime.gte(n),
    ),
  ),
  ...clicks.map(([n, name]) =>
    a(
      `clicks-${n}`,
      name,
      n === 1
        ? "Click Testudo for the first time."
        : `Click Testudo ${fmt(n)} times.`,
      (s) => s.clicks >= n,
    ),
  ),
  ...[1e4, 1e8, 1e12].map((n, i) =>
    a(
      `click-earned-${n}`,
      ["Hands-On Learning", "Manual Labor", "Artisanal Offerings"][i],
      `Earn ${fmt(n)} offerings by clicking.`,
      (s) => s.clickEarned.gte(n),
    ),
  ),
  ...cps.map(([n, name]) =>
    a(`cps-${n}`, name, `Reach ${fmt(n)} offerings per second.`, (_, r) =>
      r.cps.gte(n),
    ),
  ),
  ...GENERATORS.flatMap((g) => [
    a(
      `own-${g.id}-1`,
      enrolled[g.id][0],
      `Own your first ${g.name}.`,
      (s) => s.generators[g.id] >= 1,
    ),
    a(
      `own-${g.id}-100`,
      enrolled[g.id][1],
      `Own 100 ${g.plural}.`,
      (s) => s.generators[g.id] >= 100,
    ),
  ]),
  a(
    "diversified",
    "Diversified Portfolio",
    "Own at least one of every generator.",
    (s) => Object.values(s.generators).every((n) => n >= 1),
  ),
  a("monopoly", "Maryland Monopoly", "Own 100 of every generator.", (s) =>
    Object.values(s.generators).every((n) => n >= 100),
  ),
  ...[100, 500, 1000].map((n, i) =>
    a(
      `gens-${n}`,
      ["Growing Campus", "Sprawling Campus", "Megaversity"][i],
      `Own ${n} generators at once.`,
      (s) => totalOwned(s) >= n,
    ),
  ),
  ...[10, 25, 50, 100].map((n, i) =>
    a(
      `upgrades-${n}`,
      ["Course Load", "Double Major", "Triple Major", "Degree Collector"][i],
      `Buy ${n} upgrades in total.`,
      (s) => s.upgradesBought >= n,
    ),
  ),
  a("choice-made", "Declared", "Make your first exclusive choice.", (s) =>
    s.upgrades.some((u) => /^(major|housing|path)-/.test(u)),
  ),
  ...[1, 7, 27, 77].map((n, i) =>
    a(
      `golden-${n}`,
      ["Golden Opportunity", "Lucky Seven", "Gilded Turtle", "Golden Era"][i],
      `Click ${n === 1 ? "your first Golden Testudo" : n + " Golden Testudos"}.`,
      (s) => s.goldenClicked >= n,
    ),
  ),
  ...[1, 10, 50].map((n, i) =>
    a(
      `events-${n}`,
      ["Breaking News", "Campus Regular", "Seen It All Before"][i],
      `Experience ${n === 1 ? "a campus event" : n + " campus events"}.`,
      (s) => s.eventsSeen >= n,
    ),
  ),
  a(
    "events-all",
    "Full Calendar",
    "Experience every kind of campus event.",
    (s) => EVENTS.every((e) => s.eventTypes.includes(e.id)),
  ),
  ...[1, 10, 25, 50].map((n, i) =>
    a(
      `collect-${n}`,
      ["First Find", "Collector", "Archivist", "Museum Curator"][i],
      `Unlock ${n === 1 ? "a collectible" : n + " unique collectibles"}.`,
      (s) => s.collectibles.length >= n,
    ),
  ),
  a(
    "collect-all",
    "Complete Collection",
    "Unlock every collectible.",
    (s) => s.collectibles.length >= COLLECTIBLES.length,
  ),
  a("mythical", "Myth Confirmed", "Unlock a mythical collectible.", (s) =>
    COLLECTIBLES.some(
      (c) => c.rarity === "mythical" && s.collectibles.includes(c.id),
    ),
  ),
  ...[1, 3, 10, 25].map((n, i) =>
    a(
      `grad-${n}`,
      [
        "First Degree",
        "Double Degree",
        "Professional Student",
        "Eternal Undergrad",
      ][i],
      n === 1 ? "Graduate for the first time." : `Graduate ${n} times.`,
      (s) => s.graduations >= n,
    ),
  ),
  a("prestige-1", "Alumni Benefits", "Buy a permanent alumni upgrade.", (s) =>
    Object.values(s.prestige).some((n) => n > 0),
  ),
  a(
    "prestige-10",
    "Card-Carrying Alumnus",
    "Own 10 alumni upgrade levels.",
    (s) => Object.values(s.prestige).reduce((t, n) => t + n, 0) >= 10,
  ),
  a("prestige-max", "Lifetime Member", "Max out every alumni upgrade.", (s) =>
    PRESTIGE.every((p) => (s.prestige[p.id] || 0) >= p.costs.length),
  ),
  a("rank-legend", "Campus Legend", "Reach the Campus Legend rank.", (s) =>
    s.lifetime.gte(RANKS[11].at),
  ),
  a("rank-max", "Campus Deity", "Reach the highest progression rank.", (s) =>
    s.lifetime.gte(RANKS[RANKS.length - 1].at),
  ),
  a(
    "touch-grass",
    "Touch Grass",
    "Return after being offline for 24 hours.",
    (s) => !!s.flags.touchGrass,
    true,
  ),
  a(
    "night-owl",
    "Night Owl",
    "Rub the nose between 2 and 4 AM.",
    (s) => !!s.flags.nightOwl,
    true,
  ),
  a(
    "caffeinated",
    "Caffeinated",
    "Click 12 times in a single second.",
    (s) => !!s.flags.caffeinated,
    true,
  ),
  a(
    "hands-off",
    "Hands-Off Approach",
    "Earn 1 million offerings in a run with fewer than 20 clicks.",
    (s) => !!s.flags.handsOff,
    true,
  ),
  a(
    "missed-it",
    "It Got Away",
    "Let a Golden Testudo disappear.",
    (s) => s.goldenMissed >= 1,
    true,
  ),
  a(
    "undeclared",
    "Proudly Undeclared",
    "Graduate without declaring a major.",
    (s) => !!s.flags.undeclared,
    true,
  ),
  a(
    "penny-pincher",
    "Penny Pincher",
    "Hold 1 million offerings with no generators.",
    (s) => !!s.flags.pennyPincher,
    true,
  ),
  a(
    "lucky-day",
    "Lucky Day",
    "Have three temporary boosts active at once.",
    (s) => s.buffs.length >= 3,
    true,
  ),
];
export const ACHIEVEMENT = Object.fromEntries(
  ACHIEVEMENTS.map((x) => [x.id, x]),
);
