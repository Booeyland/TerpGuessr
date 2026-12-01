import { useEffect, useRef, useState } from "react";
import { Timer, Turtle, Zap } from "lucide-react";
import { easternDay } from "../logic";
import {
  actSprint,
  advanceSprint,
  newSprint,
  SPRINT_GENERATORS,
  SPRINT_UPGRADES,
  sprintCps,
  sprintPrice,
  sprintScore,
  type SprintAction,
  type SprintState,
} from "../platform/sprint";
import {
  readCheckpoint,
  saveCheckpoint,
  clearCheckpoint,
} from "../platform/checkpoints";
import { dailySummary, loadDailyStore, recordDaily } from "../platform/daily";
import { request, scheduleBackup, ensureRegistered } from "../platform/api";
import { track, trackGameEnd, trackGameStart } from "../platform/analytics";
import type { FriendChallenge } from "../platform/challenges";
import SocialActions from "./SocialActions";
import { GameArtwork } from "./GameArtwork";
interface Attempt {
  id: string;
  day: string;
  startedAt: number;
  ticket?: string;
  actions: SprintAction[];
  practice: boolean;
}
function restore() {
  const a = readCheckpoint<Attempt>("clicker");
  if (
    !a ||
    !a.id ||
    !Array.isArray(a.actions) ||
    !Number.isFinite(a.startedAt) ||
    a.startedAt > Date.now()
  )
    return null;
  try {
    let state = newSprint();
    for (const action of a.actions) state = actSprint(state, action);
    return { attempt: a, state };
  } catch {
    return null;
  }
}
export default function DailyClicker({
  onDaily,
  friend,
  onFriendResult,
}: {
  onDaily: () => void;
  friend?: FriendChallenge;
  onFriendResult?: (scores: number[]) => void;
}) {
  const [saved] = useState(() => (friend ? null : restore()));
  const [attempt, setAttempt] = useState<Attempt | null>(
    saved?.attempt || null,
  );
  const state = useRef<SprintState>(saved?.state || newSprint());
  const [, render] = useState(0);
  const [result, setResult] = useState<number | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const done = useRef(new Set<string>());
  const remaining = attempt
    ? Math.max(0, 60 - Math.floor((Date.now() - attempt.startedAt) / 1000))
    : 60;
  function finish(a: Attempt) {
    if (done.current.has(a.id)) return;
    done.current.add(a.id);
    state.current = advanceSprint(state.current, 240);
    const score = sprintScore(state.current.earned);
    setResult(score);
    if (!friend) clearCheckpoint("clicker");
    trackGameEnd("clicker", "daily", a.id, score, 1, 60);
    if (friend) {
      onFriendResult?.([score]);
      return;
    }
    if (!a.practice) {
      const savedResult = recordDaily("clicker", score, a.day);
      if (!savedResult.saved)
        setStatus(
          "Your result is visible, but device storage is unavailable. Download a result card to keep it.",
        );
      if (a.ticket)
        void request<{ accepted: boolean; result: { score: number } }>(
          "daily",
          {
            method: "POST",
            auth: true,
            body: {
              action: "finish",
              ticket: a.ticket,
              actions: state.current.actions,
            },
          },
        )
          .then((r) =>
            setStatus(
              r.accepted
                ? "Action journal replayed by the server."
                : "Your first completed sprint remains your online result.",
            ),
          )
          .catch(() =>
            setStatus(
              "Saved on this device. Online validation is unavailable.",
            ),
          );
      scheduleBackup();
    } else setStatus("Practice does not change your daily score or streak.");
  }
  const finishRef = useRef(finish);
  finishRef.current = finish;
  useEffect(() => {
    if (!attempt || result !== null) return;
    const timer = setInterval(() => {
      state.current = advanceSprint(
        state.current,
        Math.floor((Date.now() - attempt.startedAt) / 250),
      );
      render((n) => n + 1);
      if (state.current.step === 240) finishRef.current(attempt);
    }, 100);
    return () => clearInterval(timer);
  }, [attempt, result]);
  async function start() {
    setBusy(true);
    setStatus("");
    let ticket: string | undefined;
    const day = easternDay();
    if (!friend && (await ensureRegistered()))
      try {
        const r = await request<{ ticket: string }>("daily", {
          method: "POST",
          auth: true,
          body: { action: "start" },
        });
        ticket = r.ticket;
      } catch {
        /* Local play always works. */
      }
    const a = {
      id: crypto.randomUUID(),
      day,
      startedAt: Date.now(),
      ticket,
      actions: [],
      practice:
        !friend && !!dailySummary(loadDailyStore(), day).entry.games.clicker,
    };
    state.current = newSprint();
    setAttempt(a);
    setResult(null);
    setBusy(false);
    if (!friend && !saveCheckpoint("clicker", a))
      setStatus(
        "Browser storage is unavailable. Keep this tab open to finish.",
      );
    trackGameStart("clicker", friend ? "friend" : "daily", a.id);
  }
  function action(value: Omit<SprintAction, "step">) {
    if (!attempt || result !== null) return;
    const step = Math.floor((Date.now() - attempt.startedAt) / 250);
    const previous = state.current;
    state.current = actSprint(state.current, {
      ...value,
      step,
    } as SprintAction);
    const next = { ...attempt, actions: state.current.actions };
    if (!friend) saveCheckpoint("clicker", next);
    render((n) => n + 1);
    if (state.current.step === 240) finish(attempt);
    if (
      state.current.actions.length > previous.actions.length &&
      value.type !== "tap"
    ) {
      const props = { game: "clicker", mode: friend ? "friend" : "daily" };
      if (value.type === "generator") {
        if (previous.generators.every((n) => n === 0))
          track(
            "first_generator_purchased",
            props,
            "first-generator:" + attempt.id,
          );
        const id = (value as Extract<SprintAction, { type: "generator" }>).id;
        if (previous.generators[id] === 0)
          track("generator_type_unlocked", {
            ...props,
            generator: SPRINT_GENERATORS[id].id,
          });
      } else track("upgrade_purchased", props);
    }
  }
  const s = state.current;
  return (
    <main className="sprint-page platform-page page-enter">
      <div className="platform-heading">
        <div>
          <h1>{friend ? "Friend Testudo Sprint" : "Daily Testudo Sprint"}</h1>
          <p>Sixty seconds. Fresh start. Build a smarter offering empire.</p>
        </div>
        <span>
          <Timer size={20} />
          {remaining}s
        </span>
      </div>
      {!attempt ? (
        <section className="sprint-intro">
          <GameArtwork index={2} />
          <div>
            <h2>Everyone starts at zero.</h2>
            <p>
              Tap to get going, then spend offerings on generators and upgrades.
              Production continues until the 60-second clock ends.
            </p>
            <p>
              Your ordinary Clicker save, prestige, and collectibles never
              affect this challenge.
            </p>
            <p>
              One rewarded tap per 250 ms. Use the turtle button with touch,
              mouse, Space, or Enter.
            </p>
            <button
              className="primary"
              onClick={() => void start()}
              disabled={busy}
            >
              {busy
                ? "Preparing sprint…"
                : friend
                  ? "Start friend sprint"
                  : dailySummary().entry.games.clicker
                    ? "Practice today’s sprint"
                    : "Start 60-second sprint"}
            </button>
          </div>
        </section>
      ) : result !== null ? (
        <section className="sprint-result">
          <Turtle size={45} />
          <h2>Sprint complete.</h2>
          <div className="daily-total">
            <strong>{result.toLocaleString()}</strong>
            <span>/ 1,000</span>
          </div>
          <p>
            {(s.earned / 1000).toLocaleString(undefined, {
              maximumFractionDigits: 1,
            })}{" "}
            total offerings · {s.actions.filter((a) => a.type !== "tap").length}{" "}
            strategic purchases
          </p>
          <p>
            {attempt.practice
              ? "Practice result"
              : "First completed daily attempt"}
          </p>
          <div className="button-row">
            <button onClick={onDaily}>Daily challenge results</button>
            <button onClick={() => void start()}>Play again</button>
          </div>
          <SocialActions
            card={{
              title: "Testudo Sprint",
              subtitle: attempt.day,
              score: result.toLocaleString() + " / 1,000",
              lines: [
                `${(s.earned / 1000).toLocaleString()} total offerings`,
                "60 seconds · Identical starting conditions",
              ],
              url: location.origin + "/#daily",
            }}
            challenge={{
              version: 1,
              game: "clicker",
              mode: "classic",
              seed: friend?.seed || crypto.randomUUID(),
              hostScores: [result],
              createdAt: new Date().toISOString(),
              rulesVersion: 1,
            }}
          />
        </section>
      ) : (
        <div className="sprint-play">
          <section className="sprint-turtle">
            <GameArtwork index={2} />
            <div>
              <strong>
                {(s.balance / 1000).toLocaleString(undefined, {
                  maximumFractionDigits: 1,
                })}
              </strong>
              <span>offerings to spend</span>
              <p>
                <Zap size={17} />
                {(sprintCps(s) / 1000).toLocaleString()} per second ·{" "}
                {(s.earned / 1000).toLocaleString(undefined, {
                  maximumFractionDigits: 1,
                })}{" "}
                total generated
              </p>
            </div>
            <button
              className="primary sprint-tap"
              onClick={() => action({ type: "tap" })}
              aria-label="Offer to Testudo"
            >
              <Turtle size={32} />
              Offer to Testudo{" "}
              <small>+{s.upgrades.includes("nose") ? 3 : 1}</small>
            </button>
          </section>
          <section className="sprint-shop">
            <h2>Build your campus.</h2>
            {SPRINT_GENERATORS.map((g, i) => (
              <article key={g.id}>
                <div>
                  <h3>
                    {g.name}
                    <small>Owned: {s.generators[i]}</small>
                  </h3>
                  <p>
                    +
                    {(g.cps / 1000) *
                      (s.upgrades.includes("spirit") ? 1.75 : 1)}{" "}
                    offerings/sec
                  </p>
                  <small>
                    Payback: {(sprintPrice(s, i) / g.cps).toFixed(1)}s before
                    bonuses
                  </small>
                </div>
                <button
                  disabled={s.balance < sprintPrice(s, i)}
                  onClick={() =>
                    action({ type: "generator", id: i } as Omit<
                      SprintAction,
                      "step"
                    >)
                  }
                >
                  Buy · {sprintPrice(s, i) / 1000}
                </button>
              </article>
            ))}
            <h2>Pick your edge.</h2>
            {SPRINT_UPGRADES.map((u) => (
              <article key={u.id}>
                <div>
                  <h3>{u.name}</h3>
                  <p>{u.description}</p>
                </div>
                <button
                  disabled={s.upgrades.includes(u.id) || s.balance < u.cost}
                  onClick={() =>
                    action({ type: "upgrade", id: u.id } as Omit<
                      SprintAction,
                      "step"
                    >)
                  }
                >
                  {s.upgrades.includes(u.id)
                    ? "Purchased"
                    : `Buy · ${u.cost / 1000}`}
                </button>
              </article>
            ))}
          </section>
        </div>
      )}
      {status && (
        <p role="status" className="global-notice">
          {status}
        </p>
      )}
      <details className="sprint-rules">
        <summary>Published scoring and rules</summary>
        <p>
          Score = floor(1,000 × ln(1 + total offerings) ÷ ln(18,001)), capped at
          1,000. All purchases count toward total generated; spending does not
          reduce your score. Economy v1, 240 fixed quarter-second steps. No
          random events, permanent upgrades, or offline bonuses. The deadline
          continues if you switch games or close this page.
        </p>
      </details>
    </main>
  );
}
