import type { Decimal } from "./num";

export type GeneratorId =
  | "freshman"
  | "sleepy"
  | "study"
  | "dining"
  | "restaurant"
  | "org"
  | "frat"
  | "business"
  | "dots"
  | "admin"
  | "factory"
  | "alumni"
  | "lab"
  | "space"
  | "interdim";

export type GeneratorGroup = "students" | "campus" | "institutions" | "cosmic";

export interface GeneratorDef {
  id: GeneratorId;
  name: string;
  plural: string;
  baseCost: number;
  baseCps: number;
  group: GeneratorGroup;
  description: string;
  /** Pixel sprite: rows of palette characters, "." is transparent. */
  sprite: string[];
}

export type Effect =
  | { type: "click-mult"; value: number }
  /** Adds this fraction of current offerings/sec to every click. */
  | { type: "click-cps"; value: number }
  | { type: "gen-mult"; gen: GeneratorId; value: number }
  | { type: "group-mult"; group: GeneratorGroup; value: number }
  /** Multiplies all production. */
  | { type: "global-mult"; value: number }
  /** Generator gets +value (fraction) per `source` generator owned. */
  | { type: "synergy"; gen: GeneratorId; source: GeneratorId; value: number }
  | { type: "gen-cost"; value: number }
  | { type: "upgrade-cost"; value: number }
  | { type: "golden-freq"; value: number }
  | { type: "golden-duration"; value: number }
  | { type: "event-duration"; value: number }
  | { type: "collectible-mult"; value: number }
  | { type: "alumni-bonus"; value: number }
  | { type: "offline-rate"; value: number }
  | { type: "offline-hours"; value: number };

export interface Requirement {
  lifetime?: number;
  runEarned?: number;
  clicks?: number;
  owned?: [GeneratorId, number];
  golden?: number;
  graduations?: number;
  collectibles?: number;
  achievements?: number;
}

export interface UpgradeDef {
  id: string;
  name: string;
  /** Short flavour line. The effect text is generated from `effects`. */
  flavor: string;
  cost: number;
  effects: Effect[];
  req: Requirement;
  kind: "click" | "generator" | "global" | "synergy" | "golden" | "choice";
  /** Only one upgrade from the same exclusive group can be owned per run. */
  exclusive?: string;
  gen?: GeneratorId;
}

export type Rarity =
  "common" | "uncommon" | "rare" | "epic" | "legendary" | "mythical";

export interface CollectibleDef {
  id: string;
  name: string;
  rarity: Rarity;
  icon: string;
  description: string;
  /** How it is earned. `drop` items come from Golden Testudos. */
  unlock:
    | { lifetime: number }
    | { clicks: number }
    | { event: string }
    | { graduations: number }
    | { owned: [GeneratorId, number] }
    | { drop: true };
}

export interface BuffEffect {
  production?: number;
  click?: number;
  gen?: GeneratorId;
  group?: GeneratorGroup;
  genMult?: number;
  discount?: number;
}

export interface Buff extends BuffEffect {
  id: string;
  label: string;
  source: "golden" | "event";
  endsAt: number;
  duration: number;
}

export interface Golden {
  x: number;
  y: number;
  expiresAt: number;
  spawnedAt: number;
}

export interface ClickerSettings {
  sound: boolean;
  particles: boolean;
  buy: 1 | 10 | 100 | "max";
  background: string | null;
}

export interface ClickerState {
  version: 1;
  createdAt: number;
  /** Wall-clock time through which production has been credited. */
  lastTick: number;
  offerings: Decimal;
  runEarned: Decimal;
  lifetime: Decimal;
  clickEarned: Decimal;
  autoEarned: Decimal;
  offlineEarned: Decimal;
  highestCps: Decimal;
  highestBalance: Decimal;
  generators: Record<GeneratorId, number>;
  upgrades: string[];
  generatorsBought: number;
  upgradesBought: number;
  clicks: number;
  runClicks: number;
  playTime: number;
  achievements: string[];
  collectibles: string[];
  graduations: number;
  alumniPoints: number;
  alumniEarned: number;
  prestige: Record<string, number>;
  goldenClicked: number;
  goldenMissed: number;
  eventsSeen: number;
  eventTypes: string[];
  buffs: Buff[];
  golden: Golden | null;
  nextGoldenAt: number;
  nextEventAt: number;
  /** Small flags used by hidden achievements. */
  flags: Record<string, boolean>;
  settings: ClickerSettings;
}

export interface Rates {
  cps: Decimal;
  baseCps: Decimal;
  click: Decimal;
  perGenerator: Record<GeneratorId, Decimal>;
  globalMult: number;
  clickMult: number;
  collectibleBonus: number;
  alumniBonus: number;
  genCostMult: number;
  upgradeCostMult: number;
  goldenFreq: number;
  goldenDuration: number;
  eventDuration: number;
  offlineRate: number;
  offlineHours: number;
}
