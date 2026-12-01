import type { Store } from "./store.js";
import { authenticate, error, json, limited, readBody } from "./handlers.js";
import { easternDay } from "../src/logic.js";
import { weekStart } from "./verify.js";
import {
  replaySprint,
  sprintScore,
  type SprintAction,
} from "../src/platform/sprint.js";
const DAY = 86400;
const id = () => crypto.randomUUID().replaceAll("-", "");
const previousDay = (day: string) =>
  new Date(Date.parse(day + "T12:00:00Z") - 86400000)
    .toISOString()
    .slice(0, 10);
export const COMMIT_DAILY = `-- terp-arcade-daily-v1
local old = redis.call('GET',KEYS[1])
if old then return old end
redis.call('SET',KEYS[1],ARGV[1],'EX',31536000)
redis.call('ZADD',KEYS[2],ARGV[2],ARGV[3])
redis.call('ZINCRBY',KEYS[3],ARGV[2],ARGV[3])
redis.call('ZINCRBY',KEYS[4],ARGV[2],ARGV[3])
redis.call('ZINCRBY',KEYS[5],1,ARGV[3])
local last=redis.call('HGET',KEYS[7],'last')
local streak=1
if last==ARGV[5] then streak=tonumber(redis.call('HGET',KEYS[7],'streak') or '0')+1 end
if not last or last<ARGV[4] then
 redis.call('HSET',KEYS[7],'last',ARGV[4],'streak',streak)
 redis.call('ZADD',KEYS[6],'GT',streak,ARGV[3])
end
redis.call('EXPIRE',KEYS[2],3888000)
redis.call('EXPIRE',KEYS[3],10368000)
redis.call('EXPIRE',KEYS[4],31536000)
return ARGV[1]`;
export async function syncCombined(
  store: Store,
  playerId: string,
  day: string,
) {
  const [tg, cd, tc] = await store.pipeline([
    ["ZSCORE", `lb:tg:daily:${day}`, playerId],
    ["ZSCORE", `lb:cd:daily:${day}`, playerId],
    ["GET", `arcade:sprint:${day}:${playerId}`],
  ]);
  const sprint =
    typeof tc === "string" ? (JSON.parse(tc) as { score: number }) : null;
  const parts = {
    terpguessr: tg === null ? null : Math.round(Number(tg) / 25),
    detective: cd === null ? null : Math.round(Number(cd) / 5),
    clicker: sprint?.score ?? null,
  };
  if (Object.values(parts).some((v) => v === null))
    return {
      complete: false,
      total: Object.values(parts).reduce<number>((s, v) => s + (v ?? 0), 0),
      parts,
      verification: "Includes locally reported play",
    };
  const total = Object.values(parts).reduce<number>((s, v) => s + (v ?? 0), 0);
  const receipt = {
    complete: true,
    day,
    total,
    parts,
    verification:
      "Server-calculated total; photo and detective play are locally reported",
  };
  const keys = [
    `arcade:receipt:${day}:${playerId}`,
    `lb:arcade:daily:${day}`,
    `lb:arcade:week:${weekStart(day)}`,
    `lb:arcade:month:${day.slice(0, 7)}`,
    "lb:arcade:completions",
    "lb:arcade:streak",
    `arcade:history:${playerId}`,
  ];
  const [saved] = await store.pipeline([
    [
      "EVAL",
      COMMIT_DAILY,
      keys.length,
      ...keys,
      JSON.stringify(receipt),
      total,
      playerId,
      day,
      previousDay(day),
    ],
  ]);
  return JSON.parse(String(saved)) as typeof receipt;
}
async function daily(
  req: Request,
  store: Store,
  now: number,
  player: { id: string },
) {
  const today = easternDay(new Date(now));
  if (req.method === "GET") {
    const day = new URL(req.url).searchParams.get("day") || today;
    if (day !== today && day !== previousDay(today))
      return error(422, "Choose today or yesterday.");
    return json(await syncCombined(store, player.id, day));
  }
  if (req.method !== "POST") return error(405, "Use GET or POST.");
  const body = await readBody(req);
  if (await limited(store, `arcade-daily:${player.id}`, 30, 600))
    return error(429, "Too many attempts. Try again shortly.");
  if (body.action === "start") {
    const ticket = id();
    await store.pipeline([
      [
        "SET",
        `arcade:ticket:${ticket}`,
        JSON.stringify({ id: player.id, day: today, startedAt: now }),
        "EX",
        900,
      ],
    ]);
    return json({ ticket, day: today, startedAt: now, rulesVersion: 1 });
  }
  if (
    body.action !== "finish" ||
    typeof body.ticket !== "string" ||
    !/^[a-f0-9]{32}$/.test(body.ticket)
  )
    return error(422, "Invalid sprint attempt.");
  const [raw] = await store.pipeline([["GET", `arcade:ticket:${body.ticket}`]]);
  if (typeof raw !== "string")
    return error(
      422,
      "That sprint attempt expired. Your device result remains available.",
    );
  const ticket = JSON.parse(raw) as {
    id: string;
    day: string;
    startedAt: number;
  };
  if (ticket.id !== player.id)
    return error(403, "This is another player’s sprint.");
  if (now - ticket.startedAt < 60000 || now - ticket.startedAt > 15 * 60000)
    return error(422, "The sprint must run for the full 60 seconds.");
  let replay;
  try {
    replay = replaySprint(body.actions as SprintAction[]);
  } catch (e) {
    return error(422, (e as Error).message);
  }
  const result = {
    score: sprintScore(replay.earned),
    offerings: replay.earned / 1000,
    day: ticket.day,
    verification: "Server-replayed action journal",
  };
  const [first] = await store.pipeline([
    [
      "SET",
      `arcade:sprint:${ticket.day}:${player.id}`,
      JSON.stringify(result),
      "NX",
      "EX",
      370 * DAY,
    ],
  ]);
  const [canonical] = await store.pipeline([
    ["GET", `arcade:sprint:${ticket.day}:${player.id}`],
  ]);
  return json({
    accepted: first !== null,
    result: JSON.parse(String(canonical)),
    combined: await syncCombined(store, player.id, ticket.day),
  });
}
async function groups(
  req: Request,
  store: Store,
  now: number,
  player: { id: string; name: string },
) {
  if (req.method === "POST") {
    if (await limited(store, `groups:${player.id}`, 12, 3600))
      return error(429, "Too many group changes.");
    const body = await readBody(req);
    if (body.action === "create") {
      const name = String(body.name || "").trim();
      if (name.length < 2 || name.length > 40)
        return error(422, "Use a group name of 2–40 characters.");
      const group = id();
      const code = id().slice(0, 12);
      await store.pipeline([
        [
          "HSET",
          `arcade:group:${group}`,
          "name",
          name,
          "owner",
          player.id,
          "code",
          code,
        ],
        ["SET", `arcade:group-invite:${code}`, group],
        ["HSET", `arcade:members:${group}`, player.id, "1"],
        ["HSET", `arcade:my-groups:${player.id}`, group, "1"],
      ]);
      return json({ id: group, name, code });
    }
    if (body.action === "join") {
      const code = String(body.code || "")
        .trim()
        .toLowerCase();
      if (!/^[a-f0-9]{12}$/.test(code))
        return error(422, "Invalid invite code.");
      const [group] = await store.pipeline([
        ["GET", `arcade:group-invite:${code}`],
      ]);
      if (typeof group !== "string") return error(404, "Invite not found.");
      await store.pipeline([
        ["HSET", `arcade:members:${group}`, player.id, "1"],
        ["HSET", `arcade:my-groups:${player.id}`, group, "1"],
      ]);
      return json({ joined: true });
    }
    return error(422, "Unknown group action.");
  }
  if (req.method !== "GET") return error(405, "Use GET or POST.");
  const [raw] = await store.pipeline([
    ["HGETALL", `arcade:my-groups:${player.id}`],
  ]);
  const ids = (raw as string[]).filter((_, i) => i % 2 === 0).slice(0, 25);
  const list = [];
  for (const group of ids) {
    const [name, code, members] = await store.pipeline([
      ["HGET", `arcade:group:${group}`, "name"],
      ["HGET", `arcade:group:${group}`, "code"],
      ["HGETALL", `arcade:members:${group}`],
    ]);
    const memberIds = (members as string[])
      .filter((_, i) => i % 2 === 0)
      .slice(0, 100);
    const rows = [];
    for (const member of memberIds) {
      const [memberName, score] = await store.pipeline([
        ["HGET", `player:${member}`, "name"],
        ["ZSCORE", `lb:arcade:daily:${easternDay(new Date(now))}`, member],
      ]);
      rows.push({
        name: memberName,
        score: score === null ? null : Number(score),
        you: member === player.id,
      });
    }
    rows.sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
    list.push({ id: group, name, code, members: rows });
  }
  return json({ groups: list });
}
async function referrals(
  req: Request,
  store: Store,
  now: number,
  player: { id: string } | null,
) {
  if (req.method === "GET") {
    if (!player) return error(401, "Player code required.");
    const [code, stats] = await store.pipeline([
      ["HGET", `arcade:invites:${player.id}`, "code"],
      ["HGETALL", `arcade:invite-stats:${player.id}`],
    ]);
    const fields = stats as string[];
    return json({
      code,
      counts: Object.fromEntries(
        fields
          .filter((_, i) => i % 2 === 0)
          .map((key, i) => [key, Number(fields[i * 2 + 1])]),
      ),
    });
  }
  if (req.method !== "POST") return error(405, "Use GET or POST.");
  const body = await readBody(req);
  if (body.action === "create") {
    if (!player) return error(401, "Player code required.");
    const [old] = await store.pipeline([
      ["HGET", `arcade:invites:${player.id}`, "code"],
    ]);
    const code = old || id().slice(0, 16);
    await store.pipeline([
      ["HSET", `arcade:invites:${player.id}`, "code", String(code)],
      ["SET", `arcade:invite:${code}`, player.id],
    ]);
    return json({ code });
  }
  if (!["open", "complete", "return"].includes(String(body.action)))
    return error(422, "Unknown invite action.");
  const ip =
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0] ||
    "local";
  if (await limited(store, `referral:${ip}`, 4000, 3600))
    return error(429, "Too many invite requests.");
  const code = String(body.code || "");
  const visitor = String(body.visitor || "");
  if (!/^[a-f0-9]{16}$/.test(code) || !/^[a-zA-Z0-9-]{16,64}$/.test(visitor))
    return error(422, "Invalid invite attribution.");
  const [owner] = await store.pipeline([["GET", `arcade:invite:${code}`]]);
  if (typeof owner !== "string") return error(404, "Invite not found.");
  if (owner === player?.id)
    return json({ credited: false, reason: "Self-referrals do not count." });
  const kind =
    body.action === "complete"
      ? "completed"
      : body.action === "return"
        ? "returning"
        : "opens";
  const unique = kind === "completed" ? player?.id : visitor;
  if (!unique) return error(401, "Sign in to credit a completed game.");
  if (kind !== "opens") {
    const [opened] = await store.pipeline([
      ["GET", `arcade:referral:${code}:opens:${visitor}`],
    ]);
    if (opened === null)
      return json({
        credited: false,
        reason: "Accept this invite before crediting a visit.",
      });
    if (
      kind === "returning" &&
      easternDay(new Date(Number(opened))) === easternDay(new Date(now))
    )
      return json({ credited: false });
  }
  if (kind === "completed") {
    const [claimed] = await store.pipeline([
      [
        "SET",
        `arcade:referral-owner:${player!.id}`,
        owner,
        "NX",
        "EX",
        370 * DAY,
      ],
    ]);
    if (claimed === null) {
      const [existing] = await store.pipeline([
        ["GET", `arcade:referral-owner:${player!.id}`],
      ]);
      if (existing !== owner) return json({ credited: false });
    }
  }
  const [fresh] = await store.pipeline([
    [
      "SET",
      `arcade:referral:${code}:${kind}:${unique}`,
      String(now),
      "NX",
      "EX",
      370 * DAY,
    ],
  ]);
  if (fresh === null) return json({ credited: false });
  await store.pipeline([["HINCRBY", `arcade:invite-stats:${owner}`, kind, 1]]);
  if (kind === "completed") {
    const [created] = await store.pipeline([
      ["HGET", `player:${player!.id}`, "createdAt"],
    ]);
    if (now - Number(created) < 86400000) {
      await store.pipeline([
        ["HINCRBY", `arcade:invite-stats:${owner}`, "newPlayers", 1],
      ]);
    }
  }
  return json({ credited: true });
}
async function admin(req: Request, store: Store, player: { id: string }) {
  const env =
    (globalThis as { process?: { env: Record<string, string | undefined> } })
      .process?.env || {};
  if (
    !(env.ARCADE_ADMIN_PLAYER_IDS || "")
      .split(",")
      .map((s) => s.trim())
      .includes(player.id)
  )
    return error(403, "Administrator access is required.");
  if (req.method !== "GET") return error(405, "Use GET.");
  if (!env.POSTHOG_PERSONAL_API_KEY || !env.POSTHOG_PROJECT_ID)
    return json({
      configured: false,
      message:
        "Configure the server-only PostHog project ID and personal API key. No sample metrics are shown.",
    });
  if (await limited(store, `admin:${player.id}`, 20, 600))
    return error(429, "Refresh less often.");
  const url = new URL(req.url);
  const days = Number(url.searchParams.get("days") || 7);
  const game = url.searchParams.get("game") || "all";
  if (
    ![1, 7, 30].includes(days) ||
    !["all", "terpguessr", "detective", "clicker"].includes(game)
  )
    return error(422, "Invalid analytics filter.");
  const filter = game === "all" ? "" : ` AND properties.game = '${game}'`;
  const query = `SELECT event, count() AS events, uniq(distinct_id) AS players, avg(toFloat64OrNull(toString(properties.duration))) AS duration FROM events WHERE timestamp >= now() - INTERVAL ${days} DAY${filter} AND event IN ('session_started','session_ended','returning_player','game_started','game_completed','daily_challenge_started','daily_challenge_completed','share_button_clicked','referral_conversion') GROUP BY event ORDER BY events DESC`;
  const period = `timestamp >= now() - INTERVAL ${days} DAY`;
  const rows = [
    ...[1, 7, 30].map(
      (n) =>
        `SELECT 'Active visitors' AS metric, 'Last ${n} day(s)' AS segment, toFloat64(uniq(distinct_id)) AS value FROM events WHERE timestamp >= now() - INTERVAL ${n} DAY${filter}`,
    ),
    `SELECT 'Games started', 'Selected period', toFloat64(countIf(event = 'game_started')) FROM events WHERE ${period}${filter}`,
    `SELECT 'Completion rate (%)', 'Selected period', 100.0 * countIf(event = 'game_completed') / nullIf(countIf(event = 'game_started'), 0) FROM events WHERE ${period}${filter}`,
    `SELECT 'Average session seconds', 'All games', avg(toFloat64OrNull(toString(properties.duration))) FROM events WHERE ${period} AND event = 'session_ended'`,
    `SELECT 'Daily participants', 'Selected period', toFloat64(uniqIf(distinct_id, event = 'daily_challenge_started')) FROM events WHERE ${period}${filter}`,
    `SELECT 'Returning visitors (%)', 'All games', 100.0 * uniqIf(distinct_id, event = 'returning_player') / nullIf(uniqIf(distinct_id, event = 'session_started'), 0) FROM events WHERE ${period}`,
    `SELECT 'Shares clicked', 'Selected period', toFloat64(countIf(event = 'share_button_clicked')) FROM events WHERE ${period}${filter}`,
    `SELECT 'Referral conversions', 'All games', toFloat64(countIf(event = 'referral_conversion')) FROM events WHERE ${period}`,
    `SELECT 'Game popularity', toString(properties.game), toFloat64(count()) FROM events WHERE ${period}${filter} AND event = 'game_started' GROUP BY properties.game`,
    `SELECT 'Usage by device', toString(properties.device), toFloat64(uniq(distinct_id)) FROM events WHERE ${period}${filter} AND event = '${game === "all" ? "session_started" : "game_started"}' GROUP BY properties.device`,
    `SELECT 'Usage by hour (Eastern)', formatDateTime(toTimeZone(timestamp, 'America/New_York'), '%H'), toFloat64(count()) FROM events WHERE ${period}${filter} AND event = '${game === "all" ? "session_started" : "game_started"}' GROUP BY formatDateTime(toTimeZone(timestamp, 'America/New_York'), '%H')`,
  ];
  const host = env.POSTHOG_API_HOST || "https://us.posthog.com";
  if (!/^https:\/\/[a-z0-9.-]+(?::\d+)?$/.test(host))
    return error(503, "Invalid analytics API host configuration.");
  const runQuery = (sql: string) =>
    fetch(
      `${host}/api/projects/${encodeURIComponent(env.POSTHOG_PROJECT_ID!)}/query/`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${env.POSTHOG_PERSONAL_API_KEY}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ query: { kind: "HogQLQuery", query: sql } }),
        signal: AbortSignal.timeout(10000),
      },
    );
  const [response, summary] = await Promise.all([
    runQuery(query),
    runQuery(rows.join(" UNION ALL ")),
  ]);
  if (!response.ok || !summary.ok)
    return error(502, "Analytics service is unavailable.");
  return json({
    configured: true,
    days,
    game,
    data: await response.json(),
    summary: await summary.json(),
  });
}
export async function handleArcade(
  route: string,
  req: Request,
  store: Store,
  now: number,
) {
  const player = await authenticate(store, req.headers.get("authorization"));
  if (route === "referrals") return referrals(req, store, now, player);
  if (!player) return error(401, "Player code required.");
  if (route === "daily") return daily(req, store, now, player);
  if (route === "groups") return groups(req, store, now, player);
  if (route === "admin") return admin(req, store, player);
  return error(404, "Not found.");
}
