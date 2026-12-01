import { deser, formatNumber } from "./num";
import { RANKS } from "./data/ranks";

/** Kept separate from the engine so the games hub stays lightweight. */
export const CLICKER_SAVE_KEY = "testudo-clicker:save:v1";

export interface ClickerSnapshot {
  rank: string;
  offerings: string;
  cps: string;
  lifetime: string;
  achievements: number;
  graduations: number;
}

export function readClickerSnapshot(): ClickerSnapshot | null {
  try {
    const raw = JSON.parse(localStorage.getItem(CLICKER_SAVE_KEY) || "null");
    if (!raw || typeof raw !== "object") return null;
    const lifetime = deser(raw.lifetime);
    let rank = 0;
    RANKS.forEach((r, i) => {
      if (lifetime.gte(r.at)) rank = i;
    });
    return {
      rank: RANKS[rank].name,
      offerings: formatNumber(deser(raw.offerings)),
      cps: formatNumber(deser(raw.summary?.cps), { decimals: 1 }),
      lifetime: formatNumber(lifetime),
      achievements: Array.isArray(raw.achievements)
        ? raw.achievements.length
        : 0,
      graduations: Number.isFinite(raw.graduations) ? raw.graduations : 0,
    };
  } catch {
    return null;
  }
}
