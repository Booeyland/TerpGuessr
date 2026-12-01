import { Component, lazy, Suspense, useEffect, useRef, useState } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { Menu, NotebookPen, X } from "lucide-react";
import { Brand } from "./components/Brand";
import GamesHub from "./components/GamesHub";
import Welcome from "./components/Welcome";
import Home from "./components/Home";
import Help from "./components/Help";
import { useDialogFocus } from "./components/DialogFocus";
import AnalyticsConsent from "./components/AnalyticsConsent";
import ReferralNotice from "./components/ReferralNotice";
import { loadProfile, PROFILE_EVENT } from "./platform/profile";
import { ensureRegistered, submitTerpGuessr } from "./platform/api";
import { PLATFORM, type GameId } from "./platform/config";
import { track, trackGameEnd, trackGameStart } from "./platform/analytics";
import { recordDaily, loadDailyStore, entryFor } from "./platform/daily";
import {
  clearCheckpoint,
  readCheckpoint,
  saveCheckpoint,
} from "./platform/checkpoints";
import {
  challengeRandom,
  friendFromLocation,
  saveFriendResult,
  type FriendChallenge as Challenge,
} from "./platform/challenges";
import { watchReferrals } from "./platform/referrals";
import { placeText } from "./platform/share";
import type { PhotoProgress } from "./components/Game";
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
import data from "./locations.json";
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
const DailyPage = lazy(() => import("./components/DailyPage"));
const DailyClicker = lazy(() => import("./components/DailyClicker"));
const Privacy = lazy(() => import("./components/Privacy"));
const PlatformAchievements = lazy(
  () => import("./components/PlatformAchievements"),
);
const PlayerCommunity = lazy(() => import("./components/PlayerCommunity"));
const FriendChallenge = lazy(() => import("./components/FriendChallenge"));
const FriendComparison = lazy(() =>
  import("./components/FriendChallenge").then((m) => ({
    default: m.FriendComparison,
  })),
);
const AnalyticsAdmin = lazy(() => import("./components/AnalyticsAdmin"));
const starter = data as CampusLocation[];
type View =
  | "hub"
  | "catalog"
  | "home"
  | "game"
  | "results"
  | "stats"
  | "admin"
  | "detective"
  | "mysteries"
  | "settings"
  | "clicker"
  | "leaderboard"
  | "daily"
  | "sprint"
  | "privacy"
  | "achievements"
  | "friend"
  | "analytics-admin";
const hashes: Partial<Record<View, string>> = {
  hub: "home",
  catalog: "games",
  home: "terpguessr",
  game: "terpguessr",
  results: "terpguessr",
  stats: "profile",
  admin: "admin",
  detective: "detective",
  mysteries: "mysteries",
  settings: "settings",
  clicker: "clicker",
  leaderboard: "leaderboards",
  daily: "daily",
  sprint: "clicker-daily",
  privacy: "privacy",
  achievements: "achievements",
  friend: "challenge",
  "analytics-admin": "analytics-admin",
};
function routeView(): View {
  const hash = location.hash.slice(1);
  if (hash.startsWith("challenge=")) return "friend";
  if (hash === "stats") return "stats";
  if (hash === "leaderboard") return "leaderboard";
  const found = Object.entries(hashes).find(([, h]) => h === hash)?.[0] as
    View | undefined;
  return found &&
    (!["admin", "mysteries"].includes(found) || import.meta.env.DEV)
    ? found
    : "hub";
}
function initialFriend() {
  try {
    return friendFromLocation();
  } catch {
    return null;
  }
}
interface PhotoSession {
  id: string;
  mode: Mode;
  locations: CampusLocation[];
  day: string;
  practice: boolean;
  seed: string;
  startedAt: number;
  challenge?: Challenge;
}
interface PhotoCheckpoint {
  session: PhotoSession;
  progress?: PhotoProgress;
}
function photoCheckpoint() {
  const p = readCheckpoint<PhotoCheckpoint>("terpguessr");
  return p?.session?.id &&
    Array.isArray(p.session.locations) &&
    p.session.locations.length &&
    ["classic", "daily", "speed", "hard", "unlimited"].includes(p.session.mode)
    ? p
    : null;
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
    console.error("Arcade render error", error, info);
  }
  render() {
    return this.state.error ? (
      <main className="empty-state">
        <h1>Something went off campus.</h1>
        <p>Your saved scores are still on this device.</p>
        <button className="primary" onClick={() => location.reload()}>
          Reload {PLATFORM.name}
        </button>
      </main>
    ) : (
      this.props.children
    );
  }
}
function AppContent() {
  useDialogFocus();
  const [view, setView] = useState<View>(routeView);
  const [stats, setStats] = useState(loadStats);
  const [locations, setLocations] = useState(() => loadLocations(starter));
  const [profile, setProfile] = useState(loadProfile);
  const [day, setDay] = useState(easternDay);
  const [reducedMotion, setReducedMotion] = useState(() =>
    readJSON("campus-games:reduced-motion", false),
  );
  const [menu, setMenu] = useState(false);
  const [help, setHelp] = useState(false);
  const [notice, setNotice] = useState("");
  const [boot] = useState(photoCheckpoint);
  const [session, setSession] = useState<PhotoSession | null>(
    boot?.session || null,
  );
  const [record, setRecord] = useState<GameRecord | null>(null);
  const [isBest, setIsBest] = useState(false);
  const [ranked, setRanked] = useState("");
  const [detectiveLoaded, setDetectiveLoaded] = useState(
    () => view === "detective" || !!readCheckpoint("detective"),
  );
  const [sprintLoaded, setSprintLoaded] = useState(() => view === "sprint");
  const [detectiveLaunch, setDetectiveLaunch] = useState<
    { id: string; mode: Mode; challenge?: Challenge } | undefined
  >();
  const [challenge, setChallenge] = useState<Challenge | null>(initialFriend);
  const [sprintFriend, setSprintFriend] = useState<Challenge | undefined>();
  const [friendScores, setFriendScores] = useState<number[] | null>(null);
  const saved = useRef(new Set<string>());
  const navigateRef = useRef<(v: View) => void>(() => {});
  navigateRef.current = navigate;
  useEffect(() => {
    const sync = () => {
      setProfile(loadProfile());
      setStats(loadStats());
    };
    const hash = () => {
      if (location.hash === "#main-content") return;
      if (location.hash.startsWith("#challenge=")) {
        setChallenge(initialFriend());
        setFriendScores(null);
      }
      navigateRef.current(routeView());
    };
    window.addEventListener(PROFILE_EVENT, sync);
    window.addEventListener("storage", sync);
    window.addEventListener("hashchange", hash);
    void ensureRegistered();
    const unwatch = watchReferrals();
    return () => {
      window.removeEventListener(PROFILE_EVENT, sync);
      window.removeEventListener("storage", sync);
      window.removeEventListener("hashchange", hash);
      unwatch();
    };
  }, []);
  useEffect(() => {
    const timer = setInterval(() => setDay(easternDay()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (view === "detective") setDetectiveLoaded(true);
    if (view === "sprint") setSprintLoaded(true);
    const title =
      view === "home" || view === "game" || view === "results"
        ? "TerpGuessr"
        : view === "detective"
          ? "Campus Detective"
          : view === "clicker"
            ? "Testudo Clicker"
            : view === "daily"
              ? "Daily Terp Challenge"
              : view === "sprint"
                ? "Testudo Sprint"
                : view === "stats"
                  ? "Your profile"
                  : view === "leaderboard"
                    ? "Leaderboards"
                    : view === "achievements"
                      ? "Achievements"
                      : PLATFORM.name;
    document.title =
      title === PLATFORM.name
        ? `${PLATFORM.name} — Your campus. Your arcade.`
        : `${title} · ${PLATFORM.name}`;
    window.scrollTo({ top: 0, behavior: "instant" });
    if (view === "hub")
      track("homepage_viewed", {}, "homepage:" + location.pathname);
    if (view === "leaderboard") track("daily_leaderboard_viewed");
    if (view === "game" || view === "detective")
      setTimeout(() => window.dispatchEvent(new Event("resize")), 50);
  }, [view]);
  function navigate(next: View) {
    setView(next);
    setMenu(false);
    setStats(loadStats());
    const hash =
      next === "friend" && location.hash.startsWith("#challenge=")
        ? location.hash
        : "#" + hashes[next];
    if (location.hash !== hash) history.pushState(null, "", hash);
    track("navigation_clicked", { source: next });
  }
  function start(mode: Mode, friend?: Challenge) {
    if (session) track("game_restarted", { game: "terpguessr", mode });
    const nowDay = easternDay();
    const seed = friend?.seed || crypto.randomUUID();
    const picked =
      mode === "daily"
        ? loadDaily(nowDay)?.locations ||
          selectLocations(starter, "daily", nowDay)
        : selectLocations(
            friend ? starter : locations,
            mode,
            nowDay,
            challengeRandom(seed),
          );
    if (picked.length < (mode === "unlimited" ? 1 : 5)) {
      setNotice("This mode needs more enabled campus locations.");
      return;
    }
    if (mode === "daily")
      writeJSON(KEYS.daily, { version: 1, day: nowDay, locations: picked });
    if (session && !saved.current.has(session.id))
      track(
        "game_abandoned",
        { game: "terpguessr", mode: session.mode, reason: "restarted" },
        "abandon:" + session.id,
      );
    const current: PhotoSession = {
      id: crypto.randomUUID(),
      mode,
      day: nowDay,
      locations: picked,
      seed,
      startedAt: Date.now(),
      practice:
        mode === "daily" &&
        !!entryFor(loadDailyStore(), nowDay).games.terpguessr,
      ...(friend ? { challenge: friend } : {}),
    };
    setSession(current);
    setRecord(null);
    setRanked("");
    if (!saveCheckpoint("terpguessr", { session: current }))
      setNotice("Your game is open, but device storage is unavailable.");
    trackGameStart("terpguessr", friend ? "friend" : mode, current.id);
    navigate("game");
  }
  function finish(rounds: RoundResult[]) {
    if (!session || !rounds.length || saved.current.has(session.id)) return;
    saved.current.add(session.id);
    clearCheckpoint("terpguessr");
    const game: GameRecord = {
      id: session.id,
      mode: session.mode,
      date: new Date().toISOString(),
      day: session.day,
      score: rounds.reduce((s, r) => s + r.score, 0),
      rounds,
    };
    const latest = loadStats();
    const practice =
      session.practice ||
      (game.mode === "daily" &&
        !!entryFor(loadDailyStore(), game.day).games.terpguessr);
    if (practice && !session.practice)
      setSession({ ...session, practice: true });
    setIsBest(
      !practice && session.mode !== "unlimited" && game.score > latest.best,
    );
    setRecord(game);
    setRanked("");
    if (!practice) {
      if (game.mode === "daily")
        recordDaily("terpguessr", game.score, game.day);
      const next = recordGame(latest, game);
      if (!writeJSON(KEYS.stats, next))
        setNotice(
          "Result shown; browser storage is unavailable. Share or download a copy.",
        );
      setStats(next);
      for (const achievement of next.achievements.filter(
        (a) => !latest.achievements.includes(a),
      ))
        track("achievement_unlocked", { game: "terpguessr", achievement });
      if (game.score > latest.best)
        track("personal_best_achieved", {
          game: "terpguessr",
          score: game.score,
        });
      void submitTerpGuessr(game)
        .then((r) => {
          if (r)
            setRanked(
              r.accepted
                ? `Server-calculated score: ${r.score?.toLocaleString()}${r.rank ? " · " + placeText({ rank: r.rank, players: r.players ?? null }) : ""}.`
                : r.reason || "",
            );
        })
        .catch(() => {});
    }
    trackGameEnd(
      "terpguessr",
      session.challenge ? "friend" : game.mode,
      game.id,
      game.score,
      rounds.length,
      Math.round((Date.now() - session.startedAt) / 1000),
    );
    if (session.challenge) {
      setChallenge(session.challenge);
      setFriendScores(rounds.map((r) => r.score));
      saveFriendResult({
        challenge: session.challenge,
        scores: rounds.map((r) => r.score),
        date: game.date,
      });
    }
    navigate("results");
  }
  function exitPhoto() {
    if (session)
      track(
        "game_abandoned",
        { game: "terpguessr", mode: session.mode, reason: "explicit_exit" },
        "abandon:" + session.id,
      );
    clearCheckpoint("terpguessr");
    setSession(null);
    navigate("home");
  }
  function playDaily(game: GameId) {
    if (game === "terpguessr") {
      if (session?.mode === "daily" && !saved.current.has(session.id))
        navigate("game");
      else start("daily");
    } else if (game === "detective") {
      setDetectiveLaunch({ id: crypto.randomUUID(), mode: "daily" });
      navigate("detective");
    } else {
      setSprintFriend(undefined);
      navigate("sprint");
    }
  }
  function playFriend(c: Challenge) {
    setChallenge(c);
    setFriendScores(null);
    if (c.game === "terpguessr") start(c.mode, c);
    else if (c.game === "detective") {
      setDetectiveLaunch({
        id: crypto.randomUUID(),
        mode: c.mode,
        challenge: c,
      });
      navigate("detective");
    } else {
      setSprintFriend(c);
      navigate("sprint");
    }
  }
  function saveLocations(next: CampusLocation[]) {
    if (!writeJSON(KEYS.locations, next)) return false;
    writeJSON(KEYS.collectionRevision, DATASET_REVISION);
    setLocations(next);
    return true;
  }
  const nav: [View, string][] = [
    ["hub", "Home"],
    ["catalog", "Games"],
    ["daily", "Daily Challenge"],
    ["leaderboard", "Leaderboards"],
    ["achievements", "Achievements"],
    ["stats", "Profile"],
    ["settings", "Settings"],
  ];
  const photoChallenge =
    session &&
    record &&
    ["classic", "hard", "speed"].includes(session.mode) &&
    selectLocations(
      starter,
      session.mode,
      session.day,
      challengeRandom(session.seed),
    ).every((p, i) => p.id === session.locations[i]?.id)
      ? ({
          version: 1,
          game: "terpguessr",
          mode: session.mode,
          seed: session.seed,
          hostScores: record.rounds.map((r) => r.score),
          createdAt: record.date,
          rulesVersion: 1,
        } as Challenge)
      : null;
  return (
    <div
      className={`app-shell platform-shell view-${view}${reducedMotion ? " reduced-motion" : ""}`}
    >
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <header className="arcade-header">
        <button
          className="brand-button"
          aria-label={PLATFORM.name + " home"}
          onClick={() => navigate("hub")}
        >
          <Brand />
        </button>
        <button
          className="mobile-menu"
          aria-expanded={menu}
          aria-controls="arcade-navigation"
          aria-label="Toggle navigation"
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
        <nav
          id="arcade-navigation"
          className={menu ? "open" : ""}
          aria-label="Main navigation"
        >
          {nav.map(([target, label]) => (
            <button
              key={target}
              className={view === target ? "active" : ""}
              aria-current={view === target ? "page" : undefined}
              onClick={() => navigate(target)}
            >
              {label}
            </button>
          ))}
        </nav>
        {import.meta.env.DEV && (
          <button
            className="icon-button editor-shortcut"
            aria-label="Manage campus locations"
            title="Manage campus locations"
            onClick={() => navigate("admin")}
          >
            <NotebookPen size={18} />
          </button>
        )}
      </header>
      {notice && (
        <div className="global-notice" role="status">
          {notice}
          <button
            aria-label="Dismiss notification"
            onClick={() => setNotice("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
      <ReferralNotice />
      <div id="main-content" tabIndex={-1}>
        <Suspense
          fallback={
            <div className="screen-loading">
              <span className="spinner" />
              Loading your campus…
            </div>
          }
        >
          {["hub", "catalog"].includes(view) && (
            <GamesHub
              stats={stats}
              day={day}
              profile={profile}
              onTerpGuessr={() =>
                navigate(
                  session && !saved.current.has(session.id) ? "game" : "home",
                )
              }
              onDetective={() => navigate("detective")}
              onClicker={() =>
                navigate(readCheckpoint("clicker") ? "sprint" : "clicker")
              }
              onLeaderboard={() => navigate("leaderboard")}
              onDaily={() => navigate("daily")}
              onAchievements={() => navigate("achievements")}
              onProfile={() => navigate("stats")}
            />
          )}
          {view === "daily" && <DailyPage onPlay={playDaily} />}
          {view === "home" && (
            <>
              {session && !saved.current.has(session.id) && (
                <div className="resume-notice">
                  <p>Your campus walk is paused.</p>
                  <button onClick={() => navigate("game")}>
                    Continue TerpGuessr
                  </button>
                </div>
              )}
              <Home
                stats={stats}
                day={day}
                onPlay={(m) => start(m)}
                onStats={() => navigate("stats")}
                onHelp={() => setHelp(true)}
              />
            </>
          )}
          {view === "results" && record && session && (
            <>
              <Results
                game={record}
                isBest={isBest}
                practice={session.practice}
                streak={activeStreak(stats, record.day)}
                leaderboardNote={ranked}
                challenge={photoChallenge}
                onPlay={() => start(session.mode, session.challenge)}
                onHome={() => navigate("home")}
              />
              {session.challenge && friendScores && (
                <FriendComparison
                  challenge={session.challenge}
                  scores={friendScores}
                  onRematch={() => start(session.mode, session.challenge)}
                />
              )}
            </>
          )}
          {view === "clicker" && <Clicker reducedMotion={reducedMotion} />}{" "}
          {view === "leaderboard" && <Leaderboard />}
          {view === "settings" && <Settings onMotion={setReducedMotion} />}{" "}
          {view === "privacy" && <Privacy />}
          {view === "achievements" && <PlatformAchievements />}
          {view === "friend" && (
            <FriendChallenge challenge={challenge} onPlay={playFriend} />
          )}{" "}
          {view === "analytics-admin" && <AnalyticsAdmin />}
          {view === "stats" && (
            <>
              <section className="profile-title">
                <h1>{profile?.name || "Your player profile"}</h1>
                <p>Daily progress, campus milestones, and your people.</p>
                <button onClick={() => navigate("settings")}>
                  Manage profile and backups
                </button>
              </section>
              <DailyPage onPlay={playDaily} />
              <Stats stats={stats} day={day} />
              <DetectiveStats terpStats={stats} day={day} />
              <ClickerStatsSection onPlay={() => navigate("clicker")} />
              <PlayerCommunity />
            </>
          )}
          {import.meta.env.DEV && ["admin", "mysteries"].includes(view) && (
            <div className="editor-tabs">
              <button onClick={() => navigate("admin")}>Photo locations</button>
              <button onClick={() => navigate("mysteries")}>
                Detective mysteries
              </button>
            </div>
          )}
          {import.meta.env.DEV && view === "admin" && (
            <Admin
              locations={locations}
              onSave={saveLocations}
              onReset={() => {
                if (saveLocations(starter))
                  setNotice("Starter collection restored.");
              }}
            />
          )}
          {import.meta.env.DEV && view === "mysteries" && (
            <MysteryAdmin locations={locations} />
          )}
        </Suspense>
        {session && !record && (
          <div hidden={view !== "game"} inert={view !== "game"}>
            <Suspense
              fallback={
                <div className="screen-loading">Loading photo game…</div>
              }
            >
              <Game
                key={session.id}
                locations={session.locations}
                mode={session.mode}
                sessionId={session.id}
                initial={
                  boot?.session.id === session.id ? boot.progress : undefined
                }
                onProgress={(progress) => {
                  if (!saved.current.has(session.id))
                    saveCheckpoint("terpguessr", { session, progress });
                }}
                onFinish={finish}
                onExit={exitPhoto}
              />
            </Suspense>
          </div>
        )}
        {(detectiveLoaded || view === "detective") && (
          <div hidden={view !== "detective"} inert={view !== "detective"}>
            <Suspense
              fallback={
                <div className="screen-loading">Opening case files…</div>
              }
            >
              <Detective
                locations={locations}
                onBusy={() => {}}
                onStats={() => navigate("stats")}
                launch={detectiveLaunch}
              />
            </Suspense>
          </div>
        )}
        {(sprintLoaded || view === "sprint") && (
          <div hidden={view !== "sprint"} inert={view !== "sprint"}>
            <Suspense
              fallback={
                <div className="screen-loading">Preparing Testudo sprint…</div>
              }
            >
              <DailyClicker
                key={sprintFriend?.seed || "daily"}
                friend={sprintFriend}
                onDaily={() => navigate("daily")}
                onFriendResult={(scores) => {
                  if (sprintFriend) {
                    setFriendScores(scores);
                    saveFriendResult({
                      challenge: sprintFriend,
                      scores,
                      date: new Date().toISOString(),
                    });
                  }
                }}
              />
              {sprintFriend && friendScores && (
                <FriendComparison
                  challenge={sprintFriend}
                  scores={friendScores}
                  onRematch={() => {
                    const next = { ...sprintFriend, seed: crypto.randomUUID() };
                    setChallenge(next);
                    setSprintFriend(next);
                    setFriendScores(null);
                  }}
                />
              )}
            </Suspense>{" "}
          </div>
        )}
      </div>
      <footer className="arcade-footer">
        <p>{PLATFORM.independence}</p>
        <button className="text-button" onClick={() => setHelp(true)}>
          How to play
        </button>
        <button className="text-button" onClick={() => navigate("privacy")}>
          Privacy & analytics
        </button>
        {import.meta.env.DEV && (
          <button className="text-button" onClick={() => navigate("admin")}>
            Collection editors
          </button>
        )}
      </footer>
      <AnalyticsConsent onPrivacy={() => navigate("privacy")} />
      {!profile && view !== "privacy" && (
        <Welcome onDone={() => setProfile(loadProfile())} />
      )}{" "}
      {help &&
        (["home", "game", "results"].includes(view) ? (
          <Help onClose={() => setHelp(false)} />
        ) : (
          <div className="modal-backdrop">
            <section
              className="modal small-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="arcade-help"
            >
              <button
                className="modal-close icon-button"
                aria-label="Close game instructions"
                onClick={() => setHelp(false)}
              >
                <X />
              </button>
              <h2 id="arcade-help">Three ways to know campus.</h2>
              <p>
                <b>TerpGuessr:</b> Pin where the photo’s camera stood. Five
                rounds, 25,000 points.
              </p>
              <p>
                <b>Campus Detective:</b> Solve one location from five clues.
                Each reveal costs 1,000 points; a wrong guess opens the next
                clue. A wrong answer on clue five closes the case.
              </p>
              <p>
                <b>Testudo Clicker:</b> Build an offering empire, or play a
                separate 60-second daily sprint.
              </p>
              <p>
                The Daily Terp Challenge combines all three for 3,000 points and
                resets at midnight Eastern. Switch games freely; unfinished
                sessions are preserved. Use each game’s exit control to discard
                a run.
              </p>
              <button className="primary" onClick={() => setHelp(false)}>
                Got it
              </button>
            </section>
          </div>
        ))}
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
