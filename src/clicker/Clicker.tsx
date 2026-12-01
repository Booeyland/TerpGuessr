import { useCallback, useEffect, useRef, useState } from "react";
import {
  Award,
  BarChart3,
  Crown,
  Gem,
  GraduationCap,
  Lock,
  MousePointerClick,
  Settings2,
  Share2,
  Sparkles,
  Store,
  Turtle,
  X,
  Zap,
} from "lucide-react";
import type { ClickerState, GeneratorId, Rates } from "./types";
import {
  activeBuffs,
  alumniPreview,
  applyOffline,
  buyGenerator,
  buyUpgrade,
  claimGolden,
  click,
  computeRates,
  describeEffect,
  describeRequirement,
  generatorQuote,
  newState,
  rankIndex,
  tick,
  upgradeCost,
  upgradeStatus,
  type Notice,
  type OfflineReport,
} from "./engine";
import {
  loadClicker,
  readTabLock,
  releaseTabLock,
  saveClicker,
  writeTabLock,
} from "./save";
import { formatDuration, formatNumber, formatShort } from "./num";
import { GENERATORS } from "./data/generators";
import { UPGRADES } from "./data/upgrades";
import { COLLECTIBLE, COLLECTIBLES } from "./data/collectibles";
import { ACHIEVEMENT, ACHIEVEMENTS } from "./data/achievements";
import { BACKGROUNDS, RANKS } from "./data/ranks";
import { NEWS, newsTier } from "./data/news";
import { GRADUATION_MIN } from "./data/prestige";
import { EVENTS } from "./data/events";
import { Scene, Sprite, TestudoArt } from "./components/art";
import { NamedIcon } from "./components/icons";
import { play } from "./sound";
import { reportClicker } from "../platform/api";
import { track, trackGameStart } from "../platform/analytics";
import SocialActions from "../components/SocialActions";
import {
  AchievementsPage,
  AlumniPage,
  CollectionPage,
  GraduationDialog,
  OptionsPage,
  StatsPage,
  shareSummary,
} from "./ClickerPages";

type Page =
  "play" | "collection" | "achievements" | "alumni" | "stats" | "options";
type MobilePanel = "testudo" | "campus" | "shop";
interface Floater {
  id: number;
  x: number;
  y: number;
  text?: string;
  dx?: number;
  dy?: number;
}
interface Toast extends Notice {
  id: number;
}

const TAB_ID = Math.random().toString(36).slice(2);
const LOCK_STALE = 4000;
let floaterId = 0;

function boot() {
  const lock = readTabLock();
  const busyElsewhere =
    !!lock && lock.id !== TAB_ID && Date.now() - lock.at < LOCK_STALE;
  const loaded = loadClicker();
  const state = loaded.state || newState();
  const away = loaded.state && !busyElsewhere ? applyOffline(state) : null;
  return {
    state,
    away,
    error: loaded.error,
    busyElsewhere,
    fresh: !loaded.state,
  };
}

export default function Clicker({ reducedMotion }: { reducedMotion: boolean }) {
  const [initial] = useState(boot);
  const [analyticsSession] = useState(() => crypto.randomUUID());
  useEffect(() => {
    trackGameStart("clicker", "empire", analyticsSession);
    if (initial.away?.earned.gt(0))
      track(
        "offline_reward_claimed",
        { game: "clicker", mode: "empire", duration: initial.away.elapsed },
        "offline:" + analyticsSession,
      );
  }, []);
  const stateRef = useRef<ClickerState>(initial.state);
  const [, setFrame] = useState(0);
  const [page, setPage] = useState<Page>("play");
  const [panel, setPanel] = useState<MobilePanel>("testudo");
  const [away, setAway] = useState<OfflineReport | null>(initial.away);
  const [notice, setNotice] = useState(initial.error || "");
  const [elsewhere, setElsewhere] = useState(initial.busyElsewhere);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [flash, setFlash] = useState<string | null>(null);
  const [graduating, setGraduating] = useState(false);
  const [newsIndex, setNewsIndex] = useState(() =>
    Math.floor(Math.random() * 1000),
  );
  const testudoRef = useRef<HTMLButtonElement>(null);
  const lastReport = useRef(0);
  const s = stateRef.current;
  const now = Date.now();
  const rates = computeRates(s, now);
  const motion = !reducedMotion && s.settings.particles;
  const rerender = useCallback(() => setFrame((f) => (f + 1) % 1e9), []);

  const persist = useCallback(() => {
    if (!saveClicker(stateRef.current))
      setNotice(
        "Progress couldn't be saved. Browser storage may be full or blocked.",
      );
  }, []);

  const pushNotices = useCallback((notices: Notice[]) => {
    if (!notices.length) return;
    for (const notice of notices)
      if (notice.kind === "achievement")
        track("achievement_unlocked", {
          game: "clicker",
          achievement: notice.title,
        });
    const settings = stateRef.current.settings;
    if (settings.sound) {
      if (notices.some((n) => n.kind === "achievement")) play("achievement");
      else if (notices.some((n) => n.kind === "event")) play("golden");
    }
    const items = notices.map((n) => ({ ...n, id: ++floaterId }));
    setToasts((list) => [...list, ...items].slice(-4));
    const ids = new Set(items.map((i) => i.id));
    setTimeout(
      () => setToasts((list) => list.filter((t) => !ids.has(t.id))),
      4800,
    );
  }, []);

  const report = useCallback((force = false) => {
    const t = Date.now();
    if (!force && t - lastReport.current < 5 * 60_000) return;
    lastReport.current = t;
    void reportClicker(
      stateRef.current,
      computeRates(stateRef.current).baseCps.toString(),
    ).catch(() => {});
  }, []);

  // Main loop. Production is computed from elapsed wall-clock time, so a
  // throttled or slow timer never changes how much is earned.
  useEffect(() => {
    if (elsewhere) return;
    persist();
    let lastSave = Date.now();
    const loop = setInterval(() => {
      const lock = readTabLock();
      if (lock && lock.id !== TAB_ID && Date.now() - lock.at < LOCK_STALE) {
        setElsewhere(true);
        return;
      }
      writeTabLock(TAB_ID);
      const t = Date.now();
      const result = tick(stateRef.current, t);
      if (result.away) setAway(result.away);
      pushNotices(result.notices);
      if (t - lastSave > 10_000) {
        persist();
        lastSave = t;
        report();
      }
      rerender();
    }, 100);
    const onHide = () => {
      if (document.visibilityState === "hidden") persist();
    };
    window.addEventListener("pagehide", persist);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      clearInterval(loop);
      window.removeEventListener("pagehide", persist);
      document.removeEventListener("visibilitychange", onHide);
      persist();
      releaseTabLock(TAB_ID);
    };
  }, [elsewhere, persist, pushNotices, rerender, report]);

  useEffect(() => {
    const t = setInterval(() => setNewsIndex((i) => i + 1), 9000);
    return () => clearInterval(t);
  }, []);

  function takeOver() {
    const loaded = loadClicker();
    if (loaded.state) {
      const awayReport = applyOffline(loaded.state);
      stateRef.current = loaded.state;
      if (awayReport) setAway(awayReport);
    }
    writeTabLock(TAB_ID);
    setElsewhere(false);
  }

  function onTestudo(e: React.MouseEvent<HTMLButtonElement>) {
    const state = stateRef.current;
    const t = Date.now();
    const amount = click(state, t, computeRates(state, t));
    if (state.settings.sound) play("click");
    const rect = e.currentTarget.getBoundingClientRect();
    const keyboard = e.detail === 0;
    const x = keyboard ? rect.width / 2 : e.clientX - rect.left;
    const y = keyboard ? rect.height / 3 : e.clientY - rect.top;
    const items: Floater[] = [
      { id: ++floaterId, x, y, text: "+" + formatShort(amount, 1) },
    ];
    if (motion)
      for (let i = 0; i < 5; i++)
        items.push({
          id: ++floaterId,
          x,
          y,
          dx:
            Math.cos((i / 5) * Math.PI * 2 + Math.random()) *
            (40 + Math.random() * 40),
          dy:
            Math.sin((i / 5) * Math.PI * 2 + Math.random()) *
              (40 + Math.random() * 40) -
            30,
        });
    setFloaters((list) => [...list.slice(-36), ...items]);
    const ids = new Set(items.map((i) => i.id));
    setTimeout(
      () => setFloaters((list) => list.filter((f) => !ids.has(f.id))),
      900,
    );
    if (motion)
      testudoRef.current
        ?.querySelector(".testudo-art")
        ?.animate(
          [
            { transform: "scale(1)" },
            { transform: "scale(0.94, 0.9)" },
            { transform: "scale(1)" },
          ],
          { duration: 160, easing: "ease-out" },
        );
    rerender();
  }

  function onGolden() {
    const n = claimGolden(stateRef.current);
    if (!n) return;
    track("golden_testudo_clicked", {
      game: "clicker",
      mode: "empire",
      count: stateRef.current.goldenClicked,
    });
    if (stateRef.current.settings.sound) play("golden");
    pushNotices([n]);
    rerender();
  }

  function buyGen(id: GeneratorId) {
    const state = stateRef.current;
    const first = state.generatorsBought === 0;
    const newType = state.generators[id] === 0;
    const bought = buyGenerator(
      state,
      id,
      state.settings.buy,
      computeRates(state),
    );
    if (bought) {
      if (first)
        track("first_generator_purchased", {
          game: "clicker",
          mode: "empire",
          generator: id,
        });
      if (newType)
        track("generator_type_unlocked", {
          game: "clicker",
          mode: "empire",
          generator: id,
        });
      if (state.settings.sound) play("buy");
      setFlash(id + ":" + Date.now());
      rerender();
    }
  }

  function buyUp(id: string) {
    if (buyUpgrade(stateRef.current, id)) {
      track("upgrade_purchased", {
        game: "clicker",
        mode: "empire",
        upgrade: id,
      });
      if (stateRef.current.settings.sound) play("buy");
      setFlash(id + ":" + Date.now());
      rerender();
    }
  }

  function replaceState(next: ClickerState, message: string) {
    stateRef.current = next;
    saveClicker(next);
    setNotice(message);
    rerender();
  }

  const rank = rankIndex(s);
  const priorRank = useRef(rank);
  useEffect(() => {
    if (rank > priorRank.current)
      track("progression_rank_reached", {
        game: "clicker",
        mode: "empire",
        rank: RANKS[rank].name,
      });
    priorRank.current = rank;
  }, [rank]);
  const nextRank = RANKS[rank + 1];
  const tier = newsTier(rank);
  const pool = NEWS.slice(0, tier + 1).flat();
  const dynamic = [
    `Testudo now receives ${formatNumber(rates.cps)} offerings every second. Experts baffled.`,
    `Local turtle's nose polished ${s.clicks.toLocaleString("en-US")} times, and counting.`,
    `${s.collectibles.length} curious objects now on display at the statue, fictionally.`,
  ];
  const headline =
    newsIndex % 7 === 3
      ? dynamic[newsIndex % dynamic.length]
      : pool[(newsIndex * 7919) % pool.length];
  const unlockedBackgrounds = BACKGROUNDS.filter((b) => b.rank <= rank);
  const background =
    unlockedBackgrounds.find((b) => b.id === s.settings.background)?.id ||
    unlockedBackgrounds[unlockedBackgrounds.length - 1].id;
  const buffs = activeBuffs(s, now);
  const grad = alumniPreview(s);
  const pileSize = Math.min(28, Math.floor(s.lifetime.max(1).log10() * 1.4));

  return (
    <main className={`clicker page-enter${motion ? "" : " clicker-still"}`}>
      <div className="clicker-topbar">
        <div className="clicker-title">
          <Turtle size={26} />
          <h1>Testudo Clicker</h1>
        </div>
        <nav className="clicker-tabs" aria-label="Testudo Clicker sections">
          {(
            [
              ["play", "Play", MousePointerClick],
              ["collection", "Collection", Gem],
              ["achievements", "Achievements", Award],
              ["alumni", "Alumni", GraduationCap],
              ["stats", "Stats", BarChart3],
              ["options", "Options", Settings2],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              className={page === id ? "selected" : ""}
              aria-current={page === id ? "page" : undefined}
              onClick={() => setPage(id)}
            >
              <Icon size={16} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </div>

      {notice && (
        <div className="global-notice clicker-notice" role="status">
          {notice}
          <button
            aria-label="Dismiss notification"
            onClick={() => setNotice("")}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {page === "play" && (
        <div className={`clicker-play show-${panel}`}>
          {/* LEFT: Testudo, balance, multipliers */}
          <section className="clicker-left" aria-label="Testudo">
            <div className="balance">
              <small>OFFERINGS</small>
              <strong aria-live="off" data-testid="balance">
                {formatNumber(s.offerings)}
              </strong>
              <span>{formatNumber(rates.cps, { decimals: 1 })} per second</span>
            </div>
            <div className="testudo-stage">
              <Scene id={background} />
              <div className="offering-pile" aria-hidden="true">
                {Array.from({ length: pileSize }, (_, i) => (
                  <i key={i} style={{ "--i": i } as React.CSSProperties} />
                ))}
              </div>
              <button
                ref={testudoRef}
                className="testudo-button"
                onClick={onTestudo}
                aria-label={`Rub Testudo's nose for ${formatShort(rates.click, 1)} offerings`}
                data-testid="testudo"
              >
                <TestudoArt />
              </button>
              <div className="floaters" aria-hidden="true">
                {floaters.map((f) =>
                  f.text ? (
                    <span
                      key={f.id}
                      className="floater"
                      style={{ left: f.x, top: f.y }}
                    >
                      {f.text}
                    </span>
                  ) : (
                    <i
                      key={f.id}
                      className="particle"
                      style={
                        {
                          left: f.x,
                          top: f.y,
                          "--dx": `${f.dx}px`,
                          "--dy": `${f.dy}px`,
                        } as React.CSSProperties
                      }
                    />
                  ),
                )}
              </div>
            </div>
            <div className="multipliers">
              <span title="Clicking power">
                <MousePointerClick size={15} /> {formatShort(rates.click, 1)} /
                click
              </span>
              <span title="Total production multiplier">
                <Zap size={15} /> ×{formatShort(rates.globalMult, 2)} production
              </span>
              <span title="Current rank">
                <Crown size={15} /> {RANKS[rank].name}
              </span>
            </div>
            {buffs.length > 0 && (
              <ul className="buff-chips" aria-label="Active boosts">
                {buffs.map((b) => (
                  <li key={b.id} className={b.source}>
                    {b.label}
                    <b>{Math.ceil((b.endsAt - now) / 1000)}s</b>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* CENTER: campus progress, events, news, production */}
          <section className="clicker-center" aria-label="Campus">
            <div className="news-ticker" aria-live="polite">
              <span>CAMPUS WIRE</span>
              <p key={newsIndex}>{headline}</p>
            </div>
            <div className="campus-card rank-card">
              <div>
                <small>
                  RANK {rank + 1} OF {RANKS.length}
                </small>
                <h2>{RANKS[rank].name}</h2>
                {nextRank ? (
                  <p>
                    Next: <b>{nextRank.name}</b> at {formatNumber(nextRank.at)}{" "}
                    all-time offerings
                  </p>
                ) : (
                  <p>You have reached the summit of turtle devotion.</p>
                )}
              </div>
              <div className="rank-track" aria-hidden="true">
                {RANKS.map((r, i) => (
                  <i key={r.name} className={i <= rank ? "done" : ""} />
                ))}
              </div>
              {nextRank && (
                <div
                  className="meter"
                  role="progressbar"
                  aria-label="Progress to next rank"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(rankProgress(s, rank) * 100)}
                >
                  <i style={{ width: `${rankProgress(s, rank) * 100}%` }} />
                </div>
              )}
            </div>
            <div className="campus-card">
              <h3>
                <Sparkles size={17} /> Campus events
              </h3>
              {buffs.some((b) => b.source === "event") ? (
                buffs
                  .filter((b) => b.source === "event")
                  .map((b) => (
                    <div key={b.id} className="event-now">
                      <strong>{b.label}</strong>
                      <p>{eventEffect(b.id)}</p>
                      <div className="meter thin">
                        <i
                          style={{
                            width: `${((b.endsAt - now) / (b.duration * 1000)) * 100}%`,
                          }}
                        />
                      </div>
                      <small>
                        {Math.ceil((b.endsAt - now) / 1000)}s remaining ·
                        fictional event
                      </small>
                    </div>
                  ))
              ) : (
                <p className="muted">
                  Quiet on campus. Next fictional event in about{" "}
                  {formatDuration(Math.max(0, s.nextEventAt - now))}.
                </p>
              )}
            </div>
            <div className="campus-card">
              <h3>
                <BarChart3 size={17} /> Where offerings come from
              </h3>
              <ProductionBars s={s} rates={rates} />
            </div>
            <div className="campus-grid">
              <div className="campus-card">
                <h3>
                  <Award size={17} /> Latest achievements
                </h3>
                {s.achievements.length ? (
                  <ul className="mini-list">
                    {s.achievements
                      .slice(-3)
                      .reverse()
                      .map((id) => (
                        <li key={id}>
                          <Award size={14} /> {ACHIEVEMENT[id]?.name}
                        </li>
                      ))}
                  </ul>
                ) : (
                  <p className="muted">Click Testudo to earn your first.</p>
                )}
                <button
                  className="text-button"
                  onClick={() => setPage("achievements")}
                >
                  {s.achievements.length}/{ACHIEVEMENTS.length} unlocked
                </button>
              </div>
              <div className="campus-card">
                <h3>
                  <Gem size={17} /> Collection
                </h3>
                <div className="collection-strip">
                  {s.collectibles
                    .slice(-6)
                    .reverse()
                    .map((id) => (
                      <span
                        key={id}
                        className={`rarity-${COLLECTIBLE[id].rarity}`}
                        title={COLLECTIBLE[id].name}
                      >
                        <NamedIcon name={COLLECTIBLE[id].icon} size={18} />
                      </span>
                    ))}
                  {!s.collectibles.length && (
                    <p className="muted">Nothing yet.</p>
                  )}
                </div>
                <button
                  className="text-button"
                  onClick={() => setPage("collection")}
                >
                  {Math.round(
                    (s.collectibles.length / COLLECTIBLES.length) * 100,
                  )}
                  % complete
                </button>
              </div>
            </div>
            <div className="campus-card graduation-card">
              <h3>
                <GraduationCap size={17} /> Graduation
              </h3>
              {grad.canGraduate ? (
                <>
                  <p>
                    You can graduate for{" "}
                    <b>{grad.pending.toLocaleString()} Alumni Points</b>.
                  </p>
                  <button
                    className="primary"
                    onClick={() => setGraduating(true)}
                  >
                    Review graduation
                  </button>
                </>
              ) : (
                <>
                  <p className="muted">
                    Earn {formatNumber(GRADUATION_MIN)} offerings in one run to
                    graduate with permanent bonuses.
                  </p>
                  <div className="meter thin">
                    <i style={{ width: `${grad.progress * 100}%` }} />
                  </div>
                </>
              )}
            </div>
          </section>

          {/* RIGHT: upgrades and generators */}
          <section className="clicker-right" aria-label="Shop">
            <UpgradeList
              s={s}
              rates={rates}
              now={now}
              onBuy={buyUp}
              flash={flash}
            />
            <div className="shop-head">
              <h2>
                <Store size={18} /> Campus shop
              </h2>
              <div
                className="buy-amount"
                role="group"
                aria-label="Purchase quantity"
              >
                {([1, 10, 100, "max"] as const).map((n) => (
                  <button
                    key={n}
                    aria-pressed={s.settings.buy === n}
                    className={s.settings.buy === n ? "selected" : ""}
                    onClick={() => {
                      s.settings.buy = n;
                      rerender();
                    }}
                  >
                    {n === "max" ? "Max" : "×" + n}
                  </button>
                ))}
              </div>
            </div>
            <ul className="generator-list">
              {GENERATORS.map((g, i) => {
                const owned = s.generators[g.id];
                const visible =
                  owned > 0 ||
                  s.runEarned.gte(g.baseCost * 0.4) ||
                  s.lifetime.gte(g.baseCost * 4) ||
                  i === 0;
                const prevVisible =
                  i === 0 ||
                  s.generators[GENERATORS[i - 1].id] > 0 ||
                  s.runEarned.gte(GENERATORS[i - 1].baseCost * 0.4);
                if (!visible && !prevVisible) return null;
                if (!visible)
                  return (
                    <li
                      key={g.id}
                      className="generator mystery"
                      aria-label="Locked generator"
                    >
                      <span className="gen-icon">
                        <Lock size={20} />
                      </span>
                      <div>
                        <strong>???</strong>
                        <small>Keep earning offerings to reveal.</small>
                      </div>
                    </li>
                  );
                const quote = generatorQuote(
                  s,
                  g.id,
                  s.settings.buy,
                  rates,
                  now,
                );
                const can = quote.count > 0 && s.offerings.gte(quote.cost);
                const each = owned ? rates.perGenerator[g.id].div(owned) : null;
                return (
                  <li
                    key={g.id}
                    className={`generator${flash?.startsWith(g.id + ":") ? " bought" : ""}`}
                  >
                    <button
                      className={can ? "affordable" : ""}
                      disabled={!can}
                      onClick={() => buyGen(g.id)}
                      aria-label={`Buy ${quote.count || 1} ${quote.count === 1 ? g.name : g.plural} for ${formatNumber(quote.cost)} offerings. You own ${owned}.`}
                      data-testid={`buy-${g.id}`}
                    >
                      <span className="gen-icon">
                        <Sprite rows={g.sprite} size={38} />
                      </span>
                      <span className="gen-main">
                        <strong>{g.name}</strong>
                        <small className="gen-desc">{g.description}</small>
                        <small className="gen-meta">
                          {each
                            ? `${formatShort(each, 1)}/s each · ${formatShort(rates.perGenerator[g.id], 1)}/s total`
                            : `${formatShort(g.baseCps, 1)}/s base each`}
                        </small>
                      </span>
                      <span className="gen-side">
                        <b className="gen-owned">{owned}</b>
                        <span className="gen-cost">
                          {s.settings.buy === "max" && quote.count > 1
                            ? `×${quote.count} `
                            : ""}
                          {formatShort(quote.cost)}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {s.golden && (
            <button
              className="golden-testudo"
              style={{ left: `${s.golden.x}%`, top: `${s.golden.y}%` }}
              onClick={onGolden}
              aria-label="Golden Testudo! Click it for a bonus"
              data-testid="golden"
            >
              <TestudoArt golden />
            </button>
          )}

          {panel !== "testudo" && (
            <div className="mobile-balance">
              <span>
                <strong>{formatShort(s.offerings, 1)}</strong>
                <small>{formatShort(rates.cps, 1)}/s</small>
              </span>
              <button
                onClick={onTestudo}
                aria-label={`Rub Testudo's nose for ${formatShort(rates.click, 1)} offerings`}
              >
                <TestudoArt />
              </button>
            </div>
          )}
          <nav className="mobile-panel-tabs" aria-label="Game panels">
            {(
              [
                ["testudo", "Testudo", Turtle],
                ["campus", "Campus", Sparkles],
                ["shop", "Shop", Store],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                className={panel === id ? "selected" : ""}
                aria-pressed={panel === id}
                onClick={() => setPanel(id)}
              >
                <Icon size={18} />
                {label}
              </button>
            ))}
          </nav>
        </div>
      )}

      {page === "collection" && <CollectionPage s={s} />}
      {page === "achievements" && <AchievementsPage s={s} />}
      {page === "alumni" && (
        <AlumniPage
          s={s}
          onGraduate={() => setGraduating(true)}
          onChange={() => {
            persist();
            rerender();
          }}
        />
      )}
      {page === "stats" && <StatsPage s={s} rates={rates} />}
      {page === "options" && (
        <OptionsPage
          s={s}
          onChange={() => {
            persist();
            rerender();
          }}
          onSave={() => {
            persist();
            setNotice("Progress saved on this device.");
          }}
          onReplace={replaceState}
        />
      )}

      {page !== "play" && page !== "options" && (
        <div className="clicker-share-row">
          <ShareButton s={s} rates={rates} />
        </div>
      )}

      <div className="toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`}>
            {t.kind === "achievement" ? (
              <Award size={18} />
            ) : t.kind === "collectible" ? (
              <Gem size={18} />
            ) : (
              <Sparkles size={18} />
            )}
            <span>
              <small>
                {t.kind === "achievement"
                  ? "ACHIEVEMENT UNLOCKED"
                  : t.kind === "collectible"
                    ? "COLLECTIBLE"
                    : t.kind === "event"
                      ? "CAMPUS EVENT"
                      : "GOLDEN TESTUDO"}
              </small>
              <strong>{t.title}</strong>
              <em>{t.detail}</em>
            </span>
          </div>
        ))}
      </div>

      {away && (
        <div className="modal-backdrop">
          <section
            className="modal small-modal welcome-back"
            role="dialog"
            aria-modal="true"
            aria-labelledby="away-title"
          >
            <button
              className="modal-close icon-button"
              aria-label="Close welcome back summary"
              onClick={() => setAway(null)}
            >
              <X />
            </button>
            <TestudoArt className="welcome-turtle" />
            <h2 id="away-title">Welcome back, Terp.</h2>
            <p>The offerings kept coming while you were away.</p>
            <dl className="away-stats">
              <div>
                <dt>Time away</dt>
                <dd>{formatDuration(away.elapsed)}</dd>
              </div>
              <div>
                <dt>Offerings earned</dt>
                <dd data-testid="offline-earned">
                  {formatNumber(away.earned)}
                </dd>
              </div>
              <div>
                <dt>Offline rate</dt>
                <dd>
                  {formatNumber(away.rate, { decimals: 1 })}/s (
                  {away.ratePercent}%)
                </dd>
              </div>
            </dl>
            {away.elapsed > away.credited && (
              <p className="muted">
                Offline earnings are capped at {away.capHours} hours. Diamond
                Diploma raises the limit.
              </p>
            )}
            <button className="primary" onClick={() => setAway(null)}>
              Back to the turtle
            </button>
          </section>
        </div>
      )}

      {graduating && (
        <GraduationDialog
          s={s}
          onClose={() => setGraduating(false)}
          onDone={() => {
            setGraduating(false);
            track("graduation_completed", {
              game: "clicker",
              mode: "empire",
              count: s.graduations,
            });
            if (s.settings.sound) play("graduate");
            pushNotices([
              {
                kind: "info",
                title: "Congratulations, graduate!",
                detail: "A new run begins with your alumni bonuses.",
              },
            ]);
            persist();
            report(true);
            setPage("alumni");
          }}
        />
      )}

      {elsewhere && (
        <div className="modal-backdrop">
          <section
            className="modal small-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tab-title"
          >
            <h2 id="tab-title">Testudo is busy in another tab.</h2>
            <p>
              To keep your save safe, Testudo Clicker runs in one tab at a time.
              Your progress is saved in the other tab.
            </p>
            <div className="button-row">
              <button className="primary" onClick={takeOver}>
                Play here instead
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

function rankProgress(s: ClickerState, rank: number) {
  const next = RANKS[rank + 1];
  if (!next) return 1;
  const low = Math.log10(Math.max(1, RANKS[rank].at));
  const high = Math.log10(next.at);
  const value = s.lifetime.max(1).log10();
  return Math.max(0, Math.min(1, (value - low) / (high - low)));
}

function eventEffect(buffId: string) {
  const id = buffId.replace(/^e-/, "");
  return EVENT_EFFECTS[id] || "";
}
const EVENT_EFFECTS = Object.fromEntries(
  EVENTS.map((e) => [e.id, `${e.effect}. ${e.description}`]),
);

function ProductionBars({ s, rates }: { s: ClickerState; rates: Rates }) {
  const rows = GENERATORS.filter((g) => s.generators[g.id] > 0)
    .map((g) => ({ g, value: rates.perGenerator[g.id] }))
    .sort((a, b) => (b.value.gt(a.value) ? 1 : -1))
    .slice(0, 6);
  if (!rows.length)
    return (
      <p className="muted">Buy a generator to start automatic offerings.</p>
    );
  const total = rates.cps.max(1e-9);
  return (
    <ul className="production-bars">
      {rows.map(({ g, value }) => {
        const share = value.div(total).toNumber();
        return (
          <li key={g.id}>
            <span>{g.plural}</span>
            <div className="meter thin">
              <i style={{ width: `${Math.max(1, share * 100)}%` }} />
            </div>
            <b>{Math.round(share * 100)}%</b>
          </li>
        );
      })}
    </ul>
  );
}

function UpgradeList({
  s,
  rates,
  now,
  onBuy,
  flash,
}: {
  s: ClickerState;
  rates: Rates;
  now: number;
  onBuy: (id: string) => void;
  flash: string | null;
}) {
  const [all, setAll] = useState(false);
  const available = UPGRADES.filter(
    (u) => upgradeStatus(s, u) === "available",
  ).sort((a, b) => a.cost - b.cost);
  const upcoming = UPGRADES.filter((u) => upgradeStatus(s, u) === "locked")
    .sort((a, b) => a.cost - b.cost)
    .slice(0, 3);
  const shown = all ? available : available.slice(0, 5);
  return (
    <div className="upgrade-panel">
      <div className="shop-head">
        <h2>
          <Zap size={18} /> Upgrades <small>{available.length} available</small>
        </h2>
      </div>
      <ul className="upgrade-list">
        {shown.map((u) => {
          const cost = upgradeCost(s, u, rates, now);
          const can = s.offerings.gte(cost);
          return (
            <li
              key={u.id}
              className={`upgrade kind-${u.kind}${flash?.startsWith(u.id + ":") ? " bought" : ""}`}
            >
              <button
                disabled={!can}
                className={can ? "affordable" : ""}
                onClick={() => onBuy(u.id)}
                data-testid={`upgrade-${u.id}`}
                aria-label={`Buy ${u.name}: ${u.effects.map(describeEffect).join(", ")}. Costs ${formatNumber(cost)} offerings${can ? "" : ", not affordable yet"}.`}
              >
                <span className="upgrade-icon">
                  {u.gen ? (
                    <Sprite
                      rows={GENERATORS.find((g) => g.id === u.gen)!.sprite}
                      size={26}
                    />
                  ) : u.kind === "click" ? (
                    <MousePointerClick size={20} />
                  ) : u.kind === "choice" ? (
                    <GraduationCap size={20} />
                  ) : (
                    <Sparkles size={20} />
                  )}
                </span>
                <span className="upgrade-main">
                  <strong>
                    {u.name}
                    {u.exclusive && <em>CHOOSE ONE</em>}
                  </strong>
                  <small>{u.effects.map(describeEffect).join(" · ")}</small>
                  <small className="flavor">{u.flavor}</small>
                </span>
                <span className="upgrade-cost">{formatShort(cost)}</span>
              </button>
            </li>
          );
        })}
        {!available.length && (
          <li className="muted upgrade-empty">
            No upgrades available right now.
          </li>
        )}
      </ul>
      {available.length > 5 && (
        <button className="text-button show-all" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${available.length}`}
        </button>
      )}
      {upcoming.length > 0 && (
        <ul className="upgrade-list upcoming" aria-label="Upcoming upgrades">
          {upcoming.map((u) => (
            <li key={u.id} className="upgrade locked">
              <span className="upgrade-icon">
                <Lock size={16} />
              </span>
              <span className="upgrade-main">
                <strong>{u.name}</strong>
                <small>{describeRequirement(u.req)}</small>
              </span>
              <span className="upgrade-cost">
                {formatShort(u.cost * rates.upgradeCostMult)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ShareButton({ s, rates }: { s: ClickerState; rates: Rates }) {
  const [copied, setCopied] = useState("");
  const [cards, setCards] = useState(false);
  async function share() {
    track("share_button_clicked", { game: "clicker", mode: "empire" });
    const text = shareSummary(s, rates);
    try {
      if (navigator.share)
        await navigator.share({ title: "Testudo Clicker", text });
      else {
        await navigator.clipboard.writeText(text);
        setCopied("Copied your progress summary.");
        track("result_copied", { game: "clicker", mode: "empire" });
      }
    } catch {
      setCopied(text);
    }
  }
  return (
    <>
      <button onClick={share}>
        <Share2 size={16} /> Share progress
      </button>
      {copied && <p className="muted share-fallback">{copied}</p>}
      <button onClick={() => setCards(!cards)}>
        Result cards & friend sprints
      </button>
      {cards && (
        <>
          <SocialActions
            card={{
              title: "Testudo Clicker",
              subtitle: RANKS[rankIndex(s)].name,
              score: formatNumber(s.lifetime) + " lifetime offerings",
              lines: [
                formatNumber(rates.cps) + "/sec",
                `${s.graduations} graduations`,
                `${s.achievements.length}/${ACHIEVEMENTS.length} achievements`,
              ],
              url: location.origin + "/#clicker",
            }}
          />
          <a href="#clicker-daily">
            Play a 60-second sprint to challenge a friend
          </a>
        </>
      )}
    </>
  );
}
