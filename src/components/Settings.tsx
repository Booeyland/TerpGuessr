import { useState } from "react";
import { Cloud, Copy, Eye, EyeOff, Pencil } from "lucide-react";
import { readJSON, writeJSON } from "../storage";
import { loadProfile, playerCode, saveProfile } from "../platform/profile";
import { NAME_HINT, nameError, cleanName } from "../platform/names";
import {
  ApiError,
  ensureRegistered,
  pushBackup,
  renamePlayer,
} from "../platform/api";
import { analyticsConsent, setAnalyticsConsent } from "../platform/analytics";

function ProfileSettings() {
  const [profile, setProfile] = useState(loadProfile);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(profile?.name || "");
  const [showCode, setShowCode] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const code = profile ? playerCode(profile) : null;

  async function rename(e: React.FormEvent) {
    e.preventDefault();
    const problem = nameError(name);
    if (problem) return setStatus(problem);
    setBusy(true);
    try {
      if (profile?.playerId) await renamePlayer(name);
      else if (profile) saveProfile({ ...profile, name: cleanName(name) });
      setProfile(loadProfile());
      setEditing(false);
      setStatus("Name updated.");
    } catch (err) {
      setStatus((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function backup() {
    setBusy(true);
    try {
      const registered = await ensureRegistered();
      if (!registered)
        throw new ApiError(
          503,
          "The leaderboard service isn't reachable right now.",
        );
      setProfile(registered);
      await pushBackup();
      setStatus(
        "Backed up. Use your player code to restore on another device.",
      );
    } catch (err) {
      setStatus((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!profile) return null;
  return (
    <section className="settings-card" aria-labelledby="profile-heading">
      <h2 id="profile-heading">Your player profile</h2>
      {!editing ? (
        <p className="profile-line">
          Playing as <strong>{profile.name}</strong>
          <button className="text-button" onClick={() => setEditing(true)}>
            <Pencil size={13} /> Change name
          </button>
        </p>
      ) : (
        <form className="rename-form" onSubmit={rename}>
          <label htmlFor="rename">New player name</label>
          <input
            id="rename"
            value={name}
            maxLength={20}
            onChange={(e) => setName(e.target.value)}
          />
          <small>{NAME_HINT}</small>
          <div className="button-row left">
            <button type="button" onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button className="primary" disabled={busy}>
              Save name
            </button>
          </div>
        </form>
      )}
      <h3>Player code</h3>
      {code ? (
        <>
          <p className="muted">
            Your player code works like a password for your profile. Use it to
            restore your name and stats on a new device or after clearing your
            browser. Keep it private.
          </p>
          <div className="code-row">
            <code data-testid="player-code">
              {showCode ? code : "•".repeat(24)}
            </code>
            <button
              className="icon-button"
              aria-label={showCode ? "Hide player code" : "Show player code"}
              onClick={() => setShowCode(!showCode)}
            >
              {showCode ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
            <button
              className="icon-button"
              aria-label="Copy player code"
              onClick={() =>
                navigator.clipboard
                  .writeText(code)
                  .then(() => setStatus("Player code copied."))
                  .catch(() => setShowCode(true))
              }
            >
              <Copy size={17} />
            </button>
          </div>
        </>
      ) : (
        <p className="muted">
          Your profile is saved on this device. It joins the leaderboards
          automatically when the service is reachable.
        </p>
      )}
      <button onClick={backup} disabled={busy}>
        <Cloud size={16} /> Back up my stats now
      </button>
      <p className="muted">
        Stats back up automatically after each game. Backups include your
        scores, streaks, achievements, and Testudo Clicker save, not custom
        photo or mystery collections.
      </p>
      {status && (
        <p role="status" className="settings-status">
          {status}
        </p>
      )}
    </section>
  );
}

export default function Settings({
  onMotion,
}: {
  onMotion: (reduce: boolean) => void;
}) {
  const [reduced, setReduced] = useState(() =>
    readJSON("campus-games:reduced-motion", false),
  );
  const [notice, setNotice] = useState("");
  const [consent, setConsent] = useState(analyticsConsent);
  return (
    <main className="settings-page page-enter">
      <h1>Make yourself at home.</h1>
      <p className="muted">
        Settings apply across TerpGuessr, Campus Detective, and Testudo Clicker.
      </p>
      <ProfileSettings />
      <section className="settings-card" aria-labelledby="motion-heading">
        <h2 id="motion-heading">Motion</h2>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={reduced}
            onChange={(e) => {
              const value = e.target.checked;
              setReduced(value);
              onMotion(value);
              if (!writeJSON("campus-games:reduced-motion", value))
                setNotice(
                  "This preference applies now, but browser storage is unavailable.",
                );
            }}
          />
          Reduce animations
        </label>
      </section>
      <p className="muted">
        Scores, daily streaks, and collections are saved in this browser, so
        they're still here when you come back. Export your photo and mystery
        collections from the local editors to make a backup.
      </p>
      <section className="settings-card">
        <h2>Optional analytics</h2>
        <p className="muted">
          Help us understand which games work well. No session recordings or
          player names are sent. You can play with analytics turned off.
        </p>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={consent === "accepted"}
            onChange={(e) => {
              const value = e.target.checked ? "accepted" : "declined";
              setAnalyticsConsent(value);
              setConsent(value);
            }}
          />
          Allow optional usage analytics
        </label>
        <a href="#privacy">Read the privacy policy</a>
      </section>
      {notice && <p role="status">{notice}</p>}
    </main>
  );
}
