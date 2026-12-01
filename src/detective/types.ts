import type { Point } from "../types";
export type DetectiveMode =
  "daily" | "classic" | "hard" | "speed" | "unlimited";
export interface Clue {
  text: string;
  sourceUrl: string;
}
export interface Mystery {
  id: string;
  locationId?: string;
  answer: string;
  aliases: string[];
  category: string;
  difficulty: "easy" | "medium" | "hard";
  historyRelated: boolean;
  clues: Clue[];
  fact: string;
  sources: string[];
  enabled: boolean;
  point?: Point;
  coordinateSource?: string;
}
export interface CaseState {
  revealed: number;
  guesses: string[];
  status: "open" | "solved" | "failed";
  score: number;
}
export interface CaseResult {
  mysteryId: string;
  answer: string;
  cluesUsed: number;
  solved: boolean;
  score: number;
  historyRelated: boolean;
  hard: boolean;
}
export interface Investigation {
  id: string;
  mode: DetectiveMode;
  day: string;
  date: string;
  rounds: CaseResult[];
  score: number;
}
export interface DetectiveStats {
  version: 1;
  games: Investigation[];
  best: number;
  solved: number;
  historySolved: number;
  hardSolved: number;
  uniqueSolved: string[];
  dailyDays: string[];
  achievements: string[];
}
