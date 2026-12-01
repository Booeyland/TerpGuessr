import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Expand,
  MapPin,
  Timer,
  Flag,
} from "lucide-react";
import type { CampusLocation, Mode, Point, RoundResult } from "../types";
import { feedback, formatDistance, makeResult, modeInfo } from "../logic";
import Photo from "./Photo";
import CampusMap from "./CampusMap";
export default function Game({
  locations,
  mode,
  onFinish,
  onExit,
}: {
  locations: CampusLocation[];
  mode: Mode;
  onFinish: (r: RoundResult[]) => void;
  onExit: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [rounds, setRounds] = useState<RoundResult[]>([]);
  const [guess, setGuess] = useState<Point | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [remaining, setRemaining] = useState(15);
  const [mapOpen, setMapOpen] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [exitPrompt, setExitPrompt] = useState(false);
  const deadline = useRef(performance.now() + 15000);
  const committed = useRef(false);
  const current = locations[index];
  const total = rounds.reduce((a, r) => a + r.score, 0);
  const [ready, setReady] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const startedRound = useRef(-1);
  const result = rounds.at(-1);
  const revealResults = revealed && result ? [result] : undefined;
  useEffect(() => {
    setReady(false);
    const img = new Image();
    img.onload = () => setReady(true);
    img.onerror = () => setReady(true);
    img.src = current.image;
    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [current.image]);
  const submit = useCallback(() => {
    if (committed.current) return;
    committed.current = true;
    setRounds((r) => [...r, makeResult(current, guess)]);
    setRevealed(true);
    setMapOpen(true);
    setExpanded(false);
  }, [current, guess]);
  const submitRef = useRef(submit);
  submitRef.current = submit;
  useEffect(() => {
    if (mode !== "speed" || revealed || !ready) return;
    if (startedRound.current !== index) {
      if (!mapReady) return;
      startedRound.current = index;
      deadline.current = performance.now() + 15000;
      setRemaining(15);
    }
    const timer = setInterval(() => {
      const s = Math.max(
        0,
        Math.ceil((deadline.current - performance.now()) / 1000),
      );
      setRemaining(s);
      if (s === 0) submitRef.current();
    }, 100);
    return () => clearInterval(timer);
  }, [mode, revealed, ready, mapReady, index]);
  function next() {
    if (
      (mode !== "unlimited" && index === 4) ||
      index === locations.length - 1
    ) {
      onFinish(rounds);
      return;
    }
    setIndex((i) => i + 1);
    setGuess(null);
    setRevealed(false);
    committed.current = false;
    setRemaining(15);
  }
  useEffect(() => {
    const nextImage = locations[index + 1];
    if (nextImage) {
      const img = new Image();
      img.src = nextImage.image;
    }
  }, [locations, index]);
  return (
    <main className="game page-enter">
      <div className="game-hud">
        <div className="round-count">
          <small>{modeInfo[mode].label}</small>
          <strong>
            Round <span>{String(index + 1).padStart(2, "0")}</span>
            <i> / {mode === "unlimited" ? "∞" : "05"}</i>
          </strong>
        </div>
        <div className="progress-dots" aria-label={`Round ${index + 1}`}>
          {(mode === "unlimited" ? locations : locations.slice(0, 5)).map(
            (l, i) => (
              <span
                key={l.id}
                className={i < index ? "done" : i === index ? "active" : ""}
              />
            ),
          )}
        </div>
        {mode === "speed" && (
          <div
            className={`timer ${remaining <= 5 ? "urgent" : ""}`}
            role="timer"
            aria-label={`${remaining} seconds remaining`}
          >
            <Timer size={17} />
            {remaining}s
          </div>
        )}
        <div className="score-display">
          <small>TOTAL SCORE</small>
          <strong>
            {total.toLocaleString()}
            <i> pts</i>
          </strong>
        </div>
        <button
          className="icon-button"
          onClick={() => setExitPrompt(true)}
          aria-label="Leave game"
        >
          <Flag size={19} />
        </button>
      </div>
      <div className="play-stage">
        <Photo src={current.image} round={index + 1} />
        <div className="photo-hint">
          <span className="live-dot" />
          {revealed ? "LOCATION REVEALED" : "SOMEWHERE IN COLLEGE PARK"}
        </div>
        {revealed && result && (
          <section className="round-reveal" aria-live="polite">
            <div className="reveal-kicker">
              {result.score.toLocaleString()} <span>/ 5,000 POINTS</span>
            </div>
            <h2>{feedback(result.score)}</h2>
            <p>
              {current.name}{" "}
              <span>
                · {formatDistance(result.distance)}
                {result.distance !== null ? " away" : ""}
              </span>
            </p>
            <p className="location-description">{current.description}</p>
            <p className="camera-answer">
              Camera spot:{" "}
              {current.cameraDescription ||
                "The photographer’s recorded position."}
            </p>
            <p className="credits">
              Photo: {current.photographer} ·{" "}
              {current.licenseUrl ? (
                <a href={current.licenseUrl} target="_blank" rel="noreferrer">
                  {current.license}
                </a>
              ) : (
                current.license
              )}
              {current.sourceUrl && (
                <>
                  {" "}
                  ·{" "}
                  <a href={current.sourceUrl} target="_blank" rel="noreferrer">
                    Photo source
                  </a>
                </>
              )}{" "}
              · resized / cropped
              {" · "}
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${current.lat},${current.lng}`}
                target="_blank"
                rel="noreferrer"
              >
                Camera in Google Maps
              </a>
            </p>
            <button className="primary" onClick={next}>
              {mode === "unlimited"
                ? index === locations.length - 1
                  ? "View results"
                  : "Next location"
                : index === 4
                  ? "See my results"
                  : "Next round"}
              <ArrowRight size={18} />
            </button>
          </section>
        )}
        <aside
          className={`guess-panel ${expanded ? "expanded" : ""} ${mapOpen ? "open" : "collapsed"}`}
        >
          <div className="map-panel-header">
            <button
              onClick={() => setMapOpen((o) => !o)}
              aria-expanded={mapOpen}
            >
              <MapPin size={17} />
              {revealed
                ? "The reveal"
                : guess
                  ? "Pin placed. Feeling confident?"
                  : "Where was the camera?"}
              {mapOpen ? <ChevronDown size={17} /> : <ChevronUp size={17} />}
            </button>
            <button
              className="icon-button"
              onClick={() => {
                setExpanded((e) => !e);
                setMapOpen(true);
              }}
              aria-label={expanded ? "Shrink map" : "Expand map"}
            >
              <Expand size={16} />
            </button>
          </div>
          <div className="map-body">
            <CampusMap
              guess={guess}
              onPlace={revealed ? undefined : setGuess}
              results={revealResults}
              resizeKey={`${mapOpen}-${expanded}-${revealed}`}
              onReadyChange={setMapReady}
            />
          </div>
          {!revealed && mapOpen && (
            <div className="guess-action">
              <p>
                {guess
                  ? "Drag your pin to fine-tune your guess."
                  : "Pin where the photographer stood."}
              </p>
              <button
                className="primary"
                disabled={!guess || !ready || !mapReady}
                onClick={submit}
              >
                Lock in guess
                <ArrowRight size={19} />
              </button>
            </div>
          )}
          {revealed && mapOpen && (
            <div className="map-legend">
              <span>
                <i className="red-dot" />
                Your guess
              </span>
              <span>
                <i className="gold-dot" />
                Camera position
              </span>
            </div>
          )}
        </aside>
      </div>
      <div className="game-footer">
        <span>
          {revealed
            ? "A little closer to knowing every corner."
            : "Trust your campus instincts."}
        </span>
        {mode === "unlimited" && rounds.length > 0 && (
          <button className="text-button" onClick={() => onFinish(rounds)}>
            Finish & save score
            <ArrowRight size={15} />
          </button>
        )}
        <span>
          {mode === "unlimited"
            ? "No repeated locations · collection ends when explored"
            : "5 rounds · 25,000 possible points"}
        </span>
      </div>
      {exitPrompt && (
        <div className="modal-backdrop">
          <section
            className="modal small-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="exit-title"
          >
            <h2 id="exit-title">Leave this game?</h2>
            <p>
              {mode === "unlimited" && rounds.length
                ? "Your completed rounds can be saved."
                : "This game’s unfinished progress will be lost."}
            </p>
            <div className="button-row">
              <button onClick={() => setExitPrompt(false)}>Keep playing</button>
              <button
                className="primary"
                onClick={() =>
                  mode === "unlimited" && rounds.length
                    ? onFinish(rounds)
                    : onExit()
                }
              >
                {mode === "unlimited" && rounds.length
                  ? "Save & finish"
                  : "Leave game"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
