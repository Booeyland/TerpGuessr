export const PLATFORM = {
  name: "Terp Arcade",
  wordmark: "terp arcade",
  url: "https://terpguessr.vercel.app",
  description: "Three games. One daily challenge. All Terp.",
  independence: "Student-made. Not affiliated with the University of Maryland.",
  timezone: "America/New_York",
  rulesVersion: 1,
} as const;
export const GAMES = [
  {
    id: "terpguessr",
    name: "TerpGuessr",
    route: "terpguessr",
    description: "Guess the UMD location from a view on campus.",
    dailyDescription: "Five photos · 25,000 points",
    action: "Play TerpGuessr",
    maxScore: 25000,
    art: 0,
  },
  {
    id: "detective",
    name: "Campus Detective",
    route: "detective",
    description: "Solve a campus mystery with five clues.",
    dailyDescription: "One mystery · 5 clues",
    action: "Open a case",
    maxScore: 5000,
    art: 1,
  },
  {
    id: "clicker",
    name: "Testudo Clicker",
    route: "clicker",
    description: "Click, build, and grow Testudo’s legacy.",
    dailyDescription: "60 seconds · Fresh start",
    action: "Start clicking",
    maxScore: 1000,
    art: 2,
  },
] as const;
export type GameId = (typeof GAMES)[number]["id"];
export const gameById = (id: GameId) => GAMES.find((g) => g.id === id)!;
