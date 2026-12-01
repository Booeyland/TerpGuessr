import { useId, useState } from "react";
import { Download, Link as LinkIcon } from "lucide-react";
import {
  downloadResultImage,
  type CardFormat,
  type ResultCard,
} from "../platform/social";
import { friendUrl, type FriendChallenge } from "../platform/challenges";
import { shareOrCopy } from "../platform/share";
import { trackChallenge } from "../platform/analytics";
export default function SocialActions({
  card,
  challenge,
}: {
  card: ResultCard;
  challenge?: FriendChallenge | null;
}) {
  const [format, setFormat] = useState<CardFormat>("square");
  const [status, setStatus] = useState("");
  const [fallback, setFallback] = useState("");
  const formatId = useId();
  return (
    <section
      className="social-actions"
      aria-label="Share card and friend challenge"
    >
      <div className="social-format">
        <label htmlFor={formatId}>Image format</label>
        <select
          id={formatId}
          value={format}
          onChange={(e) => setFormat(e.target.value as CardFormat)}
        >
          <option value="square">Square · 1080 × 1080</option>
          <option value="story">Story · 1080 × 1920</option>
          <option value="landscape">Group chat · 1200 × 630</option>
        </select>
      </div>
      <button
        onClick={async () => {
          try {
            await downloadResultImage(card, format);
            setStatus("Result card downloaded.");
          } catch (e) {
            setStatus((e as Error).message);
          }
        }}
      >
        <Download size={17} />
        Download result card
      </button>
      {challenge && (
        <button
          onClick={async () => {
            const url = friendUrl(challenge);
            trackChallenge("friend_challenge_created", challenge);
            const result = await shareOrCopy("Can you beat my score?", url);
            setStatus(
              result === "copied"
                ? "Friend challenge link copied."
                : result === "shared"
                  ? "Friend challenge shared."
                  : "",
            );
            if (result === "failed") setFallback(url);
          }}
        >
          <LinkIcon size={17} />
          Challenge a friend
        </button>
      )}
      {status && <p role="status">{status}</p>}
      {fallback && (
        <label className="manual-share">
          Copy challenge link
          <textarea
            readOnly
            value={fallback}
            onFocus={(e) => e.target.select()}
          />
        </label>
      )}
    </section>
  );
}
