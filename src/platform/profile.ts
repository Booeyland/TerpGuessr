import { readJSON, writeJSON } from "../storage";
import { cleanName, nameError } from "./names";

/**
 * The player's identity on this device. `playerId` and `token` exist once the
 * name has been registered with the leaderboard service; until then the
 * profile still works offline.
 */
export interface Profile {
  version: 1;
  name: string;
  createdAt: string;
  playerId?: string;
  token?: string;
}

export const PROFILE_KEY = "campus-games:profile:v1";
export const PROFILE_EVENT = "campus-games:profile";

export function loadProfile(): Profile | null {
  const p = readJSON<Profile | null>(PROFILE_KEY, null);
  if (!p || p.version !== 1 || typeof p.name !== "string" || nameError(p.name))
    return null;
  return {
    version: 1,
    name: cleanName(p.name),
    createdAt:
      typeof p.createdAt === "string" ? p.createdAt : new Date().toISOString(),
    ...(typeof p.playerId === "string" && typeof p.token === "string"
      ? { playerId: p.playerId, token: p.token }
      : {}),
  };
}

export function saveProfile(profile: Profile) {
  const ok = writeJSON(PROFILE_KEY, profile);
  window.dispatchEvent(new CustomEvent(PROFILE_EVENT, { detail: profile }));
  return ok;
}

export function createProfile(name: string): Profile {
  return {
    version: 1,
    name: cleanName(name),
    createdAt: new Date().toISOString(),
  };
}

/** The code a player can paste on another device to restore this profile. */
export const playerCode = (p: Profile) =>
  p.playerId && p.token ? `${p.playerId}.${p.token}` : null;
