import { lazy, Suspense } from "react";
import {
  Award,
  CalendarDays,
  Gamepad2,
  MapPin,
  Search,
  Trophy,
  Turtle,
} from "lucide-react";
import type { PlayerStats } from "../types";
import type { Profile } from "../platform/profile";
import { GAMES, type GameId } from "../platform/config";
import { useDaily } from "../platform/useDaily";
import { dailyBadges, dailySummary } from "../platform/daily";
import { achievements } from "../storage";
import { detectiveAchievements } from "../detective/storage";
import { dailyNumber } from "../logic";
import { loadDetectiveStats } from "../detective/storage";
import { readClickerSnapshot } from "../clicker/summary";
import { hasCheckpoint } from "../platform/checkpoints";
import { track } from "../platform/analytics";
import { GameArtwork } from "./GameArtwork";
const HubBoard = lazy(() => import("./HubLeaderboard"));
export default function GamesHub({
  stats,
  onTerpGuessr,
  onDetective,
  onClicker,
  onLeaderboard,
  onDaily,
  onAchievements,
  onProfile,
}: {
  stats: PlayerStats;
  day: string;
  profile: Profile | null;
  onTerpGuessr: () => void;
  onDetective: () => void;
  onClicker: () => void;
  onLeaderboard: () => void;
  onDaily: () => void;
  onAchievements: () => void;
  onProfile: () => void;
}) {
  const { store, day, reset } = useDaily();
  const summary = dailySummary(store, day);
  const detective = loadDetectiveStats();
  const clicker = readClickerSnapshot();
  const actions: Record<GameId, () => void> = {
    terpguessr: onTerpGuessr,
    detective: onDetective,
    clicker: onClicker,
  };
  const recent = [
    ...store.unlocked
      .slice(-2)
      .map(
        (id) =>
          dailyBadges.find((a) => a[0] === id)?.[1] ||
          (id === "trio-perfect" ? "Perfect daily score" : id),
      ),
    ...stats.achievements
      .slice(-1)
      .map((id) => achievements.find((a) => a.id === id)?.name || id),
    ...detective.achievements
      .slice(-1)
      .map((id) => detectiveAchievements.find((a) => a[0] === id)?.[1] || id),
  ];
  return (
    <main className="arcade-hub platform-page page-enter">
      <div className="arcade-hero">
        <h1>
          Your campus<span>.</span> Your arcade<span>.</span>
        </h1>
        <p>Three games. One daily challenge. All Terp.</p>
      </div>
      <section className="daily-feature" aria-label="The Daily Terp Challenge">
        <div className="daily-feature-heading">
          <div>
            <h2>The Daily Terp Challenge</h2>
            <p>Three games. 3,000 points. One shot at today.</p>
          </div>
          <div>
            <span>
              #{dailyNumber(day)} · Resets in {reset} ET
            </span>
            <div>
              <strong>
                {summary.total.toLocaleString()} <small>/ 3,000</small>
              </strong>
              <button className="primary" onClick={onDaily}>
                {summary.completed
                  ? "Continue challenge"
                  : "Start daily challenge"}
              </button>
            </div>
          </div>
        </div>
        <div className="daily-feature-games">
          {GAMES.map((g, i) => {
            const Icon = [MapPin, Search, Turtle][i];
            return (
              <button key={g.id} onClick={onDaily}>
                <Icon className="game-symbol" />
                <span>
                  <b>{g.name}</b>
                  <small>
                    {summary.entry.games[g.id]
                      ? "Completed today"
                      : "Not played"}
                  </small>
                </span>
                <strong>
                  {summary.entry.games[g.id]?.score.toLocaleString() || 0} /
                  1,000
                </strong>
              </button>
            );
          })}
        </div>
      </section>
      <section
        className="arcade-game-catalog"
        aria-label="Campus games"
        id="game-catalog"
      >
        <div className="catalog-heading">
          <h2>
            Pick your game<span>.</span>
          </h2>
          <p>Daily or your own pace.</p>
        </div>
        <div className="arcade-game-cards">
          {GAMES.map((g) => {
            const best =
              g.id === "terpguessr"
                ? stats.best
                : g.id === "detective"
                  ? detective.best
                  : null;
            const continuing =
              hasCheckpoint(g.id) || (g.id === "clicker" && !!clicker);
            return (
              <article key={g.id}>
                <GameArtwork index={g.art} />
                <div>
                  <h3>{g.name}</h3>
                  <p>{g.description}</p>
                  <div className="arcade-card-meta">
                    <span>
                      <Trophy size={16} />
                      {best !== null
                        ? `Best: ${best.toLocaleString()} pts`
                        : clicker?.rank || "Freshman"}
                    </span>
                    <span>
                      <CalendarDays size={16} />
                      {summary.entry.games[g.id]
                        ? "Daily complete"
                        : "Not played today"}
                    </span>
                  </div>
                  <button
                    className="primary"
                    onClick={() => {
                      track("game_card_clicked", { game: g.id });
                      actions[g.id]();
                    }}
                  >
                    {continuing ? `Continue ${g.name}` : g.action}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
      <section className="arcade-stat-strip">
        <div>
          <CalendarDays />
          <span>
            Daily streak<strong>{summary.streak} days</strong>
          </span>
        </div>
        <div>
          <Trophy />
          <span>
            Daily best<strong>{summary.best.toLocaleString()} / 3,000</strong>
          </span>
        </div>
        <div>
          <Gamepad2 />
          <span>
            Saved game results
            <strong>{stats.games.length + detective.games.length}</strong>
          </span>
        </div>
      </section>
      <div className="arcade-intro-row">
        <section>
          <Award />
          <div>
            <h2>
              {recent.length ? "Your recent unlocks" : "Your next unlock"}
            </h2>
            <button className="text-button" onClick={onAchievements}>
              {recent.length ? recent.join(" · ") : "Finish the daily trio"}
            </button>
            <p>
              {recent.length
                ? "See your campus milestones."
                : "Complete all three daily games."}
            </p>
          </div>
        </section>
        <section>
          <h2>New around here?</h2>
          <p>
            Play one game or take on the daily trio. Your progress travels with
            your player code.
          </p>
          <button className="text-button" onClick={onProfile}>
            Your player profile
          </button>
        </section>
      </div>
      <Suspense fallback={<p className="muted">Loading daily standings…</p>}>
        <HubBoard onOpen={onLeaderboard} />
      </Suspense>
      <section className="arcade-updates">
        <h2>Fresh in the arcade.</h2>
        <p>
          A daily trio, 60-second Testudo sprints, friend challenges, and
          downloadable result cards.
        </p>
      </section>
    </main>
  );
}
