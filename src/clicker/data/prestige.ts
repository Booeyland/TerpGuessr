import type { Effect, GeneratorId } from "../types";

/**
 * Graduation. Alumni Points are based on all-time offerings:
 *   total points = floor(cbrt(lifetime / POINT_SCALE) × doctorate multiplier)
 * Each point ever earned adds ALUMNI_BONUS production, even after spending it.
 */
export const GRADUATION_MIN = 1e12;
export const POINT_SCALE = 1e9;
export const ALUMNI_BONUS = 0.02;

export interface PrestigeDef {
  id: string;
  name: string;
  description: string;
  costs: number[];
  /** Effects applied once per level owned. */
  effects: Effect[];
  /** Generators granted at the start of each run, per level. */
  start?: Partial<Record<GeneratorId, number>>[];
  startOfferings?: number[];
  pointMult?: number;
}

export const PRESTIGE: PrestigeDef[] = [
  {
    id: "distinguished",
    name: "Distinguished Alumni",
    description: "+10% production per level, forever.",
    costs: [1, 3, 9, 27, 81],
    effects: [{ type: "global-mult", value: 1.1 }],
  },
  {
    id: "favorite",
    name: "Testudo's Favorite",
    description: "Doubles clicking power per level.",
    costs: [1, 5, 25],
    effects: [{ type: "click-mult", value: 2 }],
  },
  {
    id: "donor",
    name: "Generous Donor",
    description: "Start each run with offerings in the bank.",
    costs: [1, 8, 40],
    effects: [],
    startOfferings: [1e4, 1e6, 1e8],
  },
  {
    id: "legacy",
    name: "Legacy Admission",
    description: "Start each run with generators already working.",
    costs: [2, 10, 40],
    effects: [],
    start: [
      { freshman: 10 },
      { freshman: 10, sleepy: 10, study: 5 },
      { freshman: 25, sleepy: 20, study: 10, dining: 5, restaurant: 2 },
    ],
  },
  {
    id: "connections",
    name: "Campus Connections",
    description: "Upgrades cost 10% less per level.",
    costs: [3, 12, 48],
    effects: [{ type: "upgrade-cost", value: 0.9 }],
  },
  {
    id: "lifetime-terp",
    name: "Lifetime Terrapin",
    description:
      "Golden Testudos appear 20% more often and stay 15% longer per level.",
    costs: [2, 8, 32],
    effects: [
      { type: "golden-freq", value: 1.2 },
      { type: "golden-duration", value: 1.15 },
    ],
  },
  {
    id: "doctorate",
    name: "Honorary Doctorate",
    description: "Earn 15% more Alumni Points per level.",
    costs: [5, 25, 100],
    effects: [],
    pointMult: 0.15,
  },
  {
    id: "diamond",
    name: "Diamond Diploma",
    description: "Offline production +10% and +4 hours per level.",
    costs: [2, 6, 18, 54],
    effects: [
      { type: "offline-rate", value: 0.1 },
      { type: "offline-hours", value: 4 },
    ],
  },
  {
    id: "docent",
    name: "Museum Docent",
    description: "Collectible bonuses are 25% stronger per level.",
    costs: [10, 50],
    effects: [{ type: "collectible-mult", value: 1.25 }],
  },
];
export const PRESTIGE_BY_ID = Object.fromEntries(
  PRESTIGE.map((p) => [p.id, p]),
);
