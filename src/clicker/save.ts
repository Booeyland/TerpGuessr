import { deser, ser } from "./num";
import { computeRates, emptyGenerators, newState } from "./engine";
import { CLICKER_SAVE_KEY } from "./summary";
import type { Buff, ClickerState, GeneratorId } from "./types";
import { GENERATOR_IDS } from "./data/generators";
import { UPGRADE } from "./data/upgrades";
import { COLLECTIBLE } from "./data/collectibles";
import { ACHIEVEMENT } from "./data/achievements";
import { PRESTIGE_BY_ID } from "./data/prestige";
import { EVENT } from "./data/events";

/**
 * Testudo Clicker keeps its own namespace so it can never disturb TerpGuessr or
 * Campus Detective saves. Local saves are editable by the player; they are
 * personal progress, never an authoritative competitive record.
 */
export const CLICKER_KEYS = {
  save: CLICKER_SAVE_KEY,
  backup: "testudo-clicker:save:corrupt-backup",
  lock: "testudo-clicker:active-tab",
};
export const SAVE_VERSION = 1;
const DECIMALS = [
  "offerings",
  "runEarned",
  "lifetime",
  "clickEarned",
  "autoEarned",
  "offlineEarned",
  "highestCps",
  "highestBalance",
] as const;

export function serialize(s: ClickerState) {
  const out: Record<string, unknown> = {
    ...s,
    savedAt: Date.now(),
    // Read by the games hub without loading the engine.
    summary: { cps: ser(computeRates(s).baseCps) },
  };
  for (const key of DECIMALS) out[key] = ser(s[key]);
  return out;
}

const num = (v: unknown, fallback = 0, min = 0) =>
  typeof v === "number" && Number.isFinite(v) && v >= min ? v : fallback;
const strings = (v: unknown, known: Record<string, unknown>) =>
  Array.isArray(v)
    ? [
        ...new Set(
          v.filter((x): x is string => typeof x === "string" && x in known),
        ),
      ]
    : [];

/** Upgrade older save formats. Add a case per version bump. */
export function migrate(raw: Record<string, unknown>): Record<string, unknown> {
  const version = num(raw.version, 0);
  if (version > SAVE_VERSION)
    throw new Error("This save comes from a newer version of Testudo Clicker.");
  // Version 0 (pre-release) used "cookies"-style names; map if present.
  if (version === 0 && raw.balance !== undefined && raw.offerings === undefined)
    return { ...raw, offerings: raw.balance, version: 1 };
  return raw;
}

/** Validate and normalise an untrusted save. Throws on unusable data. */
export function deserialize(input: unknown, now = Date.now()): ClickerState {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new Error("Save data is not an object.");
  const raw = migrate(input as Record<string, unknown>);
  const base = newState(now);
  const s: ClickerState = { ...base };
  for (const key of DECIMALS) s[key] = deser(raw[key]);
  if (raw.lifetime === undefined || raw.offerings === undefined)
    throw new Error("Save data is missing offering totals.");
  const generators = emptyGenerators();
  const rawGens = (raw.generators || {}) as Record<string, unknown>;
  for (const id of GENERATOR_IDS)
    generators[id as GeneratorId] = Math.floor(num(rawGens[id], 0));
  s.generators = generators;
  s.upgrades = strings(raw.upgrades, UPGRADE);
  s.achievements = strings(raw.achievements, ACHIEVEMENT);
  s.collectibles = strings(raw.collectibles, COLLECTIBLE);
  s.eventTypes = strings(raw.eventTypes, EVENT);
  for (const key of [
    "createdAt",
    "generatorsBought",
    "upgradesBought",
    "clicks",
    "runClicks",
    "playTime",
    "graduations",
    "alumniPoints",
    "alumniEarned",
    "goldenClicked",
    "goldenMissed",
    "eventsSeen",
    "nextGoldenAt",
    "nextEventAt",
  ] as const)
    s[key] = Math.floor(num(raw[key], base[key]));
  // Never trust a future timestamp: it would freeze production or pay twice.
  s.lastTick = Math.min(num(raw.lastTick, now), now);
  const prestige = (raw.prestige || {}) as Record<string, unknown>;
  s.prestige = {};
  for (const [id, level] of Object.entries(prestige))
    if (PRESTIGE_BY_ID[id])
      s.prestige[id] = Math.min(
        PRESTIGE_BY_ID[id].costs.length,
        Math.floor(num(level, 0)),
      );
  s.buffs = Array.isArray(raw.buffs)
    ? (raw.buffs as Buff[]).filter(
        (b) =>
          b &&
          typeof b.id === "string" &&
          typeof b.label === "string" &&
          num(b.endsAt) > now &&
          num(b.duration) > 0 &&
          // Buffs can only be a few minutes long; reject edited ones.
          b.endsAt - now <= 10 * 60_000,
      )
    : [];
  s.golden = null;
  const flags = (raw.flags || {}) as Record<string, unknown>;
  s.flags = Object.fromEntries(
    Object.entries(flags).filter(([, v]) => v === true),
  ) as Record<string, boolean>;
  const settings = (raw.settings || {}) as Partial<ClickerState["settings"]>;
  s.settings = {
    sound: settings.sound !== false,
    particles: settings.particles !== false,
    buy: ([1, 10, 100, "max"] as const).includes(settings.buy as 1)
      ? (settings.buy as ClickerState["settings"]["buy"])
      : 1,
    background:
      typeof settings.background === "string" ? settings.background : null,
  };
  if (s.runEarned.gt(s.lifetime)) s.lifetime = s.runEarned;
  return s;
}

export function loadClicker(now = Date.now()): {
  state: ClickerState | null;
  error?: string;
} {
  let text: string | null = null;
  try {
    text = localStorage.getItem(CLICKER_KEYS.save);
  } catch {
    return {
      state: null,
      error: "Browser storage is unavailable. Progress won't be saved.",
    };
  }
  if (!text) return { state: null };
  try {
    return { state: deserialize(JSON.parse(text), now) };
  } catch {
    try {
      localStorage.setItem(CLICKER_KEYS.backup, text);
    } catch {
      /* storage full: keep going with a fresh save */
    }
    return {
      state: null,
      error:
        "Your Testudo Clicker save couldn't be read, so a new game started. The damaged save was kept as a backup.",
    };
  }
}

export function saveClicker(s: ClickerState) {
  try {
    localStorage.setItem(CLICKER_KEYS.save, JSON.stringify(serialize(s)));
    return true;
  } catch {
    return false;
  }
}

export function resetClicker() {
  try {
    localStorage.removeItem(CLICKER_KEYS.save);
    return true;
  } catch {
    return false;
  }
}

/** Export as a portable text code (base64 JSON), safe to paste anywhere. */
export function exportSave(s: ClickerState) {
  const json = JSON.stringify({ game: "testudo-clicker", ...serialize(s) });
  return btoa(unescape(encodeURIComponent(json)));
}

export function importSave(code: string, now = Date.now()) {
  const text = code.trim();
  if (!text) throw new Error("Paste a save code or choose a save file.");
  let parsed: unknown;
  try {
    parsed = JSON.parse(
      text.startsWith("{") ? text : decodeURIComponent(escape(atob(text))),
    );
  } catch {
    throw new Error("That doesn't look like a Testudo Clicker save.");
  }
  if ((parsed as { game?: string })?.game !== "testudo-clicker")
    throw new Error("That save belongs to a different game.");
  return deserialize(parsed, now);
}

/**
 * A light single-tab guard. Two tabs saving the same game would overwrite each
 * other and could pay offline time twice.
 */
export function readTabLock(): { id: string; at: number } | null {
  try {
    const raw = JSON.parse(localStorage.getItem(CLICKER_KEYS.lock) || "null");
    return raw && typeof raw.id === "string" && Number.isFinite(raw.at)
      ? raw
      : null;
  } catch {
    return null;
  }
}
export function writeTabLock(id: string) {
  try {
    localStorage.setItem(
      CLICKER_KEYS.lock,
      JSON.stringify({ id, at: Date.now() }),
    );
  } catch {
    /* ignore */
  }
}
export function releaseTabLock(id: string) {
  try {
    if (readTabLock()?.id === id) localStorage.removeItem(CLICKER_KEYS.lock);
  } catch {
    /* ignore */
  }
}

/** Compact summary for the hub card and leaderboards. */
export function clickerSummary(s: ClickerState) {
  return {
    lifetime: s.lifetime,
    offerings: s.offerings,
    graduations: s.graduations,
    achievements: s.achievements.length,
    collectibles: s.collectibles.length,
  };
}
