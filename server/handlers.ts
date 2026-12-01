import type { Command, Store } from "./store.js";
import {
  InvalidSubmission,
  formatLog,
  log10Of,
  verifyDetective,
  verifyTerpGuessr,
  weekStart,
} from "./verify.js";
import { cleanName, nameError, nameKey } from "../src/platform/names.js";
import { easternDay } from "../src/logic.js";

export type Route =
  | "players"
  | "scores"
  | "leaderboard"
  | "save"
  | "daily"
  | "groups"
  | "referrals"
  | "admin";

const BACKUP_KEYS = [
  "terpguessr:stats:v1",
  "campus-detective:stats:v1",
  "testudo-clicker:save:v1",
  "campus-games:reduced-motion",
  "terp-arcade:daily:v1",
  "terp-arcade:friends:v1",
];
const MAX_BODY = 950_000;
const DAY_SECONDS = 86400;

export const json = (
  data: unknown,
  status = 200,
  headers: Record<string, string> = {},
) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
export const error = (status: number, message: string) =>
  json({ error: message }, status);

function randomString(bytes: number) {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...data))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}
const randomId = () =>
  [...crypto.getRandomValues(new Uint8Array(8))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
async function sha256(text: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function clientIp(req: Request) {
  return (
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    "local"
  );
}

export async function limited(
  store: Store,
  key: string,
  max: number,
  seconds: number,
) {
  const [count] = (await store.pipeline([
    ["INCR", `rl:${key}`],
    ["EXPIRE", `rl:${key}`, seconds],
  ])) as [number];
  return Number(count) > max;
}

export async function readBody(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (text.length > MAX_BODY)
    throw new InvalidSubmission("Request is too large.");
  try {
    const value = JSON.parse(text || "{}");
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new Error();
    return value;
  } catch {
    throw new InvalidSubmission("Request body must be a JSON object.");
  }
}

function parseCode(value: string | null | undefined) {
  const m = /^(?:Bearer\s+)?([0-9a-f]{16})\.([A-Za-z0-9_-]{20,64})$/.exec(
    (value || "").trim(),
  );
  return m ? { id: m[1], token: m[2] } : null;
}

export async function authenticate(store: Store, credentials: string | null) {
  const code = parseCode(credentials);
  if (!code) return null;
  const [name, hash] = (
    await store.pipeline([["HMGET", `player:${code.id}`, "name", "tokenHash"]])
  )[0] as [string | null, string | null];
  if (!name || !hash || hash !== (await sha256(code.token))) return null;
  return { id: code.id, name, token: code.token };
}

// ---------- players ----------
async function players(req: Request, store: Store, now: number) {
  if (req.method !== "POST") return error(405, "Use POST.");
  const body = await readBody(req);
  const ip = clientIp(req);
  if (body.action === "register") {
    // Generous, and only successful sign-ups count: many students share one
    // campus network address, and a taken name shouldn't use up the allowance.
    const [created] = await store.pipeline([["GET", `rl:reg:${ip}`]]);
    if (Number(created) >= 200)
      return error(
        429,
        "Too many new players from this network. Try again later.",
      );
    const name = cleanName(String(body.name ?? ""));
    const problem = nameError(name);
    if (problem) return error(422, problem);
    const id = randomId();
    const token = randomString(24);
    const [claimed] = await store.pipeline([
      ["SET", `name:${nameKey(name)}`, id, "NX"],
    ]);
    if (claimed === null) return error(409, "That name is taken. Try another.");
    await store.pipeline([
      [
        "HSET",
        `player:${id}`,
        "name",
        name,
        "tokenHash",
        await sha256(token),
        "createdAt",
        String(now),
      ],
      ["INCR", `rl:reg:${ip}`],
      ["EXPIRE", `rl:reg:${ip}`, 3600],
    ]);
    return json({ playerId: id, token, name }, 201);
  }
  if (body.action === "restore") {
    if (await limited(store, `restore:${ip}`, 12, 600))
      return error(429, "Too many attempts. Try again in a few minutes.");
    const player = await authenticate(store, String(body.code ?? ""));
    if (!player) return error(404, "That player code wasn't recognized.");
    const [save] = await store.pipeline([["GET", `save:${player.id}`]]);
    return json({
      playerId: player.id,
      token: player.token,
      name: player.name,
      save: typeof save === "string" ? JSON.parse(save) : null,
    });
  }
  if (body.action === "rename") {
    const player = await authenticate(store, req.headers.get("authorization"));
    if (!player) return error(401, "Sign in again with your player code.");
    if (await limited(store, `rename:${player.id}`, 5, 3600))
      return error(429, "Too many name changes. Try again later.");
    const name = cleanName(String(body.name ?? ""));
    const problem = nameError(name);
    if (problem) return error(422, problem);
    if (nameKey(name) !== nameKey(player.name)) {
      const [claimed] = await store.pipeline([
        ["SET", `name:${nameKey(name)}`, player.id, "NX"],
      ]);
      if (claimed === null)
        return error(409, "That name is taken. Try another.");
      await store.pipeline([["DEL", `name:${nameKey(player.name)}`]]);
    }
    await store.pipeline([["HSET", `player:${player.id}`, "name", name]]);
    return json({ name });
  }
  return error(400, "Unknown action.");
}

// ---------- cloud backup ----------
async function save(req: Request, store: Store) {
  const player = await authenticate(store, req.headers.get("authorization"));
  if (!player) return error(401, "Player code required.");
  if (req.method === "GET") {
    const [value] = await store.pipeline([["GET", `save:${player.id}`]]);
    return json({ save: typeof value === "string" ? JSON.parse(value) : null });
  }
  if (req.method !== "PUT") return error(405, "Use GET or PUT.");
  if (await limited(store, `save:${player.id}`, 60, 3600))
    return error(429, "Backing up too often.");
  const body = await readBody(req);
  const input = body.save as Record<string, unknown>;
  if (!input || typeof input !== "object") return error(422, "Missing save.");
  const clean: Record<string, string> = {};
  for (const key of BACKUP_KEYS)
    if (typeof input[key] === "string") clean[key] = input[key] as string;
  const text = JSON.stringify(clean);
  if (text.length > 900_000)
    return error(413, "Your saved history is too large to back up.");
  await store.pipeline([["SET", `save:${player.id}`, text]]);
  return json({ ok: true, bytes: text.length });
}

// ---------- scores ----------
const PREFIX = { terpguessr: "tg", detective: "cd" } as const;

async function scores(req: Request, store: Store, now: number) {
  if (req.method !== "POST") return error(405, "Use POST.");
  const player = await authenticate(store, req.headers.get("authorization"));
  if (!player) return error(401, "Player code required.");
  if (await limited(store, `score:${player.id}`, 40, 600))
    return error(429, "Too many submissions. Slow down a little.");
  const body = await readBody(req);

  if (body.game === "clicker") return clicker(body, player.id, store, now);

  const verified =
    body.game === "terpguessr"
      ? verifyTerpGuessr(body, now)
      : body.game === "detective"
        ? verifyDetective(body, now)
        : null;
  if (!verified) return error(400, "Unknown game.");
  const p = PREFIX[verified.game];
  const gameId = typeof body.id === "string" ? body.id.slice(0, 64) : "";
  if (gameId) {
    const [fresh] = await store.pipeline([
      ["SET", `sub:${player.id}:${gameId}`, "1", "NX", "EX", 30 * DAY_SECONDS],
    ]);
    if (fresh === null)
      return json({
        accepted: false,
        score: verified.score,
        reason: "Already submitted.",
      });
  }
  let board: string;
  if (verified.mode === "daily") {
    const [first] = await store.pipeline([
      [
        "SET",
        `daily:${p}:${verified.day}:${player.id}`,
        "1",
        "NX",
        "EX",
        10 * DAY_SECONDS,
      ],
    ]);
    if (first === null)
      return json({
        accepted: false,
        score: verified.score,
        reason: "Only your first daily attempt counts.",
      });
    board = `lb:${p}:daily:${verified.day}`;
    const week = `lb:${p}:week:${weekStart(verified.day)}`;
    await store.pipeline([
      ["ZADD", board, verified.score, player.id],
      ["EXPIRE", board, 45 * DAY_SECONDS],
      ["ZINCRBY", week, verified.score, player.id],
      ["EXPIRE", week, 120 * DAY_SECONDS],
    ]);
  } else {
    board = `lb:${p}:best`;
    await store.pipeline([["ZADD", board, "GT", verified.score, player.id]]);
  }
  const [rank, players] = await store.pipeline([
    ["ZREVRANK", board, player.id],
    ["ZCARD", board],
  ]);
  return json({
    accepted: true,
    score: verified.score,
    rank: rank === null ? null : Number(rank) + 1,
    players: Number(players) || null,
  });
}

async function clicker(
  body: Record<string, unknown>,
  id: string,
  store: Store,
  now: number,
) {
  const log = log10Of(body.lifetime);
  const int = (v: unknown, max: number) =>
    Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max
      ? (v as number)
      : null;
  const graduations = int(body.graduations, 100000);
  const achievements = int(body.achievements, 500);
  const collectibles = int(body.collectibles, 500);
  if (
    log === null ||
    graduations === null ||
    achievements === null ||
    collectibles === null
  )
    return error(422, "Invalid progress report.");
  const [createdAt, previous] = (await store.pipeline([
    ["HGET", `player:${id}`, "createdAt"],
    ["HGET", `tc:${id}`, "log"],
  ])) as [string | null, string | null];
  // Self-reported progress gets a generous plausibility ceiling based on how
  // long the player has existed. It stops obvious edits, not careful ones.
  const hours = Math.max(0, (now - Number(createdAt || now)) / 3600_000);
  const ceiling = 10 + 3.2 * Math.sqrt(hours) + hours / 24;
  if (log > ceiling)
    return json({
      accepted: false,
      reason: "That progress is faster than the game allows.",
    });
  const commands: Command[] = [
    ["ZADD", "lb:tc:grads", "GT", graduations, id],
    ["ZADD", "lb:tc:ach", "GT", achievements, id],
  ];
  if (previous === null || log >= Number(previous))
    commands.push(
      ["ZADD", "lb:tc:lifetime", "GT", log, id],
      ["HSET", `tc:${id}`, "log", String(log), "at", String(now)],
    );
  await store.pipeline(commands);
  return json({ accepted: true });
}

// ---------- leaderboards ----------
interface BoardDef {
  key: (day: string) => string;
  title: string;
  period?: (day: string) => string;
  verified: boolean;
  display?: (score: number) => string;
}
const BOARDS: Record<string, BoardDef> = {
  "arcade-daily": {
    key: (d) => `lb:arcade:daily:${d}`,
    title: "Daily Terp Challenge · Today",
    period: (d) => d,
    verified: false,
  },
  "arcade-week": {
    key: (d) => `lb:arcade:week:${weekStart(d)}`,
    title: "Daily Terp Challenge · Weekly total",
    period: (d) => `Week of ${weekStart(d)}`,
    verified: false,
  },
  "arcade-month": {
    key: (d) => `lb:arcade:month:${d.slice(0, 7)}`,
    title: "Daily Terp Challenge · Monthly total",
    period: (d) => d.slice(0, 7),
    verified: false,
  },
  "arcade-completions": {
    key: () => `lb:arcade:completions`,
    title: "Daily Terp Challenge · All-time completions",
    verified: false,
  },
  "arcade-streak": {
    key: () => `lb:arcade:streak`,
    title: "Daily Terp Challenge · Longest streaks",
    verified: false,
  },
  "tg-daily": {
    key: (d) => `lb:tg:daily:${d}`,
    title: "TerpGuessr · Today's daily",
    period: (d) => d,
    verified: true,
  },
  "tg-week": {
    key: (d) => `lb:tg:week:${weekStart(d)}`,
    title: "TerpGuessr · Daily total this week",
    period: (d) => `Week of ${weekStart(d)}`,
    verified: true,
  },
  "tg-best": {
    key: () => "lb:tg:best",
    title: "TerpGuessr · All-time best five-round game",
    verified: true,
  },
  "cd-daily": {
    key: (d) => `lb:cd:daily:${d}`,
    title: "Campus Detective · Today's daily mystery",
    period: (d) => d,
    verified: false,
  },
  "cd-week": {
    key: (d) => `lb:cd:week:${weekStart(d)}`,
    title: "Campus Detective · Daily total this week",
    period: (d) => `Week of ${weekStart(d)}`,
    verified: false,
  },
  "cd-best": {
    key: () => "lb:cd:best",
    title: "Campus Detective · All-time best five-case game",
    verified: false,
  },
  "tc-lifetime": {
    key: () => "lb:tc:lifetime",
    title: "Testudo Clicker · Lifetime offerings",
    verified: false,
    display: formatLog,
  },
  "tc-grads": {
    key: () => "lb:tc:grads",
    title: "Testudo Clicker · Graduations",
    verified: false,
  },
  "tc-ach": {
    key: () => "lb:tc:ach",
    title: "Testudo Clicker · Achievements",
    verified: false,
  },
};

async function leaderboard(req: Request, store: Store, now: number) {
  if (req.method !== "GET") return error(405, "Use GET.");
  const url = new URL(req.url, "http://local");
  const name = url.searchParams.get("board") || "tg-daily";
  const def = BOARDS[name];
  if (!def) return error(404, "Unknown leaderboard.");
  const day = easternDay(new Date(now));
  const key = def.key(day);
  const viewer = parseCode(req.headers.get("authorization"))?.id;
  const [range, total, myRank, myScore] = await store.pipeline([
    ["ZRANGE", key, 0, 24, "REV", "WITHSCORES"],
    ["ZCARD", key],
    ...(viewer
      ? [
          ["ZREVRANK", key, viewer] as Command,
          ["ZSCORE", key, viewer] as Command,
        ]
      : []),
  ]);
  const flat = (range as string[]) || [];
  const rows: { id: string; score: number }[] = [];
  for (let i = 0; i < flat.length; i += 2)
    rows.push({ id: flat[i], score: Number(flat[i + 1]) });
  const ids = [
    ...new Set([
      ...rows.map((r) => r.id),
      ...(viewer && myRank !== null ? [viewer] : []),
    ]),
  ];
  const names = ids.length
    ? ((await store.pipeline(
        ids.map((id) => ["HGET", `player:${id}`, "name"]),
      )) as (string | null)[])
    : [];
  const nameOf = new Map(ids.map((id, i) => [id, names[i] || "Former player"]));
  const show =
    def.display || ((n: number) => Math.round(n).toLocaleString("en-US"));
  const entries = rows.map((r, i) => ({
    rank: i + 1,
    name: nameOf.get(r.id)!,
    score: r.score,
    display: show(r.score),
    you: r.id === viewer || undefined,
  }));
  const you =
    viewer && myRank !== null && myRank !== undefined
      ? {
          rank: Number(myRank) + 1,
          name: nameOf.get(viewer)!,
          score: Number(myScore),
          display: show(Number(myScore)),
          you: true,
        }
      : null;
  return json(
    {
      board: name,
      title: def.title,
      period: def.period?.(day),
      verified: def.verified,
      entries,
      you,
      total: Number(total) || 0,
    },
    200,
    // Anonymous reads can be briefly cached at the edge to save database calls.
    viewer
      ? {}
      : { "cache-control": "public, s-maxage=20, stale-while-revalidate=60" },
  );
}

export async function handle(
  route: Route,
  req: Request,
  store: Store | null,
  now = Date.now(),
) {
  if (!store)
    return error(
      503,
      "The leaderboard database isn't connected yet. See README → Deploy on Vercel.",
    );
  try {
    switch (route) {
      case "daily":
      case "groups":
      case "referrals":
      case "admin":
        return await (
          await import("./arcade.js")
        ).handleArcade(route, req, store, now);
      case "players":
        return await players(req, store, now);
      case "scores":
        return await scores(req, store, now);
      case "leaderboard":
        return await leaderboard(req, store, now);
      case "save":
        return await save(req, store);
    }
  } catch (e) {
    if (e instanceof InvalidSubmission) return error(422, e.message);
    console.error(e);
    return error(500, "Something went wrong. Please try again.");
  }
}
