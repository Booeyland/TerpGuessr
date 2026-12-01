import { useRef, useState } from "react";
import {
  Award,
  Check,
  Download,
  GraduationCap,
  Lock,
  RotateCcw,
  Save,
  Upload,
  X,
} from "lucide-react";
import type { ClickerState, Rates } from "./types";
import {
  alumniPreview,
  buyPrestige,
  describeEffect,
  graduate,
  newState,
  rankIndex,
} from "./engine";
import { exportSave, importSave, resetClicker } from "./save";
import { formatDuration, formatNumber } from "./num";
import { COLLECTIBLES, RARITIES, RARITY_BONUS } from "./data/collectibles";
import { ACHIEVEMENTS } from "./data/achievements";
import { GENERATORS, GEN } from "./data/generators";
import { PRESTIGE, GRADUATION_MIN, ALUMNI_BONUS } from "./data/prestige";
import { BACKGROUNDS, RANKS } from "./data/ranks";
import { EVENT } from "./data/events";
import { Scene, Sprite } from "./components/art";
import { NamedIcon } from "./components/icons";
import type { CollectibleDef } from "./types";
import { downloadText } from "../storage";

export function shareSummary(
  s: ClickerState,
  rates: Rates,
  url = location.origin,
) {
  return `🐢 Testudo Clicker

Lifetime Offerings: ${formatNumber(s.lifetime)}
Production: ${formatNumber(rates.cps)}/sec
Rank: ${RANKS[rankIndex(s)].name}
Graduations: ${s.graduations}
Achievements: ${s.achievements.length}/${ACHIEVEMENTS.length}

Can you build a bigger Testudo empire?
${url}/#clicker`;
}

function unlockHint(item: CollectibleDef) {
  const u = item.unlock;
  if ("lifetime" in u)
    return `Earn ${formatNumber(u.lifetime)} all-time offerings.`;
  if ("clicks" in u) return `Click Testudo ${u.clicks.toLocaleString()} times.`;
  if ("event" in u)
    return `Appears during the ${EVENT[u.event]?.name || "campus"} event.`;
  if ("graduations" in u)
    return `Graduate ${u.graduations} time${u.graduations === 1 ? "" : "s"}.`;
  if ("owned" in u)
    return `Own ${u.owned[1]} ${u.owned[1] === 1 ? GEN[u.owned[0]].name : GEN[u.owned[0]].plural}.`;
  return "A rare find from Golden Testudos.";
}

export function CollectionPage({ s }: { s: ClickerState }) {
  const owned = new Set(s.collectibles);
  return (
    <section className="clicker-page">
      <div className="clicker-page-head">
        <div>
          <p className="kicker">THE OFFERING COLLECTION</p>
          <h2>
            {s.collectibles.length} of {COLLECTIBLES.length} found ·{" "}
            {Math.round((s.collectibles.length / COLLECTIBLES.length) * 100)}%
          </h2>
          <p className="muted">
            Every item is an exaggerated, fictional tribute and gives a small
            permanent production bonus that survives graduation. Please don't
            leave real objects at the statues.
          </p>
        </div>
      </div>
      <div className="rarity-summary">
        {RARITIES.map((r) => {
          const all = COLLECTIBLES.filter((c) => c.rarity === r);
          const got = all.filter((c) => owned.has(c.id)).length;
          return (
            <span key={r} className={`rarity-${r}`}>
              <b>{r}</b> {got}/{all.length} · +{RARITY_BONUS[r] * 100}% each
            </span>
          );
        })}
      </div>
      <ul className="collection-grid">
        {COLLECTIBLES.map((item) => {
          const has = owned.has(item.id);
          return (
            <li
              key={item.id}
              className={`rarity-${item.rarity}${has ? " owned" : " locked"}`}
            >
              <span className="collect-icon">
                {has ? (
                  <NamedIcon name={item.icon} size={26} />
                ) : (
                  <Lock size={20} />
                )}
              </span>
              <strong>{has ? item.name : "Undiscovered"}</strong>
              <small className="rarity-label">{item.rarity}</small>
              <p>{has ? item.description : unlockHint(item)}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function AchievementsPage({ s }: { s: ClickerState }) {
  const done = new Set(s.achievements);
  return (
    <section className="clicker-page">
      <div className="clicker-page-head">
        <div>
          <p className="kicker">TESTUDO CLICKER ACHIEVEMENTS</p>
          <h2>
            {s.achievements.length} of {ACHIEVEMENTS.length} unlocked
          </h2>
          <p className="muted">
            Achievements are permanent and also appear in My stats. Some are
            secret.
          </p>
        </div>
      </div>
      <div className="achievement-grid clicker-achievements">
        {ACHIEVEMENTS.map((a) => {
          const unlocked = done.has(a.id);
          const hidden = a.secret && !unlocked;
          return (
            <div key={a.id} className={unlocked ? "unlocked" : ""}>
              {unlocked ? <Award size={22} /> : <Lock size={19} />}
              <strong>{hidden ? "???" : a.name}</strong>
              <p>
                {hidden ? "A secret achievement. Keep playing." : a.description}
              </p>
              <small>
                {unlocked ? "UNLOCKED" : a.secret ? "SECRET" : "NOT YET"}
              </small>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function GraduationDialog({
  s,
  onClose,
  onDone,
}: {
  s: ClickerState;
  onClose: () => void;
  onDone: () => void;
}) {
  const preview = alumniPreview(s);
  return (
    <div className="modal-backdrop">
      <section
        className="modal graduation-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="grad-title"
      >
        <button
          className="modal-close icon-button"
          aria-label="Close graduation review"
          onClick={onClose}
        >
          <X />
        </button>
        <GraduationCap size={34} className="grad-icon" />
        <h2 id="grad-title">Ready to graduate?</h2>
        <p className="grad-points">
          You'll earn{" "}
          <b data-testid="grad-points">
            {preview.pending.toLocaleString()} Alumni Points
          </b>
          . Each point ever earned adds +{ALUMNI_BONUS * 100}% production
          permanently, and you can spend them on permanent upgrades.
        </p>
        <div className="grad-columns">
          <div>
            <h3>Resets</h3>
            <ul>
              <li>Current offerings ({formatNumber(s.offerings)})</li>
              <li>All generators</li>
              <li>
                Ordinary upgrades and your major, housing, and path choices
              </li>
              <li>Active boosts and events</li>
            </ul>
          </div>
          <div>
            <h3>Stays forever</h3>
            <ul>
              <li>Achievements ({s.achievements.length})</li>
              <li>Collectibles ({s.collectibles.length}) and their bonuses</li>
              <li>Lifetime statistics and rank</li>
              <li>Graduation count, Alumni Points, permanent upgrades</li>
            </ul>
          </div>
        </div>
        {!preview.canGraduate && (
          <p className="alert">
            Earn {formatNumber(GRADUATION_MIN)} offerings in this run and at
            least one new Alumni Point to graduate.
          </p>
        )}
        <div className="button-row">
          <button onClick={onClose}>Not yet</button>
          <button
            className="primary"
            disabled={!preview.canGraduate}
            onClick={() => {
              if (graduate(s)) onDone();
            }}
            data-testid="confirm-graduate"
          >
            <GraduationCap size={18} /> Graduate
          </button>
        </div>
      </section>
    </div>
  );
}

export function AlumniPage({
  s,
  onGraduate,
  onChange,
}: {
  s: ClickerState;
  onGraduate: () => void;
  onChange: () => void;
}) {
  const preview = alumniPreview(s);
  return (
    <section className="clicker-page">
      <div className="clicker-page-head alumni-head">
        <div>
          <p className="kicker">GRADUATION & ALUMNI</p>
          <h2>{s.alumniPoints.toLocaleString()} Alumni Points to spend</h2>
          <p className="muted">
            Graduated {s.graduations} time{s.graduations === 1 ? "" : "s"} ·{" "}
            {s.alumniEarned.toLocaleString()} points ever earned = +
            {Math.round(s.alumniEarned * ALUMNI_BONUS * 100)}% production.
            Points come from all-time offerings; graduating later earns more.
          </p>
        </div>
        <div className="alumni-cta">
          <small>THIS RUN</small>
          <strong>{preview.pending.toLocaleString()} points available</strong>
          <div className="meter thin">
            <i style={{ width: `${preview.progress * 100}%` }} />
          </div>
          <button
            className="primary"
            disabled={!preview.canGraduate}
            onClick={onGraduate}
          >
            <GraduationCap size={18} /> Review graduation
          </button>
        </div>
      </div>
      <ul className="prestige-list">
        {PRESTIGE.map((p) => {
          const level = s.prestige[p.id] || 0;
          const max = level >= p.costs.length;
          const cost = p.costs[level];
          return (
            <li key={p.id}>
              <div>
                <strong>{p.name}</strong>
                <p>{p.description}</p>
                <small>
                  Level {level}/{p.costs.length}
                  {p.effects.length
                    ? " · per level: " +
                      p.effects.map(describeEffect).join(", ")
                    : ""}
                </small>
              </div>
              <button
                disabled={max || s.alumniPoints < cost}
                onClick={() => {
                  if (buyPrestige(s, p.id)) onChange();
                }}
              >
                {max ? (
                  <>
                    <Check size={16} /> Maxed
                  </>
                ) : (
                  `${cost} point${cost === 1 ? "" : "s"}`
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function StatsPage({ s, rates }: { s: ClickerState; rates: Rates }) {
  const rows: [string, string][] = [
    ["Total offerings generated (all-time)", formatNumber(s.lifetime)],
    ["Offerings this run", formatNumber(s.runEarned)],
    ["Current offerings", formatNumber(s.offerings)],
    ["Offerings per second", formatNumber(rates.cps, { decimals: 1 })],
    ["Total manual clicks", s.clicks.toLocaleString()],
    ["Offerings from clicking", formatNumber(s.clickEarned)],
    ["Offerings from automation", formatNumber(s.autoEarned)],
    ["Total offline earnings", formatNumber(s.offlineEarned)],
    ["Generators purchased", s.generatorsBought.toLocaleString()],
    ["Upgrades purchased", s.upgradesBought.toLocaleString()],
    ["Time played", formatDuration(s.playTime)],
    ["Golden Testudos clicked", s.goldenClicked.toLocaleString()],
    ["Random events experienced", s.eventsSeen.toLocaleString()],
    [
      "Collectibles unlocked",
      `${s.collectibles.length}/${COLLECTIBLES.length}`,
    ],
    ["Graduations", s.graduations.toLocaleString()],
    ["Alumni Points earned", s.alumniEarned.toLocaleString()],
    [
      "Highest production rate",
      `${formatNumber(s.highestCps, { decimals: 1 })}/s`,
    ],
    ["Highest offering balance", formatNumber(s.highestBalance)],
  ];
  const total = rates.cps.max(1e-9);
  return (
    <section className="clicker-page">
      <div className="clicker-page-head">
        <div>
          <p className="kicker">THE NUMBERS</p>
          <h2>{RANKS[rankIndex(s)].name}</h2>
        </div>
      </div>
      <div className="clicker-stats-grid">
        <dl className="clicker-stats">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <div className="campus-card">
          <h3>Production breakdown</h3>
          <table className="breakdown">
            <thead>
              <tr>
                <th>Generator</th>
                <th>Owned</th>
                <th>Per second</th>
                <th>Share</th>
              </tr>
            </thead>
            <tbody>
              {GENERATORS.filter((g) => s.generators[g.id] > 0)
                .sort((a, b) =>
                  rates.perGenerator[b.id].gt(rates.perGenerator[a.id])
                    ? 1
                    : -1,
                )
                .map((g) => (
                  <tr key={g.id}>
                    <td>
                      <Sprite rows={g.sprite} size={20} /> {g.name}
                    </td>
                    <td>{s.generators[g.id]}</td>
                    <td>
                      {formatNumber(rates.perGenerator[g.id], {
                        short: true,
                        decimals: 1,
                      })}
                    </td>
                    <td>
                      {Math.round(
                        rates.perGenerator[g.id].div(total).toNumber() * 100,
                      )}
                      %
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          <p className="muted">
            Collectibles +{Math.round(rates.collectibleBonus * 100)}% · Alumni +
            {Math.round(rates.alumniBonus * 100)}% · Offline{" "}
            {Math.round(rates.offlineRate * 100)}% for up to{" "}
            {rates.offlineHours}h
          </p>
        </div>
      </div>
    </section>
  );
}

export function OptionsPage({
  s,
  onChange,
  onSave,
  onReplace,
}: {
  s: ClickerState;
  onChange: () => void;
  onSave: () => void;
  onReplace: (next: ClickerState, message: string) => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingImport, setPendingImport] = useState<ClickerState | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const rank = rankIndex(s);
  function tryImport(text: string) {
    try {
      setPendingImport(importSave(text));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <section className="clicker-page options-page">
      <div className="clicker-page-head">
        <div>
          <p className="kicker">OPTIONS & SAVES</p>
          <h2>Your save, your call.</h2>
          <p className="muted">
            Progress saves automatically every few seconds and when you leave
            the page. This save lives in this browser and can be edited by its
            owner, so it's personal progress, not an official competitive
            record.
          </p>
        </div>
      </div>
      <div className="options-grid">
        <div className="campus-card">
          <h3>Sound & motion</h3>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={s.settings.sound}
              onChange={(e) => {
                s.settings.sound = e.target.checked;
                onChange();
              }}
            />
            Sound effects
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={s.settings.particles}
              onChange={(e) => {
                s.settings.particles = e.target.checked;
                onChange();
              }}
            />
            Particles and click animations
          </label>
          <p className="muted">
            The site-wide "Reduce animations" setting also turns these off.
          </p>
        </div>
        <div className="campus-card">
          <h3>Background</h3>
          <div className="background-picker">
            {BACKGROUNDS.map((b) => {
              const unlocked = b.rank <= rank;
              return (
                <button
                  key={b.id}
                  disabled={!unlocked}
                  className={s.settings.background === b.id ? "selected" : ""}
                  onClick={() => {
                    s.settings.background = b.id;
                    onChange();
                  }}
                  title={unlocked ? b.name : `Unlocks at ${RANKS[b.rank].name}`}
                >
                  <Scene id={b.id} />
                  <span>{unlocked ? b.name : RANKS[b.rank].name}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="campus-card">
          <h3>Save file</h3>
          <div className="button-row left">
            <button onClick={onSave}>
              <Save size={16} /> Save now
            </button>
            <button
              onClick={() =>
                downloadText(
                  exportSave(s),
                  `testudo-clicker-${new Date().toISOString().slice(0, 10)}.txt`,
                )
              }
            >
              <Download size={16} /> Export save
            </button>
            <button onClick={() => file.current?.click()}>
              <Upload size={16} /> Import file
            </button>
            <input
              ref={file}
              type="file"
              accept=".txt,.json,text/plain,application/json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) tryImport(await f.text());
                e.target.value = "";
              }}
            />
          </div>
          <label className="paste-label" htmlFor="save-code">
            Or paste a save code
          </label>
          <textarea
            id="save-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            rows={3}
          />
          <button onClick={() => tryImport(code)} disabled={!code.trim()}>
            Load pasted save
          </button>
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="campus-card danger-zone">
          <h3>Start over</h3>
          <p className="muted">
            Erase every offering, generator, achievement, and collectible in
            Testudo Clicker. Other games are not affected.
          </p>
          <button className="danger" onClick={() => setConfirmReset(true)}>
            <RotateCcw size={16} /> Reset progress
          </button>
        </div>
      </div>
      {pendingImport && (
        <div className="modal-backdrop">
          <section
            className="modal small-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-title"
          >
            <button
              className="modal-close icon-button"
              aria-label="Close import confirmation"
              onClick={() => setPendingImport(null)}
            >
              <X />
            </button>
            <h2 id="import-title">Replace your current save?</h2>
            <p>
              The imported save has {formatNumber(pendingImport.lifetime)}{" "}
              all-time offerings and {pendingImport.graduations} graduations.
              Your current save will be replaced. Export it first if you want a
              backup.
            </p>
            <div className="button-row">
              <button onClick={() => setPendingImport(null)}>Cancel</button>
              <button
                className="primary"
                onClick={() => {
                  onReplace(pendingImport, "Save imported.");
                  setPendingImport(null);
                  setCode("");
                }}
              >
                Import save
              </button>
            </div>
          </section>
        </div>
      )}
      {confirmReset && (
        <div className="modal-backdrop">
          <section
            className="modal small-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-title"
          >
            <button
              className="modal-close icon-button"
              aria-label="Close reset confirmation"
              onClick={() => setConfirmReset(false)}
            >
              <X />
            </button>
            <h2 id="reset-title">Reset Testudo Clicker?</h2>
            <p>
              This permanently erases your Testudo Clicker progress on this
              device. It can't be undone.
            </p>
            <div className="button-row">
              <button onClick={() => setConfirmReset(false)}>
                Keep my progress
              </button>
              <button
                className="primary"
                onClick={() => {
                  resetClicker();
                  const fresh = newState();
                  fresh.settings = { ...s.settings };
                  onReplace(fresh, "Progress reset. A new turtle awaits.");
                  setConfirmReset(false);
                }}
              >
                Reset everything
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
