import { Component, lazy, Suspense, useEffect, useRef, useState } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { ArrowUpRight, NotebookPen, Settings2, UserRound, X } from "lucide-react";
import { Brand } from "./components/Brand";
import Home from "./components/Home";
import Help from "./components/Help";
import GamesHub from "./components/GamesHub";
import Welcome from "./components/Welcome";
import { loadProfile, PROFILE_EVENT } from "./platform/profile";
import { ensureRegistered, submitTerpGuessr } from "./platform/api";
import { placeText } from "./platform/share";
import data from "./locations.json";
import type { CampusLocation, GameRecord, Mode, RoundResult } from "./types";
import { easternDay, selectLocations } from "./logic";
import { DATASET_REVISION } from "./locationRevision";
import {
  activeStreak,
  KEYS,
  loadDaily,
  loadLocations,
  loadStats,
  recordGame,
  writeJSON,
  readJSON,
} from "./storage";
const Game = lazy(() => import("./components/Game"));
const Results = lazy(() => import("./components/Results"));
const Stats = lazy(() => import("./components/Stats"));
const Admin = lazy(() => import("./components/Admin"));
const Detective = lazy(() => import("./detective/Detective"));
const DetectiveStats = lazy(() => import("./detective/DetectiveStats"));
const MysteryAdmin = lazy(() => import("./detective/MysteryAdmin"));
const Settings = lazy(() => import("./components/Settings"));
const Leaderboard = lazy(() => import("./components/Leaderboard"));
const Clicker = lazy(() => import("./clicker/Clicker"));
const ClickerStatsSection = lazy(() => import("./clicker/ClickerStatsSection"));
const starter = data as CampusLocation[];
type View =
  | "hub"
  | "home"
  | "game"
  | "results"
  | "stats"
  | "admin"
  | "detective"
  | "mysteries"
  | "settings"
  | "clicker"
  | "leaderboard";
const hashes: Partial<Record<View, string>> = {
  hub: "games",
  home: "terpguessr",
  detective: "detective",
  stats: "stats",
  admin: "admin",
  mysteries: "mysteries",
  settings: "settings",
  clicker: "clicker",
  leaderboard: "leaderboard",
};
function routeView(): View {
  const route = Object.entries(hashes).find(
    ([, hash]) => hash === location.hash.slice(1),
  )?.[0] as View | undefined;
  return route &&
    (!["admin", "mysteries"].includes(route) || import.meta.env.DEV)
    ? route
    : "hub";
}
class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: boolean }
> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("TerpGuessr failed to render", error, info);
  }
  render() {
    return this.state.error ? (
      <main className="empty-state">
        <h1>Something went off campus.</h1>
        <p>Your saved scores are still on this device.</p>
        <button className="primary" onClick={() => location.reload()}>
          Reload TerpGuessr
        </button>
      </main>
    ) : (
      this.props.children
    );
  }
}
function AppContent() {
  const [view, setView] = useState<View>(routeView);
  const [detectiveBusy, setDetectiveBusy] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() =>
    readJSON("campus-games:reduced-motion", false),
  );
  const [stats, setStats] = useState(loadStats);
  const [locations, setLocations] = useState(() => loadLocations(starter));
  const [day, setDay] = useState(easternDay);
  const [help, setHelp] = useState(false);
  const [notice, setNotice] = useState("");
  const [session, setSession] = useState<{
    id: string;
    mode: Mode;
    locations: CampusLocation[];
    day: string;
    practice: boolean;
  } | null>(null);
  const [record, setRecord] = useState<GameRecord | null>(null);
  const [isBest, setIsBest] = useState(false);
  const [pendingView, setPendingView] = useState<View | null>(null);
  const [profile, setProfile] = useState(loadProfile);
  const [ranked, setRanked] = useState("");
  const saved = useRef(new Set<string>());
  const previousFocus = useRef<HTMLElement | null>(null);
  const navigation = useRef<(next: View) => void>(() => {});
  navigation.current = navigate;
  useEffect(() => {
    const onHash = () => {
      if (location.hash !== "#main-content") navigation.current(routeView());
    };
    window.addEventListener("hashchange", onHash);
    return () => {
      window.removeEventListener("hashchange", onHash);
    };
  }, []);
  useEffect(() => {
    const sync = () => setProfile(loadProfile());
    window.addEventListener(PROFILE_EVENT, sync);
    window.addEventListener("storage", sync);
    // Join the leaderboards in the background if this profile is still local-only.
    void ensureRegistered();
    return () => {
      window.removeEventListener(PROFILE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  useEffect(() => {
    const t = setInterval(() => setDay(easternDay()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [view]);
  useEffect(() => {
    const focusHandler = (e: KeyboardEvent) => {
      const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"]');
      const dialog = dialogs[dialogs.length - 1];
      if (!dialog) return;
      if (e.key === "Tab") {
        const nodes = Array.from(
          dialog.querySelectorAll<HTMLElement>(
            'button:not([disabled]),input:not([disabled]),select,textarea,a[href],[tabindex="0"]',
          ),
        ).filter((n) => n.getClientRects().length);
        const first = nodes[0],
          last = nodes.at(-1);
        if (
          e.shiftKey &&
          (document.activeElement === first ||
            !dialog.contains(document.activeElement))
        ) {
          e.preventDefault();
          last?.focus();
        } else if (
          !e.shiftKey &&
          (document.activeElement === last ||
            !dialog.contains(document.activeElement))
        ) {
          e.preventDefault();
          first?.focus();
        }
      }
      if (e.key === "Escape") {
        const close = dialog.querySelector<HTMLButtonElement>(
          '[aria-label^="Close"]',
        );
        close?.click();
      }
    };
    document.addEventListener("keydown", focusHandler);
    const observer = new MutationObserver(() => {
      const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"]');
      const dialog = dialogs[dialogs.length - 1];
      if (dialog && !dialog.contains(document.activeElement)) {
        previousFocus.current = document.activeElement as HTMLElement;
        dialog.querySelector<HTMLElement>("button,input,select")?.focus();
      } else if (!dialog && previousFocus.current) {
        previousFocus.current.focus();
        previousFocus.current = null;
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      document.removeEventListener("keydown", focusHandler);
      observer.disconnect();
    };
  }, []);
  function navigate(next: View) {
    if (view === "game" || detectiveBusy) {
      setPendingView(next);
      history.replaceState(null, "", "#" + (hashes[view] || "terpguessr"));
      return;
    }
    commitNavigation(next);
    setNotice("");
  }
  function commitNavigation(next: View) {
    setView(next);
    setDetectiveBusy(false);
    const hash = "#" + (hashes[next] || "terpguessr");
    if (location.hash !== hash) history.pushState(null, "", hash);
  }
  function start(mode: Mode) {
    const nowDay = easternDay();
    let picked: CampusLocation[];
    if (mode === "daily") {
      picked =
        loadDaily(nowDay)?.locations ||
        selectLocations(starter, "daily", nowDay);
      if (
        !writeJSON(KEYS.daily, { version: 1, day: nowDay, locations: picked })
      )
        setNotice("Daily snapshot could not be saved. Check browser storage.");
    } else picked = selectLocations(locations, mode, nowDay);
    if (picked.length < (mode === "unlimited" ? 1 : 5)) {
      setNotice(
        `This mode needs ${mode === "unlimited" ? "one" : "five"} enabled ${mode === "hard" ? "hard " : ""}locations. Add or enable photos in the location editor.`,
      );
      return;
    }
    setSession({
      id: crypto.randomUUID(),
      mode,
      locations: picked,
      day: nowDay,
      practice:
        mode === "daily" &&
        stats.games.some((g) => g.mode === "daily" && g.day === nowDay),
    });
    setView("game");
  }
  function finish(rounds: RoundResult[]) {
    if (!session || !rounds.length || saved.current.has(session.id)) return;
    saved.current.add(session.id);
    const game: GameRecord = {
      id: session.id,
      mode: session.mode,
      date: new Date().toISOString(),
      day: session.day,
      score: rounds.reduce((a, r) => a + r.score, 0),
      rounds,
    };
    setIsBest(
      !session.practice &&
        session.mode !== "unlimited" &&
        game.score > stats.best,
    );
    setRecord(game);
    setRanked("");
    if (!session.practice) {
      if (game.mode !== "unlimited")
        void submitTerpGuessr(game)
          .then((r) => {
            if (!r) return;
            setRanked(
              r.accepted
                ? `Leaderboard: ${r.score?.toLocaleString()} points${r.rank ? ` · ${placeText({ rank: r.rank, players: r.players ?? null })} ${game.mode === "daily" ? "today" : "all-time"}` : ""}.`
                : r.reason || "",
            );
          })
          .catch(() => setRanked(""));
      const next = recordGame(stats, game);
      const ok = writeJSON(KEYS.stats, next);
      setStats(next);
      if (!ok)
        setNotice(
          "Your result is shown, but browser storage is unavailable. Share your score to keep a copy.",
        );
    }
    setView("results");
  }
  function saveLocations(next: CampusLocation[]) {
    if (!writeJSON(KEYS.locations, next)) return false;
    writeJSON(KEYS.collectionRevision, DATASET_REVISION);
    setLocations(next);
    return true;
  }
  return (
    <div
      className={`app-shell view-${view}${reducedMotion ? " reduced-motion" : ""}`}
    >
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <header className="site-header">
        <button
          className="brand-button"
          aria-label="Campus games home"
          onClick={() => navigate("hub")}
        >
          <Brand />
        </button>
        <nav aria-label="Main navigation">
          <button
            className={
              ["hub", "home", "game", "results", "detective", "clicker"].includes(view)
                ? "active"
                : ""
            }
            onClick={() => navigate("hub")}
          >
            Games
          </button>
          <button
            className={view === "stats" ? "active" : ""}
            onClick={() => navigate("stats")}
          >
            My stats
          </button>
          <button
            className={view === "leaderboard" ? "active" : ""}
            onClick={() => navigate("leaderboard")}
          >
            Leaderboard
          </button>
          <button onClick={() => setHelp(true)}>How to play</button>
        </nav>
        {profile && (
          <button
            className="player-chip"
            onClick={() => navigate("settings")}
            aria-label={`Signed in as ${profile.name}. Open profile settings`}
          >
            <UserRound size={15} />
            <span>{profile.name}</span>
          </button>
        )}
        {import.meta.env.DEV && (
          <button
            className="admin-link"
            aria-label="Manage campus locations"
            title="Manage campus locations"
            onClick={() => navigate("admin")}
          >
            <NotebookPen size={19} />
          </button>
        )}
        <button
          className="icon-button shared-settings"
          aria-label="Game settings"
          onClick={() => navigate("settings")}
        >
          <Settings2 size={19} />
        </button>
      </header>
      {notice && (
        <div className="global-notice" role="status">
          {notice}
          <button
            aria-label="Dismiss notification"
            onClick={() => setNotice("")}
          >
            <X size={15} />
          </button>
        </div>
      )}
      <div id="main-content" tabIndex={-1}>
        <Suspense
          fallback={
            <div className="screen-loading">
              <span className="spinner" />
              Loading your campus…
            </div>
          }
        >
          {view === "hub" && (
            <GamesHub
              stats={stats}
              day={day}
              onTerpGuessr={() => navigate("home")}
              onDetective={() => navigate("detective")}
              onClicker={() => navigate("clicker")}
              onLeaderboard={() => navigate("leaderboard")}
              profile={profile}
            />
          )}
          {view === "detective" && (
            <Detective
              locations={locations}
              onBusy={setDetectiveBusy}
              onStats={() => navigate("stats")}
            />
          )}
          {view === "settings" && <Settings onMotion={setReducedMotion} />}
          {view === "leaderboard" && <Leaderboard />}
          {view === "clicker" && <Clicker reducedMotion={reducedMotion} />}
          {import.meta.env.DEV && ["admin", "mysteries"].includes(view) && (
            <div className="editor-tabs" aria-label="Collection editors">
              <button
                className={view === "admin" ? "selected" : ""}
                onClick={() => navigate("admin")}
              >
                Photo locations
              </button>
              <button
                className={view === "mysteries" ? "selected" : ""}
                onClick={() => navigate("mysteries")}
              >
                Detective mysteries
              </button>
            </div>
          )}
          {import.meta.env.DEV && view === "mysteries" && (
            <MysteryAdmin locations={locations} />
          )}
          {view === "home" && (
            <Home
              stats={stats}
              day={day}
              onPlay={start}
              onStats={() => navigate("stats")}
              onHelp={() => setHelp(true)}
            />
          )}
          {view === "game" && session && (
            <Game
              key={session.id}
              locations={session.locations}
              mode={session.mode}
              onFinish={finish}
              onExit={() => setView("home")}
            />
          )}
          {view === "results" && record && session && (
            <Results
              game={record}
              isBest={isBest}
              practice={session.practice}
              leaderboardNote={ranked}
              streak={activeStreak(stats, record.day)}
              onPlay={() => start(session.mode)}
              onHome={() => setView("home")}
            />
          )}
          {view === "stats" && (
            <>
              <Stats stats={stats} day={day} />
              <DetectiveStats terpStats={stats} day={day} />
              <ClickerStatsSection onPlay={() => navigate("clicker")} />
            </>
          )}
          {import.meta.env.DEV && view === "admin" && (
            <Admin
              locations={locations}
              onSave={saveLocations}
              onReset={() => {
                if (saveLocations(starter))
                  setNotice("Starter collection restored.");
                else
                  setNotice(
                    "Could not restore the starter set: browser storage is unavailable.",
                  );
              }}
            />
          )}
        </Suspense>
      </div>
      {view !== "game" && (
        <footer className="site-footer">
          <span>
            <i className="maryland-mark" />
            Made for Terps. Not affiliated with the University of Maryland.
          </span>
          {import.meta.env.DEV && (
            <button onClick={() => navigate("admin")}>
              Add your corner of campus
              <ArrowUpRight size={14} />
            </button>
          )}
        </footer>
      )}
      {help &&
        (["home", "game", "results", "admin"].includes(view) ? (
          <Help onClose={() => setHelp(false)} />
        ) : (
          <div className="modal-backdrop">
            <section
              className="modal small-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="campus-help"
            >
              <button
                className="modal-close icon-button"
                aria-label="Close game instructions"
                onClick={() => setHelp(false)}
              >
                <X />
              </button>
              <h2 id="campus-help">Three ways to know campus.</h2>
              <p>
                <strong>TerpGuessr:</strong> Explore a campus photo and pin
                where the camera stood. Closer guesses earn more points.
              </p>
              <p>
                <strong>Campus Detective:</strong> Solve a location from five
                clues. Start with one; each new clue lowers the available score
                by 1,000. A wrong answer reveals the next clue. A wrong answer
                on clue five closes the case for zero points.
              </p>
              <p>
                <strong>Testudo Clicker:</strong> Rub Testudo&apos;s nose to earn
                offerings, spend them on generators and upgrades, catch Golden
                Testudos, and graduate for permanent Alumni Points. Progress
                keeps growing while you&apos;re away.
              </p>
              <p>
                Classic, Hard, and Speed have five cases (25,000 points). Daily
                has one shared case (5,000 points), refreshed at midnight
                Eastern. Daily replays are practice. Unlimited lets you finish
                and save whenever you like.
              </p>
              <button className="primary" onClick={() => setHelp(false)}>
                Got it
              </button>
            </section>
          </div>
        ))}
      {!profile && <Welcome onDone={() => setProfile(loadProfile())} />}
      {pendingView && (
        <div className="modal-backdrop">
          <section
            className="modal small-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="nav-title"
          >
            <h2 id="nav-title">Leave your current game?</h2>
            <p>Your unfinished progress will be lost.</p>
            <div className="button-row">
              <button onClick={() => setPendingView(null)}>Keep playing</button>
              <button
                className="primary"
                onClick={() => {
                  commitNavigation(pendingView);
                  setPendingView(null);
                }}
              >
                Leave game
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
