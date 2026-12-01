import { useEffect, useState } from "react";
import { BadgeCheck, CircleAlert, RefreshCw, Trophy } from "lucide-react";
import {
  fetchLeaderboard,
  ensureRegistered,
  type Leaderboard as Board,
} from "../platform/api";
import { loadProfile } from "../platform/profile";

const GROUPS = [
  {
    game: "Daily Terp Challenge",
    boards: [
      ["arcade-daily", "Today"],
      ["arcade-week", "This week"],
      ["arcade-month", "This month"],
      ["arcade-completions", "Completions"],
      ["arcade-streak", "Streaks"],
    ],
  },
  {
    game: "TerpGuessr",
    boards: [
      ["tg-daily", "Today"],
      ["tg-week", "This week"],
      ["tg-best", "All-time"],
    ],
  },
  {
    game: "Campus Detective",
    boards: [
      ["cd-daily", "Today"],
      ["cd-week", "This week"],
      ["cd-best", "All-time"],
    ],
  },
  {
    game: "Testudo Clicker",
    boards: [
      ["tc-lifetime", "Offerings"],
      ["tc-grads", "Graduations"],
      ["tc-ach", "Achievements"],
    ],
  },
] as const;

export function useLeaderboard(board: string, refresh = 0) {
  const [data, setData] = useState<Board | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    setLoading(true);
    void ensureRegistered()
      .then(() => fetchLeaderboard(board))
      .then((d) => {
        if (!live) return;
        setData(d);
        setError("");
      })
      .catch((e: Error) => {
        if (!live) return;
        setData(null);
        setError(e.message);
      })
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [board, refresh]);
  return { data, error, loading };
}

export function BoardTable({
  data,
  compact = false,
}: {
  data: Board;
  compact?: boolean;
}) {
  const rows = compact ? data.entries.slice(0, 5) : data.entries;
  const youShown = rows.some((r) => r.you);
  if (!rows.length)
    return (
      <p className="board-empty">
        No scores yet. Be the first name on the board.
      </p>
    );
  return (
    <ol className="board-table">
      {rows.map((r) => (
        <li key={r.rank} className={r.you ? "you" : ""}>
          <b>{String(r.rank).padStart(2, "0")}</b>
          <span>
            {r.name}
            {r.you && <small>YOU</small>}
          </span>
          <strong>{r.display}</strong>
        </li>
      ))}
      {data.you && !youShown && (
        <li className="you detached">
          <b>{data.you.rank}</b>
          <span>
            {data.you.name}
            <small>YOU</small>
          </span>
          <strong>{data.you.display}</strong>
        </li>
      )}
    </ol>
  );
}

export default function Leaderboard() {
  const [board, setBoard] = useState<string>("arcade-daily");
  const [refresh, setRefresh] = useState(0);
  const { data, error, loading } = useLeaderboard(board, refresh);
  const profile = loadProfile();
  return (
    <main className="leaderboard-page page-enter">
      <div className="page-heading">
        <p>CAMPUS LEADERBOARDS</p>
        <h1>
          Who knows College Park
          <br />
          best?
        </h1>
        <span>
          {profile ? (
            <>
              Playing as <b>{profile.name}</b>.{" "}
            </>
          ) : null}
          Daily boards reset at midnight Eastern. Only your first daily attempt
          counts.
        </span>
      </div>
      <div className="board-picker">
        {GROUPS.map((g) => (
          <div key={g.game} role="group" aria-label={`${g.game} leaderboards`}>
            <small>{g.game}</small>
            <div>
              {g.boards.map(([id, label]) => (
                <button
                  key={id}
                  className={board === id ? "selected" : ""}
                  aria-pressed={board === id}
                  onClick={() => setBoard(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <section className="board-panel" aria-live="polite" aria-busy={loading}>
        {data && (
          <div className="board-title">
            <div>
              <h2>
                <Trophy size={22} /> {data.title}
              </h2>
              <span>
                {data.period ? data.period + " · " : ""}
                {data.total.toLocaleString()} player
                {data.total === 1 ? "" : "s"}
              </span>
            </div>
            <span
              className={`board-badge ${data.verified ? "verified" : "unverified"}`}
            >
              {data.verified ? (
                <BadgeCheck size={15} />
              ) : (
                <CircleAlert size={15} />
              )}
              {data.verified
                ? "Scored by the server"
                : "Includes locally reported play"}
            </span>
          </div>
        )}
        {loading && !data && (
          <div className="screen-loading">
            <span className="spinner" /> Loading leaderboard…
          </div>
        )}
        {error && (
          <div className="board-offline">
            <h2>Leaderboard unavailable</h2>
            <p>{error}</p>
            <p className="muted">
              Your stats are still saved on this device and in My stats.
            </p>
          </div>
        )}
        {data && <BoardTable data={data} />}
        {data && (
          <p className="muted board-note">
            Ordinary Clicker progress is self-reported. The daily sprint is
            replayed by the server. Photo scores are recalculated from reported
            pins; Detective clue counts and solves are reported by the browser.
            These are friendly standings, not verified competitive results.
            {board.startsWith("arcade-") &&
              " Weekly totals sum completed daily trios from Monday through Sunday; monthly totals use the Eastern calendar month."}
          </p>
        )}
        <button
          className="text-button refresh"
          onClick={() => setRefresh((n) => n + 1)}
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </section>
    </main>
  );
}
