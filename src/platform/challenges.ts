import { trackChallenge } from "./analytics";
import { seededRandom } from "../logic";
import { PLATFORM, type GameId } from "./config";
import { readJSON, writeJSON } from "../storage";
export interface FriendChallenge {
  version: 1;
  game: GameId;
  mode: "classic" | "hard" | "speed";
  seed: string;
  hostScores: number[];
  createdAt: string;
  rulesVersion: 1;
}
export const challengeRandom = (seed: string) =>
  seededRandom("terp-arcade-friend-v1-" + seed);
export function validateChallenge(value: unknown): FriendChallenge {
  const c = value as FriendChallenge;
  if (
    !c ||
    c.version !== 1 ||
    !["terpguessr", "detective", "clicker"].includes(c.game) ||
    !["classic", "hard", "speed"].includes(c.mode) ||
    !/^[a-zA-Z0-9-]{8,80}$/.test(c.seed) ||
    c.rulesVersion !== 1 ||
    !Array.isArray(c.hostScores) ||
    c.hostScores.length !== (c.game === "clicker" ? 1 : 5) ||
    c.hostScores.some(
      (s) =>
        !Number.isInteger(s) ||
        s < 0 ||
        s > (c.game === "clicker" ? 1000 : 5000),
    ) ||
    !Number.isFinite(Date.parse(c.createdAt))
  )
    throw Error(
      "This challenge link is invalid or uses an unsupported rules version.",
    );
  return c;
}
export function encodeChallenge(c: FriendChallenge) {
  validateChallenge(c);
  return btoa(JSON.stringify(c))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}
export function decodeChallenge(value: string) {
  if (value.length > 2200) throw Error("This challenge link is too long.");
  try {
    return validateChallenge(
      JSON.parse(atob(value.replaceAll("-", "+").replaceAll("_", "/"))),
    );
  } catch {
    throw Error(
      "This challenge link is invalid or uses an unsupported rules version.",
    );
  }
}
export function friendUrl(c: FriendChallenge) {
  return `${typeof location === "undefined" ? PLATFORM.url : location.origin}/#challenge=${encodeChallenge(c)}`;
}
export function friendFromLocation() {
  const token = location.hash.match(/^#challenge=([A-Za-z0-9_-]+)$/)?.[1];
  return token ? decodeChallenge(token) : null;
}
export interface FriendResult {
  challenge: FriendChallenge;
  scores: number[];
  date: string;
}
export function saveFriendResult(result: FriendResult) {
  trackChallenge("friend_challenge_completed", result.challenge, {
    score: result.scores.reduce((a, b) => a + b, 0),
  });
  const old = readJSON<FriendResult[]>("terp-arcade:friends:v1", []);
  return writeJSON("terp-arcade:friends:v1", [result, ...old].slice(0, 50));
}
