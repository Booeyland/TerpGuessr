import type { GameRecord } from "../types";
import type { Investigation } from "../detective/types";
import type { ClickerState } from "../clicker/types";
import { loadProfile, saveProfile, type Profile } from "./profile";
import { rememberPlacement } from "./share";

/**
 * Client for the optional leaderboard API (Vercel Functions + Upstash Redis).
 * Every call fails softly: the games keep working offline and on hosts without
 * the API, and local stats remain the player's own record.
 */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const BACKUP_KEYS = [
  "terpguessr:stats:v1",
  "campus-detective:stats:v1",
  "testudo-clicker:save:v1",
  "campus-games:reduced-motion",
  "terp-arcade:daily:v1",
  "terp-arcade:friends:v1",
];

export async function request<T>(
  path: string,
  {
    method = "GET",
    body,
    auth = false,
  }: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (auth) {
    const p = loadProfile();
    if (!p?.playerId || !p.token)
      throw new ApiError(401, "Not registered yet.");
    headers.authorization = `Bearer ${p.playerId}.${p.token}`;
  }
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new ApiError(0, "You appear to be offline.");
  }
  const type = response.headers.get("content-type") || "";
  if (!type.includes("application/json"))
    throw new ApiError(
      503,
      "The leaderboard service isn't available on this host.",
    );
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok)
    throw new ApiError(response.status, data.error || "Request failed.");
  return data;
}

export async function registerPlayer(name: string) {
  const data = await request<{ playerId: string; token: string; name: string }>(
    "players",
    { method: "POST", body: { action: "register", name } },
  );
  const current = loadProfile();
  const profile: Profile = {
    version: 1,
    name: data.name,
    createdAt: current?.createdAt || new Date().toISOString(),
    playerId: data.playerId,
    token: data.token,
  };
  saveProfile(profile);
  return profile;
}

/** Register a local-only profile with the service when it becomes reachable. */
let ensuring: Promise<Profile | null> | null = null;
export function ensureRegistered(): Promise<Profile | null> {
  const p = loadProfile();
  if (!p) return Promise.resolve(null);
  if (p.playerId && p.token) return Promise.resolve(p);
  ensuring ||= registerPlayer(p.name)
    .catch(() => null)
    .finally(() => {
      ensuring = null;
    });
  return ensuring;
}

export async function renamePlayer(name: string) {
  const data = await request<{ name: string }>("players", {
    method: "POST",
    auth: true,
    body: { action: "rename", name },
  });
  const p = loadProfile();
  if (p) saveProfile({ ...p, name: data.name });
  return data.name;
}

export async function restorePlayer(code: string) {
  const data = await request<{
    playerId: string;
    token: string;
    name: string;
    save: Record<string, string> | null;
  }>("players", {
    method: "POST",
    body: { action: "restore", code: code.trim() },
  });
  return data;
}

export function applyBackup(save: Record<string, string> | null) {
  if (!save) return 0;
  let restored = 0;
  for (const key of BACKUP_KEYS)
    if (typeof save[key] === "string") {
      try {
        localStorage.setItem(key, save[key]);
        restored++;
      } catch {
        /* storage full */
      }
    }
  return restored;
}

export async function pushBackup() {
  const p = await ensureRegistered();
  if (!p) return false;
  const save: Record<string, string> = {};
  for (const key of BACKUP_KEYS) {
    const value = localStorage.getItem(key);
    if (value) save[key] = value;
  }
  await request("save", { method: "PUT", auth: true, body: { save } });
  return true;
}

let backupTimer: ReturnType<typeof setTimeout> | undefined;
/** Debounced cloud backup of local stats and saves. */
export function scheduleBackup(delay = 4000) {
  clearTimeout(backupTimer);
  backupTimer = setTimeout(() => void pushBackup().catch(() => {}), delay);
}

export interface SubmitResult {
  accepted: boolean;
  score?: number;
  reason?: string;
  rank?: number | null;
  /** How many players are on that board. */
  players?: number | null;
}

export async function submitTerpGuessr(
  game: GameRecord,
): Promise<SubmitResult | null> {
  if (game.mode === "unlimited" || game.rounds.length !== 5) return null;
  if (!(await ensureRegistered())) return null;
  const result = await request<SubmitResult>("scores", {
    method: "POST",
    auth: true,
    body: {
      game: "terpguessr",
      id: game.id,
      mode: game.mode,
      day: game.day,
      rounds: game.rounds.map((r) => ({ id: r.location.id, guess: r.guess })),
    },
  });
  if (result.accepted)
    rememberPlacement(
      "terpguessr",
      game.mode,
      game.day,
      result.rank,
      result.players,
    );
  scheduleBackup();
  return result;
}

export async function submitDetective(
  game: Investigation,
): Promise<SubmitResult | null> {
  if (game.mode === "unlimited") return null;
  if (!(await ensureRegistered())) return null;
  const result = await request<SubmitResult>("scores", {
    method: "POST",
    auth: true,
    body: {
      game: "detective",
      id: game.id,
      mode: game.mode,
      day: game.day,
      rounds: game.rounds.map((r) => ({
        id: r.mysteryId,
        cluesUsed: r.cluesUsed,
        solved: r.solved,
      })),
    },
  });
  if (result.accepted)
    rememberPlacement(
      "detective",
      game.mode,
      game.day,
      result.rank,
      result.players,
    );
  scheduleBackup();
  return result;
}

/** `cps` is the unboosted production rate, computed by the caller. */
export async function reportClicker(s: ClickerState, cps: string) {
  if (!(await ensureRegistered())) return null;
  const result = await request<SubmitResult>("scores", {
    method: "POST",
    auth: true,
    body: {
      game: "clicker",
      lifetime: s.lifetime.toString(),
      cps,
      graduations: s.graduations,
      achievements: s.achievements.length,
      collectibles: s.collectibles.length,
      playTime: s.playTime,
    },
  });
  scheduleBackup(0);
  return result;
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  score: number;
  display: string;
  you?: boolean;
}
export interface Leaderboard {
  board: string;
  title: string;
  period?: string;
  verified: boolean;
  entries: LeaderboardEntry[];
  you: LeaderboardEntry | null;
  total: number;
}

export function fetchLeaderboard(board: string) {
  const p = loadProfile();
  return request<Leaderboard>(
    `leaderboard?board=${encodeURIComponent(board)}`,
    { auth: !!(p?.playerId && p.token) },
  );
}
