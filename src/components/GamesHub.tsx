import { useState } from "react";
import {
  ArrowRight,
  Search,
  Flame,
  Trophy,
  ArrowUpRight,
  Share2,
  Check,
} from "lucide-react";
import type { PlayerStats } from "../types";
import { loadDetectiveStats, dayStreak } from "../detective/storage";
import { activeStreak, dailyHistory } from "../storage";
import { readClickerSnapshot } from "../clicker/summary";
import { TestudoArt } from "../clicker/components/art";
import type { Profile } from "../platform/profile";
import { BoardTable, useLeaderboard } from "./Leaderboard";
import { dailyRecap, shareOrCopy } from "../platform/share";

function DailyRecap({ text }: { text: string }) {
  const [status, setStatus] = useState<"" | "copied" | "failed">("");
  return (
    <div className="hub-recap">
      <button
        className="primary"
        onClick={async () => {
          const r = await shareOrCopy("UMD campus dailies", text);
          setStatus(r === "copied" ? "copied" : r === "failed" ? "failed" : "");
        }}
      >
        {status === "copied" ? <Check size={18} /> : <Share2 size={18} />}
        {status === "copied" ? "Copied to clipboard" : "Share today's results"}
      </button>
      <small>Both dailies in one message, with your leaderboard places.</small>
      {status === "failed" && (
        <label className="manual-share">
          Copy your results
          <textarea readOnly rows={8} value={text} />
        </label>
      )}
    </div>
  );
}

function HubLeaderboard({ onOpen }: { onOpen: () => void }) {
  const { data, error, loading } = useLeaderboard("tg-daily");
  return (
    <section className="hub-board" aria-label="Today's TerpGuessr leaderboard">
      <div className="section-topline">
        <h2>
          <Trophy size={21} /> Today's daily leaders
        </h2>
        <button className="text-button" onClick={onOpen}>
          All leaderboards <ArrowUpRight size={14} />
        </button>
      </div>
      {loading && !data && <p className="muted">Loading…</p>}
      {error && (
        <p className="muted">
          Leaderboards are offline right now. Your stats are still saved on this
          device.
        </p>
      )}
      {data && <BoardTable data={data} compact />}
    </section>
  );
}

export default function GamesHub({
  stats,
  day,
  profile,
  onTerpGuessr,
  onDetective,
  onClicker,
  onLeaderboard,
}: {
  stats: PlayerStats;
  day: string;
  profile: Profile | null;
  onTerpGuessr: () => void;
  onDetective: () => void;
  onClicker: () => void;
  onLeaderboard: () => void;
}) {
  const detective = loadDetectiveStats();
  const clicker = readClickerSnapshot();
  const days = [...detective.dailyDays, ...dailyHistory(stats)];
  const recap = dailyRecap({
    day,
    terp:
      stats.games.find((g) => g.mode === "daily" && g.day === day) || null,
    detective:
      detective.games.find((g) => g.mode === "daily" && g.day === day) ||
      null,
    streak: dayStreak(days, day),
    url: location.origin,
  });
  return (
    <main className="games-hub page-enter">
      <div className="hub-heading">
        {profile && (
          <p className="hub-greeting">Welcome back, {profile.name}.</p>
        )}
        <h1>
          One campus.
          <br />
          <span>More ways to play.</span>
        </h1>
        <p>Made for curious Terps.</p>
      </div>
      <section className="game-cards" aria-label="Campus games">
        <article>
          <div className="game-card-art">
            <img src="/photos/p01.webp" alt="McKeldin Mall" />
            <a
              className="hub-photo-credit"
              href="https://commons.wikimedia.org/wiki/File:Mckeldin_Mall.jpg"
              target="_blank"
              rel="noreferrer"
            >
              Radhika Kshirsagar · CC BY-SA 4.0
            </a>
          </div>
          <div className="game-card-content">
            <h2>TerpGuessr</h2>
            <p>How well do you know campus?</p>
            <button className="primary" onClick={onTerpGuessr}>
              Play TerpGuessr
              <ArrowRight size={20} />
            </button>
          </div>
        </article>
        <article className="detective-game-card">
          <div className="game-card-art detective-card-art" aria-hidden="true">
            <Search size={115} />
          </div>
          <div className="game-card-content">
            <h2>Campus Detective</h2>
            <p>How good are your campus detective skills?</p>
            <button className="primary" onClick={onDetective}>
              Open a case
              <ArrowRight size={20} />
            </button>
          </div>
        </article>
        <article className="clicker-game-card">
          <div className="game-card-art clicker-card-art" aria-hidden="true">
            <TestudoArt />
          </div>
          <div className="game-card-content">
            <h2>Testudo Clicker</h2>
            {clicker ? (
              <dl className="clicker-card-stats">
                <div>
                  <dt>Rank</dt>
                  <dd>{clicker.rank}</dd>
                </div>
                <div>
                  <dt>Offerings</dt>
                  <dd>{clicker.offerings}</dd>
                </div>
                <div>
                  <dt>Per second</dt>
                  <dd>{clicker.cps}</dd>
                </div>
              </dl>
            ) : (
              <p>Rub the nose. Build an offering empire. Graduate.</p>
            )}
            <button className="primary" onClick={onClicker}>
              {clicker ? "Continue" : "Start clicking"}
              <ArrowRight size={20} />
            </button>
          </div>
        </article>
      </section>
      <section className="hub-stat-strip" aria-label="Shared daily streaks">
        <span>
          <Flame size={20} />
          <strong>{dayStreak(days, day)} days</strong>
          <small>Combined daily streak</small>
        </span>
        <span>
          <strong>{activeStreak(stats, day)} days</strong>
          <small>TerpGuessr streak</small>
        </span>
        <span>
          <strong>{dayStreak(detective.dailyDays, day)} days</strong>
          <small>Campus Detective streak</small>
        </span>
        <span>
          <strong>{stats.games.length + detective.games.length}</strong>
          <small>Games saved on this device</small>
        </span>
      </section>
      {recap && <DailyRecap text={recap} />}
      <HubLeaderboard onOpen={onLeaderboard} />
      <p className="hub-note">
        Your scores. Your campus story. Saved on this device and backed up to
        your player profile, with a new daily challenge in each game.
      </p>
    </main>
  );
}
