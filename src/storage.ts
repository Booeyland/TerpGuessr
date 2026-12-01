import type {
  CampusLocation,
  DailySnapshot,
  GameRecord,
  PlayerStats,
} from "./types";
import { categories } from "./types";
import { hasCameraPosition, inBounds } from "./logic";
import { DATASET_REVISION, LEGACY_BUNDLED_POINTS } from "./locationRevision";
export const KEYS = {
  stats: "terpguessr:stats:v1",
  locations: "terpguessr:locations:v1",
  collectionRevision: "terpguessr:locations:revision",
  daily: `terpguessr:daily:${DATASET_REVISION}`,
};
export function readJSON<T>(key: string, fallback: T): T {
  try {
    const s = localStorage.getItem(key);
    return s ? JSON.parse(s) : fallback;
  } catch {
    return fallback;
  }
}
export function writeJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
export const emptyStats = (): PlayerStats => ({
  version: 1,
  games: [],
  best: 0,
  streak: 0,
  lastDaily: null,
  achievements: [],
});
export function loadStats() {
  const s = readJSON<PlayerStats>(KEYS.stats, emptyStats());
  return s?.version === 1 &&
    Array.isArray(s.games) &&
    Array.isArray(s.achievements) &&
    Number.isFinite(s.best) &&
    Number.isFinite(s.streak)
    ? s
    : emptyStats();
}
const dayBefore = (day: string) =>
  new Date(Date.parse(day + "T12:00:00Z") - 86400000)
    .toISOString()
    .slice(0, 10);
export function activeStreak(s: PlayerStats, day: string) {
  return s.lastDaily === day || s.lastDaily === dayBefore(day) ? s.streak : 0;
}
export function dailyHistory(stats: PlayerStats) {
  const days = new Set([
    ...(stats.dailyDays || []),
    ...stats.games.filter((g) => g.mode === "daily").map((g) => g.day),
  ]);
  // Preserve the consecutive days represented by older v1 saves, even when
  // their individual games have aged out of the 100-game history.
  let day = stats.lastDaily;
  for (let i = 0; day && i < stats.streak; i++) {
    days.add(day);
    day = dayBefore(day);
  }
  return [...days];
}
export const achievements = [
  { id: "first", name: "First Game", description: "Finish your first game." },
  {
    id: "perfect-guess",
    name: "Perfect Guess",
    description: "Earn 5,000 points on one photo.",
  },
  {
    id: "perfect-game",
    name: "Perfect Game",
    description: "Score 25,000 in five rounds.",
  },
  {
    id: "streak",
    name: "Seven-Day Streak",
    description: "Complete seven consecutive daily challenges.",
  },
  {
    id: "route1",
    name: "Route 1 Resident",
    description: "Score 4,500+ on a Route 1 location.",
  },
  {
    id: "mckeldin",
    name: "McKeldin Regular",
    description: "Score 4,500+ at McKeldin.",
  },
  {
    id: "legend",
    name: "Campus Legend",
    description: "Finish ten five-round games.",
  },
];
export function recordGame(stats: PlayerStats, game: GameRecord) {
  if (stats.games.some((g) => g.id === game.id)) return stats;
  const dailyFirst = game.mode === "daily" && stats.lastDaily !== game.day;
  const streak = dailyFirst
    ? stats.lastDaily === dayBefore(game.day)
      ? stats.streak + 1
      : 1
    : stats.streak;
  // History never renders photos. Keep uploaded image payloads in the collection,
  // rather than copying large data URLs into every saved result.
  const compactGame = {
    ...game,
    rounds: game.rounds.map((round) => ({
      ...round,
      location: {
        ...round.location,
        image: round.location.image.startsWith("data:")
          ? ""
          : round.location.image,
      },
    })),
  };
  const games = [compactGame, ...stats.games].slice(0, 100);
  const unlocked = new Set(stats.achievements);
  unlocked.add("first");
  if (game.rounds.some((r) => r.score === 5000)) unlocked.add("perfect-guess");
  if (game.rounds.length === 5 && game.score === 25000)
    unlocked.add("perfect-game");
  if (streak >= 7) unlocked.add("streak");
  if (
    game.rounds.some(
      (r) => r.location.category === "Route 1" && r.score >= 4500,
    )
  )
    unlocked.add("route1");
  if (
    game.rounds.some((r) => /McKeldin/.test(r.location.name) && r.score >= 4500)
  )
    unlocked.add("mckeldin");
  if (
    games.filter((g) => g.rounds.length === 5 && g.mode !== "unlimited")
      .length >= 10
  )
    unlocked.add("legend");
  return {
    ...stats,
    games,
    best:
      game.rounds.length === 5 && game.mode !== "unlimited"
        ? Math.max(stats.best, game.score)
        : stats.best,
    streak,
    lastDaily: dailyFirst ? game.day : stats.lastDaily,
    dailyDays: [
      ...new Set([...dailyHistory(stats), ...(dailyFirst ? [game.day] : [])]),
    ],
    achievements: [...unlocked],
  };
}
export function validateLocations(input: unknown): CampusLocation[] {
  const raw = Array.isArray(input)
    ? input
    : (input as { locations?: unknown })?.locations;
  if (!Array.isArray(raw) || raw.length > 250 || !raw.length)
    throw new Error(
      "Import 1–250 locations in a JSON array or exported database.",
    );
  const ids = new Set<string>();
  return raw.map((x: unknown, i) => {
    const l = x as CampusLocation;
    if (!l || typeof l.id !== "string" || !l.id.trim() || ids.has(l.id))
      throw new Error(`Location ${i + 1}: unique ID required.`);
    ids.add(l.id);
    if (!inBounds(l) || !Number.isFinite(l.lat) || !Number.isFinite(l.lng))
      throw new Error(`Location ${i + 1}: pin must be within College Park.`);
    for (const key of [
      "name",
      "description",
      "photographer",
      "license",
      "coordinateSource",
    ] as const)
      if (typeof l[key] !== "string" || !l[key].trim())
        throw new Error(`Location ${i + 1}: ${key} is required.`);
    if (
      !["easy", "medium", "hard"].includes(l.difficulty) ||
      !categories.includes(l.category) ||
      typeof l.enabled !== "boolean"
    )
      throw new Error(
        `Location ${i + 1}: invalid difficulty, category, or enabled field.`,
      );
    if (
      typeof l.image !== "string" ||
      !(
        /^\/photos\/[a-zA-Z0-9_-]+\.webp$/.test(l.image) ||
        /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(l.image)
      )
    )
      throw new Error(
        `Location ${i + 1}: use a bundled /photos/*.webp image or an uploaded photo.`,
      );
    for (const key of ["sourceUrl", "licenseUrl"] as const)
      if (l[key] && !/^https?:\/\//.test(l[key]!))
        throw new Error(`Location ${i + 1}: ${key} must be an HTTP link.`);
    if (
      l.cameraStatus &&
      ![
        "camera-gps",
        "source-viewpoint",
        "owner-confirmed",
        "needs-review",
      ].includes(l.cameraStatus)
    )
      throw new Error(`Location ${i + 1}: invalid camera position status.`);
    if (
      l.siteId !== undefined &&
      (typeof l.siteId !== "string" || !l.siteId.trim())
    )
      throw new Error(`Location ${i + 1}: siteId must be a nonempty string.`);
    for (const key of ["cameraDescription", "cameraReviewNote"] as const)
      if (l[key] !== undefined && typeof l[key] !== "string")
        throw new Error(`Location ${i + 1}: ${key} must be text.`);
    // Old imports can still be opened and edited, but don't trust a landmark pin.
    return l.cameraStatus
      ? l
      : { ...l, cameraStatus: "needs-review", enabled: false };
  });
}
export function reconcileStarterLocations(
  saved: CampusLocation[],
  bundled: CampusLocation[],
) {
  let migrated = false;
  const collection = saved.map((location) => {
    const original = LEGACY_BUNDLED_POINTS[location.id];
    const replacement = bundled.find((l) => l.id === location.id);
    // Match the original point, photo, and provenance. Never overwrite an owner's
    // adjusted pin or uploaded replacement photograph just because an ID matches.
    if (
      original &&
      replacement &&
      !location.cameraStatus &&
      location.coordinateSource ===
        "Published Wikimedia Commons geotag; accuracy varies by contributor." &&
      location.lat === original.lat &&
      location.lng === original.lng &&
      location.image === replacement.image &&
      location.sourceUrl === replacement.sourceUrl
    ) {
      migrated = true;
      return {
        ...replacement,
        enabled: location.enabled && replacement.enabled,
      };
    }
    if (
      replacement &&
      !location.siteId &&
      location.image === replacement.image &&
      location.sourceUrl === replacement.sourceUrl
    )
      return { ...location, siteId: replacement.siteId };
    return location;
  });
  if (migrated)
    for (const location of bundled)
      if (!collection.some((l) => l.id === location.id))
        collection.push(location);
  return collection;
}
export function loadLocations(fallback: CampusLocation[]) {
  try {
    const s = readJSON<unknown>(KEYS.locations, null);
    if (!s) return fallback;
    const raw = Array.isArray(s) ? s : (s as { locations?: unknown }).locations;
    const reviewed = validateLocations(
      Array.isArray(raw) ? reconcileStarterLocations(raw, fallback) : s,
    );
    if (
      readJSON<string | null>(KEYS.collectionRevision, null) !==
        DATASET_REVISION &&
      reviewed.filter((l) =>
        fallback.some(
          (b) =>
            b.id === l.id && b.image === l.image && b.sourceUrl === l.sourceUrl,
        ),
      ).length >= 4
    ) {
      for (const location of fallback)
        if (
          Number(location.id.slice(1)) >= 20 &&
          !reviewed.some((l) => l.id === location.id)
        )
          reviewed.push(location);
      if (writeJSON(KEYS.locations, reviewed))
        writeJSON(KEYS.collectionRevision, DATASET_REVISION);
    }
    return reviewed;
  } catch {
    return fallback;
  }
}
export function loadDaily(day: string): DailySnapshot | null {
  const d = readJSON<DailySnapshot | null>(KEYS.daily, null);
  if (d?.version !== 1 || d.day !== day) return null;
  try {
    const l = validateLocations(d.locations);
    return l.length === 5 &&
      l.every((location) => location.enabled && hasCameraPosition(location)) &&
      new Set(l.map((location) => location.siteId || location.id)).size === 5
      ? { ...d, locations: l }
      : null;
  } catch {
    return null;
  }
}
export function exportDatabase(locations: CampusLocation[]) {
  return JSON.stringify(
    {
      version: 1,
      datasetRevision: DATASET_REVISION,
      exportedAt: new Date().toISOString(),
      locations,
    },
    null,
    2,
  );
}
export function downloadText(text: string, name: string) {
  const a = document.createElement("a");
  const u = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
export async function optimizePhoto(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error("Choose a JPEG, PNG, or WebP photograph.");
  if (file.size > 25 * 1024 * 1024)
    throw new Error("Choose a photo smaller than 25 MB.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/webp", 0.78);
}
