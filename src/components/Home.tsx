import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  MapPin,
  Timer,
  Zap,
  Compass,
  Infinity as InfinityIcon,
  Flame,
  Trophy,
  Check,
} from "lucide-react";
import type { Mode, PlayerStats } from "../types";
import { countdown, modeInfo } from "../logic";
import { activeStreak } from "../storage";
import { track } from "../platform/analytics";
const icons = {
  classic: Compass,
  daily: MapPin,
  speed: Timer,
  hard: Zap,
  unlimited: InfinityIcon,
};
export default function Home({
  stats,
  day,
  onPlay,
  onStats,
  onHelp,
}: {
  stats: PlayerStats;
  day: string;
  onPlay: (mode: Mode) => void;
  onStats: () => void;
  onHelp: () => void;
}) {
  const [mode, setMode] = useState<Mode>("classic");
  const [reset, setReset] = useState(() => countdown());
  useEffect(() => {
    const t = setInterval(() => setReset(countdown()), 1000);
    return () => clearInterval(t);
  }, []);
  const completed = stats.games.some(
    (g) => g.mode === "daily" && g.day === day,
  );
  const top = stats.games
    .filter((g) => g.mode !== "unlimited" && g.rounds.length === 5)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  return (
    <main className="home page-enter">
      <section className="hero">
        <div className="hero-copy">
          <h1>
            Think you
            <br />
            know <span>campus?</span>
          </h1>
          <p className="tagline">How well do you really know College Park?</p>
          <p className="hero-sub">Five photos. Five pins. One campus.</p>
          <div className="hero-stats">
            <button onClick={onStats}>
              <Trophy size={19} />
              <span>
                <small>PERSONAL BEST</small>
                <strong>
                  {stats.games.length ? stats.best.toLocaleString() : "—"}
                  <i> / 25,000</i>
                </strong>
              </span>
            </button>
            <button onClick={onStats}>
              <Flame size={20} />
              <span>
                <small>DAILY STREAK</small>
                <strong>
                  {activeStreak(stats, day)} <i>days</i>
                </strong>
              </span>
            </button>
          </div>
        </div>
        <div className="hero-photo">
          <img
            src="/photos/p01.webp"
            alt="McKeldin Mall on the University of Maryland campus"
          />
          <div className="photo-coordinate">
            38.9869° N / 76.9426° W<ArrowUpRight size={18} />
          </div>
          <div className="photo-caption">
            <span className="tiny-square" />
            YOUR CAMPUS. A WHOLE NEW PERSPECTIVE.
          </div>
          <a
            className="hero-photo-credit"
            href="https://commons.wikimedia.org/wiki/File:Mckeldin_Mall.jpg"
            target="_blank"
            rel="noreferrer"
          >
            Radhika Kshirsagar · CC BY-SA 4.0 · resized
          </a>
        </div>
      </section>
      <section className="mode-section" aria-label="Choose a game mode">
        <div className="section-topline">
          <h2>Pick your game.</h2>
          <span>
            <span className="live-dot" /> DAILY RESETS IN {reset} ET
          </span>
        </div>
        <div className="mode-grid">
          {(Object.keys(modeInfo) as Mode[]).map((m) => {
            const Icon = icons[m];
            return (
              <button
                key={m}
                className={`mode-option ${m === mode ? "selected" : ""}`}
                aria-pressed={m === mode}
                onClick={() => {
                  setMode(m);
                  track("game_mode_selected", { game: "terpguessr", mode: m });
                }}
              >
                <Icon size={22} />
                <span>{modeInfo[m].label}</span>
                <small>{modeInfo[m].short}</small>
                {m === mode && (
                  <span className="mode-check">
                    <Check size={12} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="mode-action">
          <div>
            <h3>{modeInfo[mode].title}</h3>
            <p>{modeInfo[mode].description}</p>
            {mode === "daily" && (
              <span className="daily-clock">
                {completed
                  ? "Completed today · Practice is available"
                  : `Next challenge in ${reset} ET`}
              </span>
            )}
          </div>
          <button className="primary play-button" onClick={() => onPlay(mode)}>
            {mode === "daily" && completed ? "Practice daily" : "Play now"}
            <ArrowRight size={21} />
          </button>
        </div>
      </section>
      <div className="home-bottom">
        <section className="how-strip" aria-label="How to play">
          {[
            ["Look around", "Study the photo. Find the clues."],
            ["Drop a pin", "Pick your spot on the campus map."],
            ["Make it count", "The closer the pin, the higher the score."],
          ].map(([title, copy], i) => (
            <button onClick={onHelp} key={title}>
              <span className="step-number">0{i + 1}</span>
              <span>
                <strong>{title}</strong>
                <p>{copy}</p>
              </span>
            </button>
          ))}
        </section>
        <section className="leaderboard-preview">
          <div>
            <h2>Your campus leaderboard</h2>
            <span>ON THIS DEVICE</span>
          </div>
          {top.length ? (
            <ol>
              {top.map((g, i) => (
                <li key={g.id}>
                  <b>0{i + 1}</b>
                  <span>
                    {modeInfo[g.mode].label}
                    <small>{new Date(g.date).toLocaleDateString()}</small>
                  </span>
                  <strong>{g.score.toLocaleString()}</strong>
                </li>
              ))}
            </ol>
          ) : (
            <p>
              Every campus legend starts somewhere.
              <br />
              <span>Finish a game to set your first score.</span>
            </p>
          )}
          <button className="text-button" onClick={onStats}>
            View my stats <ArrowUpRight size={15} />
          </button>
        </section>
      </div>
    </main>
  );
}
