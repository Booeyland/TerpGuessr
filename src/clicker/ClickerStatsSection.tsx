import { Award, Turtle } from "lucide-react";
import { ACHIEVEMENTS } from "./data/achievements";
import { readClickerSnapshot, CLICKER_SAVE_KEY } from "./summary";

/** Testudo Clicker's entry on the shared My stats page. */
export default function ClickerStatsSection({
  onPlay,
}: {
  onPlay: () => void;
}) {
  const snap = readClickerSnapshot();
  let unlocked: string[] = [];
  try {
    const raw = JSON.parse(localStorage.getItem(CLICKER_SAVE_KEY) || "null");
    if (Array.isArray(raw?.achievements)) unlocked = raw.achievements;
  } catch {
    /* unreadable save: show defaults */
  }
  const shown = ACHIEVEMENTS.filter((a) => unlocked.includes(a.id))
    .slice(-8)
    .reverse();
  return (
    <section className="clicker-stats-section">
      <div className="section-topline">
        <h2>
          <Turtle size={23} />
          Testudo Clicker
        </h2>
        <span>SAVED ON THIS DEVICE</span>
      </div>
      <div className="stat-grid">
        <div>
          <small>Rank</small>
          <strong>{snap?.rank || "Prospective Student"}</strong>
        </div>
        <div>
          <small>All-time offerings</small>
          <strong>{snap?.lifetime || "0"}</strong>
        </div>
        <div>
          <small>Graduations</small>
          <strong>{snap?.graduations || 0}</strong>
        </div>
        <div>
          <small>Achievements</small>
          <strong>
            {unlocked.length}/{ACHIEVEMENTS.length}
          </strong>
        </div>
      </div>
      {shown.length > 0 ? (
        <div className="achievement-grid">
          {shown.map((a) => (
            <div key={a.id} className="unlocked">
              <Award size={23} />
              <strong>{a.name}</strong>
              <p>{a.description}</p>
              <small>UNLOCKED</small>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted">No offerings yet. Testudo is waiting.</p>
      )}
      <button className="text-button" onClick={onPlay}>
        {snap ? "Continue Testudo Clicker" : "Start Testudo Clicker"}
      </button>
    </section>
  );
}
