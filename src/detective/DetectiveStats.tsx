import { Award, Lock, Search } from "lucide-react";
import {
  dayStreak,
  detectiveAchievements,
  loadDetectiveStats,
} from "./storage";
import { MODES } from "./logic";
import type { PlayerStats } from "../types";
import { dailyHistory } from "../storage";
export default function DetectiveStats({
  day,
  terpStats,
}: {
  day: string;
  terpStats: PlayerStats;
}) {
  const stats = loadDetectiveStats();
  const combinedDays = [...stats.dailyDays, ...dailyHistory(terpStats)];
  return (
    <section className="detective-stats-section">
      <div className="section-topline">
        <h2>
          <Search size={23} />
          Campus Detective
        </h2>
        <span>LOCAL INVESTIGATIONS</span>
      </div>
      <div className="stat-grid">
        <div>
          <small>Five-case personal best</small>
          <strong>{stats.best.toLocaleString()}</strong>
        </div>
        <div>
          <small>Cases solved</small>
          <strong>{stats.solved}</strong>
        </div>
        <div>
          <small>Daily mystery streak</small>
          <strong>{dayStreak(stats.dailyDays, day)} days</strong>
        </div>
        <div>
          <small>Combined daily streak</small>
          <strong>{dayStreak(combinedDays, day)} days</strong>
        </div>
      </div>
      <div className="achievement-grid">
        {detectiveAchievements.map(([id, name, description]) => (
          <div
            key={id}
            className={stats.achievements.includes(id) ? "unlocked" : ""}
          >
            {stats.achievements.includes(id) ? (
              <Award size={23} />
            ) : (
              <Lock size={20} />
            )}
            <strong>{name}</strong>
            <p>{description}</p>
            <small>
              {stats.achievements.includes(id) ? "UNLOCKED" : "NOT YET"}
            </small>
          </div>
        ))}
      </div>
      {stats.games.length > 0 && (
        <div className="history-table">
          <table>
            <thead>
              <tr>
                <th>Played</th>
                <th>Investigation</th>
                <th>Score</th>
                <th>Cases solved</th>
              </tr>
            </thead>
            <tbody>
              {stats.games.map((g) => (
                <tr key={g.id}>
                  <td>{new Date(g.date).toLocaleDateString()}</td>
                  <td>{MODES[g.mode].label}</td>
                  <td>
                    {g.score.toLocaleString()} / {g.rounds.length * 5000}
                  </td>
                  <td>
                    {g.rounds.filter((r) => r.solved).length}/{g.rounds.length}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
