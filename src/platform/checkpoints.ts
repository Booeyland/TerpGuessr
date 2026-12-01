import { readJSON, writeJSON } from "../storage";
import type { GameId } from "./config";
export const checkpointKey = (game: GameId) => `terp-arcade:session:${game}:v1`;
export interface Checkpoint<T> {
  version: 1;
  at: number;
  state: T;
}
export function readCheckpoint<T>(game: GameId): T | null {
  const p = readJSON<Checkpoint<T> | null>(checkpointKey(game), null);
  return p?.version === 1 &&
    Number.isFinite(p.at) &&
    Date.now() - p.at < 7 * 86400000
    ? p.state
    : null;
}
export function saveCheckpoint(game: GameId, state: unknown) {
  return writeJSON(checkpointKey(game), { version: 1, at: Date.now(), state });
}
export function clearCheckpoint(game: GameId) {
  try {
    localStorage.removeItem(checkpointKey(game));
  } catch {
    /* saved scores remain independent */
  }
}
export function hasCheckpoint(game: GameId) {
  return readCheckpoint(game) !== null;
}
