import { readJSON, writeJSON } from "../storage";
export const CONSENT_KEY = "terp-arcade:analytics-consent:v1";
export const CONSENT_EVENT = "terp-arcade:consent";
export type Consent = "accepted" | "declined";
export const analyticsConsent = () =>
  readJSON<Consent | null>(CONSENT_KEY, null);
export type EventProps = Record<string, string | number | boolean | undefined>;
const ALLOWED = new Set([
  "game",
  "mode",
  "score",
  "duration",
  "rounds_completed",
  "device",
  "challenge_type",
  "completion_status",
  "rules_version",
  "count",
  "generator",
  "upgrade",
  "rank",
  "achievement",
  "source",
  "format",
  "reason",
  "streak",
  "normalized_score",
  "session_id",
  "first_game",
  "challenge_id",
]);
export function safeProperties(props: EventProps = {}) {
  return Object.fromEntries(
    Object.entries(props).filter(
      ([k, v]) =>
        ALLOWED.has(k) &&
        v !== undefined &&
        (typeof v === "boolean" ||
          (typeof v === "number" && Number.isFinite(v)) ||
          (typeof v === "string" && v.length <= 100)),
    ),
  );
}
type Provider = {
  capture: (event: string, props: EventProps) => void;
  opt_out_capturing?: () => void;
  opt_in_capturing?: (options?: object) => void;
};
let provider: Provider | null = null;
let loading: Promise<void> | null = null;
const once = new Set<string>();
let sessionStarted = false;
let sessionId: string | undefined;
export function acquisitionSource() {
  const params = new URLSearchParams(location.search || "");
  if (params.has("ref")) return "referral";
  if (location.hash?.startsWith("#challenge=")) return "friend";
  const campaign = (params.get("utm_source") || "").toLowerCase();
  if (
    [
      "instagram",
      "discord",
      "groupme",
      "snapchat",
      "facebook",
      "tiktok",
    ].includes(campaign)
  )
    return "social";
  try {
    const referrer = typeof document === "undefined" ? "" : document.referrer;
    if (!referrer) return "direct";
    const host = new URL(referrer).hostname;
    if (host === location.hostname) return "internal";
    if (/(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com)$/.test(host))
      return "search";
    if (
      /(^|\.)(instagram\.com|discord\.com|groupme\.com|snapchat\.com|facebook\.com|t\.co|tiktok\.com)$/.test(
        host,
      )
    )
      return "social";
    return "other";
  } catch {
    return "other";
  }
}
const eligible = () =>
  import.meta.env.PROD &&
  import.meta.env.VITE_ENABLE_ANALYTICS === "true" &&
  typeof window !== "undefined" &&
  !navigator.webdriver &&
  !["localhost", "127.0.0.1"].includes(location.hostname) &&
  analyticsConsent() === "accepted";
async function startProvider() {
  if (!eligible() || provider) return;
  if (!import.meta.env.VITE_POSTHOG_KEY) return;
  loading ||= (async () => {
    try {
      const { default: posthog } = await import("posthog-js");
      if (!eligible()) return;
      posthog.init(import.meta.env.VITE_POSTHOG_KEY, {
        api_host:
          import.meta.env.VITE_POSTHOG_HOST || "https://us.i.posthog.com",
        autocapture: false,
        capture_pageview: false,
        capture_pageleave: false,
        capture_dead_clicks: false,
        rageclick: false,
        disable_session_recording: true,
        disable_surveys: true,
        capture_exceptions: false,
        capture_heatmaps: false,
        capture_performance: false,
        advanced_disable_flags: true,
        person_profiles: "never",
        persistence: "memory",
        opt_out_capturing_by_default: true,
        opt_out_persistence_by_default: true,
        ip: false,
        before_send: (event) => {
          if (!event || !eligible()) return null;
          for (const key of [
            "$current_url",
            "$referrer",
            "$initial_current_url",
            "$initial_referrer",
            "$pathname",
            "$ip",
          ])
            delete event.properties[key];
          return event;
        },
      });
      if (!eligible()) return;
      posthog.opt_in_capturing({ captureEventName: false });
      let anonymous = readJSON<string | null>(
        "terp-arcade:analytics-id:v1",
        null,
      );
      if (!anonymous || !/^[a-f0-9-]{36}$/.test(anonymous)) {
        anonymous = crypto.randomUUID();
        writeJSON("terp-arcade:analytics-id:v1", anonymous);
      }
      posthog.identify(anonymous);
      provider = posthog as Provider;
    } catch {
      /* Optional analytics never block the arcade. */
    }
  })().finally(() => {
    loading = null;
  });
  await loading;
}
export function track(event: string, props: EventProps = {}, dedupe?: string) {
  if (!eligible()) return;
  if (dedupe && once.has(dedupe)) return;
  if (dedupe) once.add(dedupe);
  const clean = safeProperties({
    ...props,
    ...(sessionId ? { session_id: sessionId } : {}),
    device: innerWidth < 700 ? "mobile" : "desktop",
  });
  void startProvider().then(() => {
    if (eligible())
      try {
        provider?.capture(event, clean);
      } catch {
        /* no-op */
      }
  });
}
export function trackChallenge(
  event: string,
  challenge: { seed: string; game: string; mode: string },
  props: EventProps = {},
) {
  if (!eligible()) return;
  void crypto.subtle
    .digest("SHA-256", new TextEncoder().encode(challenge.seed))
    .then((bytes) => {
      const fingerprint = Array.from(new Uint8Array(bytes), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
      track(
        event,
        {
          game: challenge.game,
          mode: challenge.mode,
          challenge_type: "friend",
          challenge_id: fingerprint,
          ...props,
        },
        event +
          ":" +
          fingerprint +
          (event.endsWith("completed")
            ? ":" + String(props.duration || "")
            : ""),
      );
    })
    .catch(() => {});
}
export function setAnalyticsConsent(value: Consent) {
  writeJSON(CONSENT_KEY, value);
  if (value === "declined") {
    try {
      provider?.opt_out_capturing?.();
    } catch {
      /* no-op */
    }
    once.clear();
    try {
      localStorage.removeItem("terp-arcade:analytics-id:v1");
    } catch {
      /* privacy choice still applies */
    }
  }
  window.dispatchEvent(new Event(CONSENT_EVENT));
  if (value === "accepted") {
    try {
      provider?.opt_in_capturing?.({ captureEventName: false });
    } catch {
      /* no-op */
    }
    void startProvider();
  }
}
export function bootstrapAnalytics() {
  if (!eligible() || sessionStarted) return;
  sessionStarted = true;
  const key = "terp-arcade:visited:v1";
  const returning = readJSON(key, false);
  writeJSON(key, true);
  const id = crypto.randomUUID();
  sessionId = id;
  const startedAt = Date.now();
  track(
    "session_started",
    { session_id: id, source: acquisitionSource() },
    "session:" + id,
  );
  track(
    returning ? "returning_player" : "first_time_player",
    {},
    "visitor:" + id,
  );
  const end = () =>
    track(
      "session_ended",
      { session_id: id, duration: Math.round((Date.now() - startedAt) / 1000) },
      "session-ended:" + id,
    );
  if (["", "#home", "#games"].includes(location.hash))
    track("homepage_viewed", {}, "homepage:" + location.pathname);
  window.addEventListener("pagehide", end, { once: true });
}
export function trackGameStart(game: string, mode: string, id: string) {
  let firstGame: string | undefined;
  if (eligible()) {
    firstGame = readJSON<string | undefined>(
      "terp-arcade:analytics-first-game:v1",
      undefined,
    );
    if (!firstGame) {
      firstGame = game;
      writeJSON("terp-arcade:analytics-first-game:v1", game);
    }
  }
  track(
    "game_started",
    {
      game,
      mode,
      first_game: firstGame,
      challenge_type:
        mode === "daily" ? "daily" : mode === "friend" ? "friend" : "regular",
    },
    "start:" + id,
  );
}
export function trackGameEnd(
  game: string,
  mode: string,
  id: string,
  score: number,
  rounds: number,
  duration: number,
) {
  track(
    "game_completed",
    {
      game,
      mode,
      score,
      rounds_completed: rounds,
      duration,
      completion_status: "completed",
    },
    "end:" + id,
  );
  if (mode === "daily")
    track("daily_game_completed", { game, score }, "daily-end:" + id);
  window.dispatchEvent(
    new CustomEvent("terp-arcade:game-completed", {
      detail: { game, mode, id, score },
    }),
  );
}
