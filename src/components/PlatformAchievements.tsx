import { Award, Lock } from "lucide-react";
import { dailyBadges, loadDailyStore } from "../platform/daily";
import { useDaily } from "../platform/useDaily";
import { achievements, loadStats, readJSON } from "../storage";
import {
  detectiveAchievements,
  loadDetectiveStats,
} from "../detective/storage";
import { ACHIEVEMENTS } from "../clicker/data/achievements";
export default function PlatformAchievements() {
  const terp = loadStats(),
    detective = loadDetectiveStats();
  const clicker = readJSON<{ achievements?: string[] }>(
    "testudo-clicker:save:v1",
    {},
  );
  const groups = [
    {
      name: "TerpGuessr",
      rows: achievements.map((a) => ({
        ...a,
        unlocked: terp.achievements.includes(a.id),
      })),
    },
    {
      name: "Campus Detective",
      rows: detectiveAchievements.map(([id, name, description]) => ({
        id,
        name,
        description,
        unlocked: detective.achievements.includes(id),
      })),
    },
    {
      name: "Testudo Clicker",
      rows: ACHIEVEMENTS.map((a) => ({
        id: a.id,
        name:
          a.secret && !clicker?.achievements?.includes(a.id)
            ? "Secret milestone"
            : a.name,
        description:
          a.secret && !clicker?.achievements?.includes(a.id)
            ? "Keep exploring Testudo’s campus."
            : a.description,
        unlocked: clicker?.achievements?.includes(a.id) || false,
      })),
    },
  ];
  return (
    <main className="platform-page">
      <div className="platform-heading">
        <div>
          <h1>Your campus milestones.</h1>
          <p>Every game. Every little victory.</p>
        </div>
      </div>
      <DailyAchievements />
      {groups.map((g) => (
        <section className="daily-achievements" key={g.name}>
          <h2>{g.name}</h2>
          <div className="achievement-grid">
            {g.rows.map((a) => (
              <div className={a.unlocked ? "unlocked" : ""} key={a.id}>
                {a.unlocked ? <Award /> : <Lock />}
                <strong>{a.name}</strong>
                <p>{a.description}</p>
                <small>{a.unlocked ? "UNLOCKED" : "NOT YET"}</small>
              </div>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
export function DailyAchievements() {
  const { store } = useDaily();
  const badges = [
    ...dailyBadges.map(([id, name, n]) => ({
      id,
      name,
      description:
        n === 1
          ? "Complete all three daily games."
          : `Complete the daily trio ${n} days in a row.`,
    })),
    {
      id: "trio-perfect",
      name: "Perfect daily score",
      description: "Earn 3,000 points across the daily trio.",
    },
    {
      id: "verified-win",
      name: "First verified leaderboard win",
      description:
        "Requires an authoritative verified competition. Friendly reported standings do not unlock this.",
    },
  ];
  return (
    <section className="daily-achievements">
      <h2>Daily Terp milestones.</h2>
      <div className="achievement-grid">
        {badges.map((a) => (
          <div
            key={a.id}
            className={store.unlocked.includes(a.id) ? "unlocked" : ""}
          >
            {store.unlocked.includes(a.id) ? <Award /> : <Lock />}
            <strong>{a.name}</strong>
            <p>{a.description}</p>
            <small>
              {store.unlocked.includes(a.id) ? "UNLOCKED" : "NOT YET"}
            </small>
          </div>
        ))}
      </div>
    </section>
  );
}
export const unlockedDailyCount = () => loadDailyStore().unlocked.length;
