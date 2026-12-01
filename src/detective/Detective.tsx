import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Search,
  Lock,
  Check,
  Timer,
  Flag,
  Share2,
  Trophy,
} from "lucide-react";
import type { CampusLocation, RoundResult } from "../types";
import type {
  CaseState,
  CaseResult,
  DetectiveMode,
  Investigation,
  Mystery,
} from "./types";
import {
  advanceCase,
  chooseMysteries,
  clueScore,
  initialCase,
  MODES,
  normalize,
  resolveAnswer,
  shareInvestigation,
  summarizeInvestigation,
  toCaseResult,
} from "./logic";
import { bundledMysteries } from "./bank";
import { submitDetective } from "../platform/api";
import { placeText } from "../platform/share";
import {
  DETECTIVE_KEYS,
  loadDetectiveStats,
  loadMysteries,
  recordInvestigation,
  dayStreak,
} from "./storage";
import { writeJSON } from "../storage";
import { countdown, easternDay } from "../logic";
import AnswerInput from "./AnswerInput";
import {
  clearCheckpoint,
  readCheckpoint,
  saveCheckpoint,
} from "../platform/checkpoints";
import { entryFor, loadDailyStore, recordDaily } from "../platform/daily";
import {
  challengeRandom,
  saveFriendResult,
  type FriendChallenge,
} from "../platform/challenges";
import { track, trackGameEnd, trackGameStart } from "../platform/analytics";
import SocialActions from "../components/SocialActions";
import { FriendComparison } from "../components/FriendChallenge";
const CampusMap = lazy(() => import("../components/CampusMap"));
interface Session {
  id: string;
  mode: DetectiveMode;
  day: string;
  mysteries: Mystery[];
  practice: boolean;
  seed: string;
  startedAt: number;
  challenge?: FriendChallenge;
}
interface DetectiveCheckpoint {
  session: Session;
  index: number;
  state: CaseState;
  rounds: CaseResult[];
  deadlineAt: number;
}
function AnswerReveal({
  mystery,
  result,
  locations,
}: {
  mystery: Mystery;
  result: CaseState;
  locations: CampusLocation[];
}) {
  const linked = locations.find((l) => l.id === mystery.locationId);
  // A detective answer marks the place. Photo records mark the camera and
  // deliberately cannot supply an answer's landmark coordinates.
  const point = mystery.point;
  const mapLocation = point
    ? { ...linked, ...point, id: mystery.id, name: mystery.answer }
    : null;
  const results = mapLocation
    ? ([
        {
          location: mapLocation as CampusLocation,
          guess: null,
          distance: null,
          score: result.score,
        },
      ] as RoundResult[])
    : [];
  return (
    <section className="case-reveal" aria-live="polite">
      <div className="case-reveal-title">
        <span
          className={result.status === "solved" ? "solved-icon" : "failed-icon"}
        >
          {result.status === "solved" ? <Check /> : <Search />}
        </span>
        <div>
          <p>{result.status === "solved" ? "CASE CLOSED" : "THE ANSWER WAS"}</p>
          <h2>{mystery.answer}</h2>
          <span>
            {result.score.toLocaleString()} points · {result.revealed}/5 clues
            used
          </span>
        </div>
      </div>
      <p className="case-fact">{mystery.fact}</p>
      {linked?.image && (
        <figure>
          <img src={linked.image} alt={mystery.answer} />
          <figcaption>
            Photo: {linked.photographer} ·{" "}
            <a
              href={linked.licenseUrl || linked.sourceUrl}
              target="_blank"
              rel="noreferrer"
            >
              {linked.license}
            </a>
            {linked.sourceUrl && (
              <>
                {" "}
                ·{" "}
                <a href={linked.sourceUrl} target="_blank" rel="noreferrer">
                  Original
                </a>
              </>
            )}
          </figcaption>
        </figure>
      )}
      {mapLocation ? (
        <div className="detective-reveal-map">
          <Suspense fallback={<p>Loading campus map…</p>}>
            <CampusMap results={results} />
          </Suspense>
        </div>
      ) : (
        <a href="https://maps.umd.edu/" target="_blank" rel="noreferrer">
          Locate this answer on the UMD campus map
        </a>
      )}
      {point && (
        <p className="map-point-credit">
          Approximate landmark position ·{" "}
          <a
            href={mystery.coordinateSource || "https://maps.umd.edu/"}
            target="_blank"
            rel="noreferrer"
          >
            Map source
          </a>
        </p>
      )}
      <details>
        <summary>Read the source material</summary>
        {mystery.sources.map((url) => (
          <a key={url} href={url} target="_blank" rel="noreferrer">
            {new URL(url).hostname} · source
            <ArrowRight size={13} />
          </a>
        ))}
      </details>
    </section>
  );
}
export default function Detective({
  locations,
  onBusy,
  onStats,
  launch,
}: {
  locations: CampusLocation[];
  onBusy: (busy: boolean) => void;
  onStats: () => void;
  launch?: { id: string; mode: DetectiveMode; challenge?: FriendChallenge };
}) {
  const [bank] = useState(() => loadMysteries(bundledMysteries));
  const [boot] = useState(() => {
    const p = readCheckpoint<DetectiveCheckpoint>("detective");
    return p?.session?.mysteries?.length && p.state && Array.isArray(p.rounds)
      ? p
      : null;
  });
  const [stats, setStats] = useState(loadDetectiveStats);
  const [ranked, setRanked] = useState("");
  const [mode, setMode] = useState<DetectiveMode>(
    boot?.session.mode || "classic",
  );
  const [session, setSession] = useState<Session | null>(boot?.session || null);
  const [index, setIndex] = useState(boot?.index || 0);
  const [state, setState] = useState(boot?.state || initialCase);
  const stateRef = useRef(state);
  const [rounds, setRounds] = useState<CaseResult[]>(boot?.rounds || []);
  const [finished, setFinished] = useState<Investigation | null>(null);
  const [remaining, setRemaining] = useState(30);
  const [notice, setNotice] = useState("");
  const [quit, setQuit] = useState(false);
  const [shareValue, setShareValue] = useState("");
  const [copied, setCopied] = useState(false);
  const [newBest, setNewBest] = useState(false);
  const [reset, setReset] = useState(countdown);
  const finalized = useRef(new Set<string>());
  const deadline = useRef(boot?.deadlineAt || 0);
  const timerCase = useRef(boot ? boot.session.id + ":" + boot.index : "");
  const lastLaunch = useRef("");
  useEffect(() => {
    if (!launch || lastLaunch.current === launch.id) return;
    lastLaunch.current = launch.id;
    if (
      session?.mode === "daily" &&
      launch.mode === "daily" &&
      !finished &&
      session.day === easternDay()
    )
      return;
    start(launch.mode, launch.challenge);
  }, [launch]);
  useEffect(() => {
    if (session && !finished)
      saveCheckpoint("detective", {
        session,
        index,
        state,
        rounds,
        deadlineAt: deadline.current,
      });
    else clearCheckpoint("detective");
  }, [session, index, state, rounds, finished]);
  useEffect(() => {
    const t = setInterval(() => setReset(countdown()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    onBusy(!!session && !finished);
    return () => onBusy(false);
  }, [session, finished, onBusy]);
  const current = session?.mysteries[index];
  function act(action: Parameters<typeof advanceCase>[1]) {
    const expired =
      session?.mode === "speed" &&
      deadline.current > 0 &&
      Date.now() >= deadline.current;
    const next = advanceCase(
      stateRef.current,
      expired ? { type: "timeout" } : action,
    );
    stateRef.current = next;
    setState(next);
  }
  useEffect(() => {
    if (!session || session.mode !== "speed" || finished) return;
    if (timerCase.current !== session.id + ":" + index) {
      deadline.current = Date.now() + 30000;
      timerCase.current = session.id + ":" + index;
      saveCheckpoint("detective", {
        session,
        index,
        state: stateRef.current,
        rounds,
        deadlineAt: deadline.current,
      });
    }
    setRemaining(
      Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000)),
    );
    const timer = setInterval(() => {
      if (stateRef.current.status !== "open") return;
      const n = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setRemaining(n);
      if (n === 0) act({ type: "timeout" });
    }, 100);
    return () => clearInterval(timer);
  }, [session, index, finished]);
  function start(selectedMode = mode, challenge?: FriendChallenge) {
    const day = easternDay();
    if (session)
      track("game_restarted", { game: "detective", mode: selectedMode });
    if (session && !finished)
      track(
        "game_abandoned",
        { game: "detective", mode: session.mode, reason: "restarted" },
        "abandon:" + session.id,
      );
    setMode(selectedMode);
    const seed = challenge?.seed || crypto.randomUUID();
    const mysteries = chooseMysteries(
      selectedMode === "daily" || challenge ? bundledMysteries : bank,
      selectedMode,
      day,
      challengeRandom(seed),
    );
    const required =
      selectedMode === "daily" || selectedMode === "unlimited" ? 1 : 5;
    if (mysteries.length < required) {
      setNotice(
        "This mode needs more enabled, distinct mysteries. Add them in the local mystery editor.",
      );
      return;
    }
    const sessionId = crypto.randomUUID();
    setSession({
      id: sessionId,
      mode: selectedMode,
      day,
      mysteries,
      practice:
        selectedMode === "daily" &&
        !!entryFor(loadDailyStore(), day).games.detective,
      seed,
      startedAt: Date.now(),
      challenge,
    });
    setRounds([]);
    setIndex(0);
    stateRef.current = initialCase();
    setState(stateRef.current);
    setFinished(null);
    setNotice("");
    setNewBest(false);
    setCopied(false);
    setShareValue("");
    trackGameStart("detective", challenge ? "friend" : selectedMode, sessionId);
  }
  function guess(value: string) {
    if (!current || stateRef.current.status !== "open") return;
    const resolved = resolveAnswer(
      value,
      session?.mode === "daily" ? bundledMysteries : bank,
    );
    const correct = resolved
      ? normalize(resolved.answer) === normalize(current.answer)
      : false;
    act({ type: "guess", value: resolved?.answer || value, correct });
  }
  function finish(results: CaseResult[]) {
    if (!session || finalized.current.has(session.id)) return;
    finalized.current.add(session.id);
    const game = {
      id: session.id,
      mode: session.mode,
      day: session.day,
      date: new Date().toISOString(),
      rounds: results,
      score: results.reduce((s, r) => s + r.score, 0),
    };
    const latest = loadDetectiveStats();
    const practice =
      session.practice ||
      (session.mode === "daily" && latest.dailyDays.includes(session.day));
    if (practice && !session.practice)
      setSession({ ...session, practice: true });
    setNewBest(
      !practice &&
        ["classic", "hard", "speed"].includes(session.mode) &&
        game.score > latest.best,
    );
    setRanked("");
    if (!practice) {
      if (game.mode === "daily") recordDaily("detective", game.score, game.day);
      if (game.mode !== "unlimited")
        void submitDetective(game)
          .then((r) => {
            if (r)
              setRanked(
                r.accepted
                  ? `Leaderboard: ${r.score?.toLocaleString()} points${r.rank ? ` · ${placeText({ rank: r.rank, players: r.players ?? null })} ${game.mode === "daily" ? "today" : "all-time"}` : ""}.`
                  : r.reason || "",
              );
          })
          .catch(() => {});
      const next = recordInvestigation(latest, game);
      setStats(next);
      if (
        ["classic", "hard", "speed"].includes(session.mode) &&
        game.score > latest.best
      )
        track("personal_best_achieved", {
          game: "detective",
          mode: session.mode,
          score: game.score,
        });
      for (const achievement of next.achievements.filter(
        (a) => !latest.achievements.includes(a),
      ))
        track("achievement_unlocked", { game: "detective", achievement });
      if (!writeJSON(DETECTIVE_KEYS.stats, next))
        setNotice(
          "Your results are visible, but device storage is unavailable. Share a copy to keep them.",
        );
    }
    setFinished(game);
    clearCheckpoint("detective");
    trackGameEnd(
      "detective",
      session.challenge ? "friend" : game.mode,
      session.id,
      game.score,
      results.length,
      Math.round((Date.now() - session.startedAt) / 1000),
    );
    if (session.challenge) {
      saveFriendResult({
        challenge: session.challenge,
        scores: results.map((r) => r.score),
        date: game.date,
      });
    }
    onBusy(false);
  }
  function next() {
    if (!session || !current || stateRef.current.status === "open") return;
    const results = [...rounds, toCaseResult(current, stateRef.current)];
    track(
      "round_completed",
      {
        game: "detective",
        mode: session.mode,
        score: stateRef.current.score,
        rounds_completed: index + 1,
      },
      `case:${session.id}:${index}`,
    );
    if (index === session.mysteries.length - 1) {
      finish(results);
      return;
    }
    setRounds(results);
    setIndex((i) => i + 1);
    stateRef.current = initialCase();
    setState(stateRef.current);
    setNotice("");
  }
  async function share() {
    if (!finished) return;
    track("share_button_clicked", { game: "detective", mode: finished.mode });
    const text = shareInvestigation(
      finished,
      location.origin + "/#detective",
      dayStreak(stats.dailyDays, finished.day),
    );
    try {
      if (navigator.share) {
        await navigator.share({ title: "Campus Detective", text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setCopied(true);
      track("result_copied", { game: "detective", mode: finished.mode });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setShareValue(text);
    }
  }
  const today = easternDay();
  if (finished) {
    const recap = summarizeInvestigation(finished);
    return (
      <main className="detective-results page-enter">
        <div className="detective-result-heading">
          <Search size={42} />
          <p>
            {MODES[finished.mode].label} ·{" "}
            {session?.practice ? "Practice complete" : "Investigation complete"}
          </p>
          <h1>
            {recap.solved === finished.rounds.length
              ? "Case closed. Nicely done."
              : "Every clue teaches you something."}
          </h1>
          <div className="final-score">
            {finished.score.toLocaleString()}
            <span> / {(finished.rounds.length * 5000).toLocaleString()}</span>
          </div>
          {ranked && (
            <p className="leaderboard-note" role="status">
              {ranked}
            </p>
          )}
          {newBest && (
            <p className="new-best">
              <Trophy size={16} />
              New personal best
            </p>
          )}
          {session?.practice && (
            <p className="muted">
              Practice doesn’t change your official daily score or streak.
            </p>
          )}
        </div>
        <div className="detective-recap-stats">
          <span>
            <strong>
              {recap.solved}/{finished.rounds.length}
            </strong>
            cases solved
          </span>
          <span>
            <strong>{recap.accuracy}%</strong>accuracy
          </span>
          <span>
            <strong>
              {recap.averageClues ? recap.averageClues.toFixed(1) : "—"}
            </strong>
            average clues per solve
          </span>
          <span>
            <strong>{recap.best?.score ? recap.best.answer : "—"}</strong>best
            case
          </span>
        </div>
        <div className="case-summary-list">
          {finished.rounds.map((r, i) => (
            <article key={r.mysteryId}>
              <span>0{i + 1}</span>
              <div>
                <strong>{r.answer}</strong>
                <small>
                  {r.solved
                    ? `Solved with ${r.cluesUsed} ${r.cluesUsed === 1 ? "clue" : "clues"}`
                    : "Unsolved"}
                </small>
              </div>
              <b>{r.score.toLocaleString()} pts</b>
            </article>
          ))}
        </div>
        {notice && (
          <p role="status" className="alert">
            {notice}
          </p>
        )}
        <div className="results-actions">
          <button
            onClick={() => {
              setSession(null);
              setFinished(null);
            }}
          >
            Back to detective
          </button>
          <button onClick={onStats}>My stats</button>
          <button onClick={share}>
            <Share2 size={17} />
            {copied ? "Copied to clipboard" : "Share investigation"}
          </button>
          <button className="primary" onClick={() => start()}>
            Play again
            <ArrowRight size={18} />
          </button>
        </div>
        <SocialActions
          card={{
            title:
              finished.mode === "daily"
                ? "Campus Detective Daily"
                : "Campus Detective",
            subtitle: finished.day,
            score:
              finished.score.toLocaleString() +
              " / " +
              (finished.rounds.length * 5000).toLocaleString(),
            lines: [
              `${recap.solved}/${finished.rounds.length} solved`,
              `${dayStreak(stats.dailyDays, finished.day)}-day streak`,
            ],
            url: location.origin + "/#detective",
          }}
          challenge={
            session &&
            ["classic", "hard", "speed"].includes(finished.mode) &&
            chooseMysteries(
              bundledMysteries,
              session.mode,
              session.day,
              challengeRandom(session.seed),
            ).every((m, i) => m.id === session.mysteries[i]?.id)
              ? {
                  version: 1,
                  game: "detective",
                  mode: finished.mode as "classic" | "hard" | "speed",
                  seed: session.seed,
                  hostScores: finished.rounds.map((r) => r.score),
                  createdAt: finished.date,
                  rulesVersion: 1,
                }
              : null
          }
        />
        {session?.challenge && (
          <FriendComparison
            challenge={session.challenge}
            scores={finished.rounds.map((r) => r.score)}
            onRematch={() => start(session.mode, session.challenge)}
          />
        )}
        {shareValue && (
          <label className="manual-share">
            Copy spoiler-free results
            <textarea
              readOnly
              value={shareValue}
              onFocus={(e) => e.target.select()}
            />
          </label>
        )}
      </main>
    );
  }
  if (!session)
    return (
      <main className="detective-lobby page-enter">
        <section className="detective-lobby-hero">
          <div>
            <Search size={44} className="detective-icon" />
            <h1>
              Campus Detective
              <span>
                Know the place.
                <br />
                Crack the case.
              </span>
            </h1>
            <p>How good are your campus detective skills?</p>
            <p className="muted">
              Five clues. One location. Every reveal brings you closer—and costs
              1,000 points.
            </p>
          </div>
          <div className="detective-lobby-art" aria-hidden="true">
            <Search size={120} />
            <span>FOLLOW THE CLUES.</span>
          </div>
        </section>
        <div
          className="detective-modes"
          role="group"
          aria-label="Detective game mode"
        >
          {(Object.keys(MODES) as DetectiveMode[]).map((m) => (
            <button
              key={m}
              aria-pressed={mode === m}
              className={mode === m ? "selected" : ""}
              onClick={() => {
                setMode(m);
                track("game_mode_selected", { game: "detective", mode: m });
              }}
            >
              {MODES[m].label}
            </button>
          ))}
        </div>
        <div className="mode-action">
          <div>
            <h2>{MODES[mode].label}</h2>
            <p>{MODES[mode].description}</p>
            {mode === "daily" && (
              <span className="daily-clock">
                {stats.dailyDays.includes(today)
                  ? "Completed today · Practice available"
                  : `Next mystery in ${reset} ET`}
              </span>
            )}
          </div>
          <button className="primary" onClick={() => start()}>
            {mode === "daily" && stats.dailyDays.includes(today)
              ? "Practice today’s mystery"
              : "Open a case"}
            <ArrowRight size={18} />
          </button>
        </div>
        {notice && (
          <p className="alert" role="alert">
            {notice}
          </p>
        )}
        <div className="detective-lobby-bottom">
          <span>
            <b>{stats.best.toLocaleString()}</b>Personal best / 25,000
          </span>
          <span>
            <b>{dayStreak(stats.dailyDays, today)}</b>Daily mystery streak
          </span>
          <span>
            <b>{stats.solved}</b>Cases solved
          </span>
          <span>
            <b>{bank.filter((m) => m.enabled).length}</b>Sourced mysteries
          </span>
        </div>
        <section className="detective-rules">
          <h2>Follow the evidence.</h2>
          <p>
            Start with one clue. Guess a campus location, or reveal another
            clue. A wrong answer opens the next clue; a wrong answer on clue
            five closes the case with zero points. Use nicknames like ESJ, VMH,
            or STAMP. No answers appear in sealed evidence.
          </p>
        </section>
      </main>
    );
  if (!current) return null;
  const ended = state.status !== "open";
  return (
    <main className="detective-game page-enter">
      <div className="detective-game-title">
        <h1>
          <Search />
          Campus Detective
        </h1>
        <button
          className="icon-button"
          onClick={() => setQuit(true)}
          aria-label="Leave investigation"
        >
          <Flag size={18} />
        </button>
      </div>
      <div className="detective-hud">
        <span>
          CASE {String(index + 1).padStart(2, "0")} /{" "}
          {session.mode === "unlimited"
            ? "∞"
            : session.mode === "daily"
              ? "01"
              : "05"}
        </span>
        <span>{MODES[session.mode].label}</span>
        {session.mode === "speed" && (
          <span className={remaining <= 5 ? "urgent" : ""} role="timer">
            <Timer size={16} />
            {remaining}s
          </span>
        )}
        <span>
          TOTAL SCORE:{" "}
          {rounds.reduce((s, r) => s + r.score, 0).toLocaleString()}
        </span>
      </div>
      <div className="investigation-board">
        <section className="evidence-board" aria-label="Evidence">
          <ol>
            {current.clues.map((clue, i) => {
              const visible = ended || i < state.revealed;
              return (
                <li
                  key={i}
                  className={`evidence-card ${visible ? "revealed" : "sealed"}`}
                >
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  {visible ? (
                    <div>
                      <p>{clue.text}</p>
                      {ended && (
                        <a
                          href={clue.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Verify clue {i + 1}
                        </a>
                      )}
                    </div>
                  ) : (
                    <p>
                      <Lock size={17} />
                      Evidence sealed
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
        <aside className="investigation-sidebar">
          {ended ? (
            <>
              <AnswerReveal
                mystery={current}
                result={state}
                locations={locations}
              />
              <button className="primary next-case" onClick={next}>
                {index === session.mysteries.length - 1
                  ? "See investigation results"
                  : "Next mystery"}
                <ArrowRight size={18} />
              </button>
              {session.mode === "unlimited" && (
                <button
                  onClick={() =>
                    finish([...rounds, toCaseResult(current, state)])
                  }
                >
                  Finish & save investigation
                </button>
              )}
            </>
          ) : (
            <>
              <div className="available-points">
                <strong>{clueScore(state.revealed).toLocaleString()}</strong>
                <span>POINTS AVAILABLE</span>
              </div>
              <div className="clue-progress">
                <p>{state.revealed} of 5 clues revealed</p>
                <div>
                  {Array.from({ length: 5 }, (_, i) => (
                    <i
                      key={i}
                      className={i < state.revealed ? "revealed" : ""}
                    />
                  ))}
                </div>
              </div>
              <AnswerInput
                key={current.id}
                bank={session.mode === "daily" ? bundledMysteries : bank}
                onGuess={guess}
              />
              <button
                className="reveal-clue"
                onClick={() => act({ type: "reveal" })}
                disabled={state.revealed === 5}
              >
                Reveal next clue
              </button>
              <button
                className="give-up text-button"
                onClick={() => act({ type: "giveup" })}
              >
                Close case without an answer
              </button>
              <div className="previous-guesses">
                <h2>Previous guesses</h2>
                {state.guesses.length ? (
                  <ul>
                    {state.guesses.map((g) => (
                      <li key={g}>{g}</li>
                    ))}
                  </ul>
                ) : (
                  <p>No guesses yet.</p>
                )}
              </div>
            </>
          )}
        </aside>
      </div>
      <p className="detective-footnote">
        Every clue costs 1,000 points. Trust your campus knowledge.
      </p>
      {quit && (
        <div className="modal-backdrop">
          <section
            className="modal small-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quit-case"
          >
            <h2 id="quit-case">Leave this investigation?</h2>
            <p>
              {session.mode === "unlimited" && rounds.length
                ? "Save your finished cases, or keep investigating."
                : "Your unfinished progress will be lost."}
            </p>
            <div className="button-row">
              <button onClick={() => setQuit(false)}>Keep investigating</button>
              <button
                className="primary"
                onClick={() => {
                  setQuit(false);
                  if (session.mode === "unlimited" && rounds.length)
                    finish(rounds);
                  else {
                    track(
                      "game_abandoned",
                      {
                        game: "detective",
                        mode: session.mode,
                        reason: "explicit_exit",
                      },
                      "abandon:" + session.id,
                    );
                    setSession(null);
                    onBusy(false);
                  }
                }}
              >
                {session.mode === "unlimited" && rounds.length
                  ? "Save & finish"
                  : "Leave investigation"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
