import { useEffect, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Flame, Share2 } from "lucide-react";
import { GAMES, type GameId } from "../platform/config";
import {
  combinedShare,
  completeDaily,
  dailySummary,
  dailyTotal,
  individualDailyStreak,
  type DailyStore,
} from "../platform/daily";
import { useDaily } from "../platform/useDaily";
import { dailyNumber } from "../logic";
import { shareOrCopy } from "../platform/share";
import { request } from "../platform/api";
import { track } from "../platform/analytics";
import SocialActions from "./SocialActions";
import { GameArtwork } from "./GameArtwork";
export function DailyCalendar({
  store,
  today,
}: {
  store: DailyStore;
  today: string;
}) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState(today);
  const date = new Date(month + "-01T12:00:00Z");
  const offset = date.getUTCDay();
  const days = new Date(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    0,
  ).getDate();
  function move(n: number) {
    const d = new Date(date);
    d.setUTCMonth(d.getUTCMonth() + n);
    setMonth(d.toISOString().slice(0, 7));
  }
  const entry = store.days[selected];
  return (
    <section className="daily-calendar">
      <div className="calendar-heading">
        <h2>Your daily history</h2>
        <div>
          <button
            className="icon-button"
            aria-label="Previous month"
            onClick={() => move(-1)}
          >
            <ChevronLeft />
          </button>
          <strong>
            {date.toLocaleDateString("en-US", {
              month: "long",
              year: "numeric",
              timeZone: "UTC",
            })}
          </strong>
          <button
            className="icon-button"
            aria-label="Next month"
            onClick={() => move(1)}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="calendar-grid">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
          <span key={d}>{d}</span>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={"blank" + i} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const day = month + "-" + String(i + 1).padStart(2, "0");
          const e = store.days[day];
          return (
            <button
              key={day}
              aria-label={`${day}: ${e ? `${Object.keys(e.games).length} of 3 games, ${dailyTotal(e)} points` : "No results"}`}
              aria-pressed={selected === day}
              className={`${day === today ? "today" : ""} ${e && completeDaily(e) ? "complete" : e ? "partial" : ""}`}
              onClick={() => setSelected(day)}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      <p className="calendar-result" aria-live="polite">
        {selected}:{" "}
        {entry
          ? `${dailyTotal(entry).toLocaleString()}/3,000 · ${Object.keys(entry.games).length}/3 games completed`
          : "No saved results"}
      </p>
    </section>
  );
}
export default function DailyPage({
  onPlay,
}: {
  onPlay: (id: GameId) => void;
}) {
  const { store, day, reset } = useDaily();
  const s = dailySummary(store, day);
  const [share, setShare] = useState("");
  const [receipt, setReceipt] = useState("");
  useEffect(() => {
    let live = true,
      tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sync = async () => {
      try {
        const r = await request<{
          complete: boolean;
          total: number;
          verification: string;
        }>(`daily?day=${day}`, { auth: true });
        if (!live) return;
        setReceipt(
          r.complete
            ? `Online total: ${r.total.toLocaleString()}/3,000 · ${r.verification}`
            : s.completed === 3
              ? "Waiting for your game submissions…"
              : "Complete all three games to join the daily total board.",
        );
        if (!r.complete && s.completed === 3 && tries++ < 6)
          timer = setTimeout(() => void sync(), 1500);
      } catch {
        if (live)
          setReceipt(
            "Online standings are unavailable. Your personal results remain saved.",
          );
      }
    };
    void sync();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [s.completed, day]);
  async function shareResult() {
    track("share_button_clicked", { game: "daily", challenge_type: "daily" });
    const text = combinedShare(store, day, location.origin + "/#daily");
    const r = await shareOrCopy("Daily Terp Challenge", text);
    setShare(
      r === "failed" ? text : r === "copied" ? "Copied to clipboard." : "",
    );
    if (r === "copied") track("result_copied", { game: "daily" });
  }
  return (
    <main className="arcade-daily platform-page page-enter">
      <div className="platform-heading">
        <div>
          <h1>The Daily Terp Challenge</h1>
          <p>Three games. One campus. A fresh start at midnight Eastern.</p>
        </div>
        <span>
          #{dailyNumber(day)} ·{" "}
          {new Date(day + "T12:00:00Z").toLocaleDateString("en-US", {
            month: "long",
            day: "numeric",
            year: "numeric",
            timeZone: "UTC",
          })}
          <br />
          {reset} until reset
        </span>
      </div>
      <div className="daily-layout">
        <div>
          <section className="daily-game-list">
            <div className="daily-progress">
              <strong>{s.completed} of 3 games completed</strong>
              <progress max={3} value={s.completed} />
            </div>
            {GAMES.map((g) => (
              <article key={g.id}>
                <GameArtwork index={g.art} />
                <div>
                  <h2>{g.name}</h2>
                  <p>{g.dailyDescription}</p>
                  <small className="daily-game-streak">
                    {individualDailyStreak(g.id, store, day)}-day daily streak
                  </small>
                </div>
                <strong>
                  {s.entry.games[g.id]?.score.toLocaleString() || "0"}{" "}
                  <small>/ 1,000</small>
                </strong>
                <button
                  className="primary"
                  onClick={() => {
                    track(
                      "daily_challenge_started",
                      { game: g.id, challenge_type: "daily" },
                      "daily-start:" + day,
                    );
                    onPlay(g.id);
                  }}
                >
                  {s.entry.games[g.id] ? (
                    <>
                      <Check size={16} />
                      Practice
                    </>
                  ) : (
                    "Play daily"
                  )}
                </button>
              </article>
            ))}
          </section>
          <DailyCalendar store={store} today={day} />
        </div>
        <aside>
          <section className="daily-score-panel">
            <h2>Today’s score</h2>
            <div className="daily-total">
              <strong>{s.total.toLocaleString()}</strong>
              <span>/ 3,000</span>
            </div>
            <dl>
              <div>
                <dt>
                  <Flame size={17} />
                  Daily streak
                </dt>
                <dd>{s.streak} days</dd>
              </div>
              <div>
                <dt>Personal best</dt>
                <dd>{s.best.toLocaleString()} / 3,000</dd>
              </div>
            </dl>
            <p>
              Personal results on this device. Online standings show their
              verification level.
            </p>
            <p role="status">{receipt}</p>
            {s.completed > 0 && (
              <button onClick={shareResult}>
                <Share2 size={17} />
                Share daily results
              </button>
            )}
          </section>
          <section className="daily-scoring">
            <h2>How scoring works</h2>
            <p>
              <b>TerpGuessr:</b> score ÷ 25
            </p>
            <p>
              <b>Detective:</b> score ÷ 5
            </p>
            <p>
              <b>Clicker:</b> fixed offering curve
            </p>
            <small>
              Each game is capped at 1,000. Your first completed attempt counts.
            </small>
            <details>
              <summary>Clicker scoring formula</summary>
              <p>
                floor(1,000 × ln(1 + total offerings) ÷ ln(18,001)), capped at
                1,000. Spending does not reduce total offerings. One rewarded
                tap every 250 ms; all players get identical prices and upgrades.
              </p>
            </details>
          </section>
        </aside>
      </div>
      {share &&
        (share.includes("\n") ? (
          <label className="manual-share">
            Copy daily results
            <textarea readOnly value={share} />
          </label>
        ) : (
          <p role="status">{share}</p>
        ))}
      {s.completed > 0 && (
        <SocialActions
          card={{
            title: "Daily Terp Challenge #" + dailyNumber(day),
            subtitle: day,
            score: s.total.toLocaleString() + " / 3,000",
            lines: GAMES.map(
              (g) => `${g.name}: ${s.entry.games[g.id]?.score ?? "—"}/1,000`,
            ),
            url: location.origin + "/#daily",
          }}
        />
      )}
    </main>
  );
}
