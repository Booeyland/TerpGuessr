import { useState } from "react";
import { ArrowRight, Share2, Trophy, Copy, Check } from "lucide-react";
import type { GameRecord } from "../types";
import { formatDistance, modeInfo, rank } from "../logic";
import CampusMap from "./CampusMap";
import { shareText } from "../platform/share";
import { track } from "../platform/analytics";
import type { FriendChallenge } from "../platform/challenges";
import SocialActions from "./SocialActions";
export { shareText };
export default function Results({
  game,
  isBest,
  practice,
  leaderboardNote = "",
  streak = 0,
  onPlay,
  onHome,
  challenge,
}: {
  game: GameRecord;
  isBest: boolean;
  practice: boolean;
  leaderboardNote?: string;
  /** Current daily streak, added to daily share text. */
  streak?: number;
  onPlay: () => void;
  onHome: () => void;
  challenge?: FriendChallenge | null;
}) {
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const distances = game.rounds
    .filter((r) => r.distance !== null)
    .map((r) => r.distance!);
  const average = distances.length
    ? distances.reduce((a, d) => a + d, 0) / distances.length
    : null;
  async function share() {
    track("share_button_clicked", { game: "terpguessr", mode: game.mode });
    const text = shareText(game, location.origin + "/#terpguessr", streak);
    try {
      if (navigator.share) {
        await navigator.share({ title: "TerpGuessr", text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setCopied(true);
      track("result_copied", { game: "terpguessr", mode: game.mode });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setManual(true);
    }
  }
  return (
    <main className="results page-enter">
      <div className="results-heading">
        <span className="result-turtle">🐢</span>
        <p>
          {modeInfo[game.mode].label} ·{" "}
          {practice ? "Practice complete" : "Game complete"}
        </p>
        <h1>
          {game.mode === "unlimited"
            ? "Campus, explored."
            : rank(game.score) + "."}
        </h1>
        <div className="final-score">
          {game.score.toLocaleString()}
          <span> / {(game.rounds.length * 5000).toLocaleString()}</span>
        </div>
        <div className="result-meta">
          {isBest && (
            <span>
              <Trophy size={15} />
              New personal best
            </span>
          )}
          <span>
            Average distance <b>{formatDistance(average)}</b>
          </span>
          {distances.length < game.rounds.length && (
            <span>{game.rounds.length - distances.length} missed guesses</span>
          )}
        </div>
        {leaderboardNote && (
          <p className="leaderboard-note" role="status">
            <Trophy size={14} /> {leaderboardNote}
          </p>
        )}
        {practice && (
          <p className="muted">
            Daily practice results don’t change your saved challenge or streak.
          </p>
        )}
      </div>
      <div className="results-grid">
        <section className="round-list">
          <h2>Your campus recap</h2>
          {game.rounds.map((r, i) => (
            <div className="round-row" key={r.location.id}>
              <span
                className={`round-grade ${r.score >= 4000 ? "good" : r.score >= 2500 ? "okay" : "miss"}`}
              >
                {String(i + 1).padStart(2, "0")}
              </span>
              <span>
                <strong>{r.location.name}</strong>
                <small>
                  {formatDistance(r.distance)}
                  {r.distance !== null ? " away" : ""}
                </small>
              </span>
              <b>
                {r.score.toLocaleString()}
                <small> / 5,000</small>
              </b>
            </div>
          ))}
        </section>
        <section className="results-map">
          <CampusMap results={game.rounds} />
          <div className="map-legend">
            <span>
              <i className="red-dot" />
              Your guesses
            </span>
            <span>
              <i className="gold-dot" />
              Camera positions
            </span>
          </div>
        </section>
      </div>
      <div className="results-actions">
        <button onClick={onHome}>Back to campus</button>
        <button onClick={share}>
          {copied ? <Check size={17} /> : <Share2 size={17} />}
          {copied ? "Copied to clipboard" : "Share results"}
        </button>
        <button className="primary" onClick={onPlay}>
          Play again
          <ArrowRight size={18} />
        </button>
      </div>
      <SocialActions
        card={{
          title: game.mode === "daily" ? "TerpGuessr Daily" : "TerpGuessr",
          subtitle: game.day,
          score:
            game.score.toLocaleString() +
            " / " +
            (game.rounds.length * 5000).toLocaleString(),
          lines: [rank(game.score), `${streak}-day daily streak`],
          url: location.origin + "/#terpguessr",
        }}
        challenge={challenge}
      />
      {manual && (
        <div className="manual-share">
          <label htmlFor="share-text">Copy your results</label>
          <textarea
            id="share-text"
            readOnly
            value={shareText(game, location.origin, streak)}
            onFocus={(e) => e.target.select()}
          />
          <button onClick={() => setManual(false)}>
            <Copy size={16} />
            Done
          </button>
        </div>
      )}
    </main>
  );
}
