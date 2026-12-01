import type { CampusLocation, Mode, Point, RoundResult } from "./types";
export const CAMPUS_CENTER: [number, number] = [38.987, -76.943];
export const BOUNDS: [[number, number], [number, number]] = [
  [38.969, -76.966],
  [39.012, -76.919],
];
export const inBounds = ({ lat, lng }: Point) =>
  lat >= BOUNDS[0][0] &&
  lat <= BOUNDS[1][0] &&
  lng >= BOUNDS[0][1] &&
  lng <= BOUNDS[1][1];
export const hasCameraPosition = (location: CampusLocation) =>
  location.cameraStatus === "camera-gps" ||
  location.cameraStatus === "source-viewpoint" ||
  location.cameraStatus === "owner-confirmed";
export function distanceFeet(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const x =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return (
    6371008.8 *
    2 *
    Math.atan2(Math.sqrt(x), Math.sqrt(1 - Math.min(1, x))) *
    3.280839895
  );
}
export const SCORE_ANCHORS = [
  [0, 5000],
  [25, 5000],
  [100, 4500],
  [250, 3500],
  [500, 2500],
  [1000, 1000],
  [2500, 0],
] as const;
export function scoreDistance(feet: number) {
  if (!Number.isFinite(feet) || feet < 0) return 0;
  for (let i = 1; i < SCORE_ANCHORS.length; i++) {
    const [x, y] = SCORE_ANCHORS[i];
    const [px, py] = SCORE_ANCHORS[i - 1];
    if (feet <= x) return Math.round(py + ((y - py) * (feet - px)) / (x - px));
  }
  return 0;
}
export function formatDistance(feet: number | null) {
  return feet === null
    ? "No guess"
    : feet >= 5280
      ? `${(feet / 5280).toFixed(2)} mi`
      : `${Math.round(feet).toLocaleString()} ft`;
}
export function easternDay(date = new Date()) {
  const p = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const v = (key: string) => p.find((a) => a.type === key)!.value;
  return `${v("year")}-${v("month")}-${v("day")}`;
}
export function nextEasternMidnight(now = new Date()) {
  const today = easternDay(now);
  let low = now.getTime(),
    high = low + 27 * 3600000;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (easternDay(new Date(mid)) === today) low = mid;
    else high = mid;
  }
  return high;
}
export function countdown(now = new Date()) {
  const seconds = Math.max(
    0,
    Math.floor((nextEasternMidnight(now) - now.getTime()) / 1000),
  );
  return [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
export function dailyNumber(day: string) {
  return (
    Math.floor(
      (Date.parse(day + "T12:00:00Z") - Date.parse("2026-01-01T12:00:00Z")) /
        86400000,
    ) + 1
  );
}
export function seededRandom(seed: string) {
  let a = 2166136261;
  for (const c of seed) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle<T>(items: T[], random = Math.random) {
  const r = [...items];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}
export function selectLocations(
  locations: CampusLocation[],
  mode: Mode,
  day = easternDay(),
  randomSource?: () => number,
) {
  const pool = locations.filter(
    (l) =>
      l.enabled &&
      hasCameraPosition(l) &&
      (mode !== "hard" || l.difficulty === "hard"),
  );
  const random =
    mode === "daily"
      ? seededRandom("terpguessr-v1-" + day)
      : randomSource || Math.random;
  const sites = new Map<string, CampusLocation[]>();
  for (const photo of pool) {
    const key = photo.siteId || photo.id;
    sites.set(key, [...(sites.get(key) || []), photo]);
  }
  const uniqueSites = [...sites.values()].map(
    (photos) => photos[Math.floor(random() * photos.length)],
  );
  return shuffle(uniqueSites, random).slice(
    0,
    mode === "unlimited" ? uniqueSites.length : 5,
  );
}
export function makeResult(
  location: CampusLocation,
  guess: Point | null,
): RoundResult {
  const distance = guess ? distanceFeet(guess, location) : null;
  return {
    location,
    guess,
    distance,
    score: distance === null ? 0 : scoreDistance(distance),
  };
}
export function feedback(score: number) {
  return score === 5000
    ? "Certified Terp."
    : score >= 4500
      ? "You definitely go here."
      : score >= 3500
        ? "Not bad for a freshman."
        : score >= 2000
          ? "Orientation paid off."
          : score >= 1000
            ? "Did you even attend orientation?"
            : "Are you sure you go to Maryland?";
}
export function rank(score: number) {
  return score >= 24500
    ? "Testudo Himself"
    : score >= 23000
      ? "Certified Terp"
      : score >= 20000
        ? "Campus Expert"
        : score >= 15000
          ? "Upperclassman"
          : score >= 10000
            ? "Sophomore"
            : score >= 5000
              ? "Freshman"
              : "Visiting Parent";
}
export const modeInfo: Record<
  Mode,
  { label: string; short: string; title: string; description: string }
> = {
  classic: {
    label: "Classic",
    short: "THE ORIGINAL",
    title: "The classic campus challenge.",
    description: "Five iconic spots. Take your time, trust your instincts.",
  },
  daily: {
    label: "Daily challenge",
    short: "A NEW ONE EVERY DAY",
    title: "One day. One campus challenge.",
    description: "The same five photos for everyone. Resets at midnight ET.",
  },
  speed: {
    label: "Speed run",
    short: "BEAT THE CLOCK",
    title: "Think fast. Pin faster.",
    description: "Five photos. Just 15 seconds each. Every second counts.",
  },
  hard: {
    label: "Hard mode",
    short: "THE ROAD LESS TAKEN",
    title: "Beyond the postcard views.",
    description: "Five trickier corners of campus. For the observant Terp.",
  },
  unlimited: {
    label: "Unlimited",
    short: "KEEP EXPLORING",
    title: "One more round? Always.",
    description: "Explore the whole photo collection. Stop whenever you like.",
  },
};
