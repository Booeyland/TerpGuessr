import { Lock, Trophy, Flame, Target, Award } from "lucide-react";
import type { PlayerStats } from "../types";
import { modeInfo, rank } from "../logic";
import { achievements, activeStreak } from "../storage";
export default function Stats({
  stats,
  day,
}: {
  stats: PlayerStats;
  day: string;
}) {
  return (
    <main className="stats-page page-enter">
      <div className="page-heading">
        <p>YOUR OWN CAMPUS STORY</p>
        <h1>
          A little more Terp
          <br />
          with every round.
        </h1>
        <span>
          Personal stats, saved on this device and backed up to your player
          profile.
        </span>
      </div>
      <h2 className="stats-game-label">TerpGuessr</h2>
      <div className="stat-grid">
        {[
          [Trophy, "Personal best", stats.best.toLocaleString()],
          [Flame, "Daily streak", `${activeStreak(stats, day)} days`],
          [Target, "Games played", String(stats.games.length)],
          [Award, "Your rank", stats.best ? rank(stats.best) : "Unranked"],
        ].map(([Icon, label, value]) => {
          const I = Icon as typeof Trophy;
          return (
            <div key={String(label)}>
              <I size={23} />
              <small>{String(label)}</small>
              <strong>{String(value)}</strong>
            </div>
          );
        })}
      </div>
      <h2>The little victories.</h2>
      <div className="achievement-grid">
        {achievements.map((a) => {
          const unlocked = stats.achievements.includes(a.id);
          return (
            <div key={a.id} className={unlocked ? "unlocked" : ""}>
              {unlocked ? <Award size={25} /> : <Lock size={22} />}
              <strong>{a.name}</strong>
              <p>{a.description}</p>
              <small>{unlocked ? "UNLOCKED" : "NOT YET"}</small>
            </div>
          );
        })}
      </div>
      <section className="history">
        <div className="section-topline">
          <h2>Your leaderboard</h2>
          <span>LOCAL SCORES ONLY</span>
        </div>
        {stats.games.length ? (
          <div className="history-table">
            <table>
              <thead>
                <tr>
                  <th>Played</th>
                  <th>Mode</th>
                  <th>Score</th>
                  <th>Rounds</th>
                </tr>
              </thead>
              <tbody>
                {[...stats.games]
                  .sort((a, b) => b.score - a.score)
                  .map((g) => (
                    <tr key={g.id}>
                      <td>{new Date(g.date).toLocaleDateString()}</td>
                      <td>{modeInfo[g.mode].label}</td>
                      <td>
                        {g.score.toLocaleString()}
                        <span>
                          {" "}
                          / {(g.rounds.length * 5000).toLocaleString()}
                        </span>
                      </td>
                      <td>{g.rounds.length}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty-state">
            Your leaderboard starts with your first game.
          </p>
        )}
        <p className="muted">
          These are your scores on this device. Daily, weekly, and all-time
          rankings against other players are on the Leaderboard page.
        </p>
      </section>
    </main>
  );
}
