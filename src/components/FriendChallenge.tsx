import { useEffect, useState } from "react";
import { gameById } from "../platform/config";
import {
  decodeChallenge,
  type FriendChallenge as Challenge,
  friendUrl,
} from "../platform/challenges";
import { trackChallenge } from "../platform/analytics";
import { shareOrCopy } from "../platform/share";
export function FriendComparison({
  challenge,
  scores,
  onRematch,
}: {
  challenge: Challenge;
  scores: number[];
  onRematch: () => void;
}) {
  const original = challenge.hostScores.reduce((a, b) => a + b, 0),
    you = scores.reduce((a, b) => a + b, 0);
  const [status, setStatus] = useState("");
  return (
    <section className="friend-comparison">
      <h2>
        {you === original
          ? "A campus tie."
          : you > original
            ? "You take this one."
            : "A rematch is calling."}
      </h2>
      <p>
        Original player: {original.toLocaleString()} · You:{" "}
        {you.toLocaleString()} · Difference:{" "}
        {Math.abs(you - original).toLocaleString()}
      </p>
      <p className="muted">
        Both scores are locally reported. This friendly match is not a verified
        leaderboard competition.
      </p>
      <table>
        <thead>
          <tr>
            <th>Round</th>
            <th>Original player</th>
            <th>You</th>
          </tr>
        </thead>
        <tbody>
          {scores.map((s, i) => (
            <tr key={i}>
              <td>{i + 1}</td>
              <td>{challenge.hostScores[i]?.toLocaleString() ?? "—"}</td>
              <td>{s.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="button-row">
        <button onClick={onRematch}>Rematch</button>
        <button
          onClick={async () => {
            const text = `${gameById(challenge.game).name} friend challenge\nOriginal: ${original}\nMe: ${you}\nDifference: ${Math.abs(you - original)}\nReported scores · Can you beat us?\n${friendUrl(challenge)}`;
            const r = await shareOrCopy("Campus rematch", text);
            setStatus(
              r === "copied" ? "Results copied." : r === "failed" ? text : "",
            );
          }}
        >
          Share match results
        </button>
      </div>
      {status && <p role="status">{status}</p>}
    </section>
  );
}
export default function FriendChallenge({
  challenge,
  onPlay,
}: {
  challenge: Challenge | null;
  onPlay: (c: Challenge) => void;
}) {
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (challenge) trackChallenge("friend_challenge_opened", challenge);
  }, [challenge]);
  return (
    <main className="friend-page platform-page">
      <h1>Your friend left a challenge.</h1>
      {challenge ? (
        <>
          <h2>{gameById(challenge.game).name}</h2>
          <p>
            Same content. Same order. Same rules.{" "}
            {challenge.game === "clicker"
              ? "A fresh 60-second sprint."
              : `Five ${challenge.game === "terpguessr" ? "photos" : "mysteries"} in ${challenge.mode} mode.`}
          </p>
          <p>
            Score to beat:{" "}
            <strong>
              {challenge.hostScores.reduce((a, b) => a + b, 0).toLocaleString()}
            </strong>
          </p>
          <p className="muted">
            The original score is reported by your friend and can be edited.
            This is a friendly comparison, not a verified competition. No
            answers are included in the link.
          </p>
          <button className="primary" onClick={() => onPlay(challenge)}>
            Accept friend challenge
          </button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            try {
              const hash = new URL(link).hash;
              const token = hash.match(/^#challenge=([A-Za-z0-9_-]+)$/)?.[1];
              if (!token)
                throw Error("Paste a complete friend challenge link.");
              onPlay(decodeChallenge(token));
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          <label>
            Friend challenge link
            <input
              required
              type="url"
              value={link}
              onChange={(e) => setLink(e.target.value)}
            />
          </label>
          <button className="primary">Open challenge</button>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
    </main>
  );
}
