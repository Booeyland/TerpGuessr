export const categories = [
  "Academic buildings",
  "Dormitories",
  "Dining halls",
  "Athletics facilities",
  "Libraries",
  "Campus landmarks",
  "Route 1",
  "Downtown College Park",
  "Greek Row",
  "Hidden campus locations",
] as const;
export type Category = (typeof categories)[number];
export type Mode = "classic" | "daily" | "speed" | "hard" | "unlimited";
export type Point = { lat: number; lng: number };
export interface CampusLocation extends Point {
  id: string;
  name: string;
  image: string;
  difficulty: "easy" | "medium" | "hard";
  category: Category;
  description: string;
  photographer: string;
  license: string;
  licenseUrl?: string;
  sourceUrl?: string;
  coordinateSource: string;
  cameraStatus?:
    "camera-gps" | "source-viewpoint" | "owner-confirmed" | "needs-review";
  siteId?: string;
  cameraDescription?: string;
  cameraReviewNote?: string;
  enabled: boolean;
}
export interface RoundResult {
  location: CampusLocation;
  guess: Point | null;
  distance: number | null;
  score: number;
}
export interface GameRecord {
  id: string;
  mode: Mode;
  date: string;
  day: string;
  score: number;
  rounds: RoundResult[];
}
export interface PlayerStats {
  version: 1;
  games: GameRecord[];
  best: number;
  streak: number;
  lastDaily: string | null;
  achievements: string[];
  dailyDays?: string[];
}
export interface DailySnapshot {
  version: 1;
  day: string;
  locations: CampusLocation[];
}
