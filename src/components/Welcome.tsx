import { useState } from "react";
import { ArrowRight, KeyRound } from "lucide-react";
import { Brand } from "./Brand";
import { NAME_HINT, nameError } from "../platform/names";
import { createProfile, saveProfile } from "../platform/profile";
import {
  ApiError,
  applyBackup,
  registerPlayer,
  restorePlayer,
} from "../platform/api";

/** First-visit name prompt. The name is how a player shows up on leaderboards. */
export default function Welcome({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [code, setCode] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = nameError(name);
    if (problem) return setError(problem);
    setBusy(true);
    setError("");
    try {
      await registerPlayer(name);
      onDone();
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      if (status === 409 || status === 422) {
        setError((err as Error).message);
      } else {
        // Leaderboard unreachable: keep playing locally and register later.
        saveProfile(createProfile(name));
        onDone();
      }
    } finally {
      setBusy(false);
    }
  }

  async function restore(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await restorePlayer(code);
      applyBackup(data.save);
      saveProfile({
        version: 1,
        name: data.name,
        createdAt: new Date().toISOString(),
        playerId: data.playerId,
        token: data.token,
      });
      location.reload();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop welcome-backdrop">
      <section
        className="modal welcome-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-title"
      >
        <Brand />
        {!restoring ? (
          <form onSubmit={submit}>
            <h2 id="welcome-title">
              Welcome to campus. <span>What should we call you?</span>
            </h2>
            <p className="muted">
              Your name tracks your stats across TerpGuessr, Campus Detective,
              and Testudo Clicker, and it's how you'll appear on leaderboards.
              Use a nickname. No email or password needed.
            </p>
            <label htmlFor="player-name">Player name</label>
            <input
              id="player-name"
              autoFocus
              autoComplete="nickname"
              maxLength={20}
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-describedby="name-hint welcome-error"
              placeholder="e.g. NoseRubber99"
            />
            <small id="name-hint">{NAME_HINT}</small>
            {error && (
              <p className="alert" id="welcome-error" role="alert">
                {error}
              </p>
            )}
            <button
              className="primary"
              type="submit"
              disabled={busy || !name.trim()}
            >
              {busy ? "Saving…" : "Start playing"}
              <ArrowRight size={19} />
            </button>
            <button
              type="button"
              className="guest-play"
              onClick={() => {
                saveProfile(
                  createProfile("Guest" + crypto.randomUUID().slice(0, 8)),
                );
                onDone();
              }}
            >
              Play as a guest
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setRestoring(true);
                setError("");
              }}
            >
              <KeyRound size={14} /> Played before on another device? Use your
              player code
            </button>
          </form>
        ) : (
          <form onSubmit={restore}>
            <h2 id="welcome-title">
              Welcome back. <span>Paste your player code.</span>
            </h2>
            <p className="muted">
              Find it under Settings on the device you played on. Your name and
              your latest cloud backup of stats come with it.
            </p>
            <label htmlFor="player-code">Player code</label>
            <input
              id="player-code"
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
            />
            {error && (
              <p className="alert" role="alert">
                {error}
              </p>
            )}
            <button
              className="primary"
              type="submit"
              disabled={busy || !code.trim()}
            >
              {busy ? "Restoring…" : "Restore my profile"}
              <ArrowRight size={19} />
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setRestoring(false);
                setError("");
              }}
            >
              I'm new here
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
