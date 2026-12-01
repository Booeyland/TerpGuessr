import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { handle, type Route } from "../server/handlers";
import { MemoryStore, type Store, type Command } from "../server/store";
import { syncCombined } from "../server/arcade";
import { bot } from "./helpers/sprint-bot";
import { sprintScore } from "../src/platform/sprint";
let now = Date.parse("2026-12-01T18:00:00Z");
let store: MemoryStore;
beforeEach(() => {
  now = Date.parse("2026-12-01T18:00:00Z");
  store = new MemoryStore(() => now);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
async function call(
  route: Route,
  body?: unknown,
  code?: string,
  method = body ? "POST" : "GET",
  db: Store = store,
  query = "",
) {
  const r = await handle(
    route,
    new Request("http://localhost/api/" + route + query, {
      method,
      headers: {
        "content-type": "application/json",
        ...(code ? { authorization: "Bearer " + code } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    }),
    db,
    now,
  );
  return { status: r.status, data: await r.json() };
}
async function player(name = "Test player") {
  const r = await call("players", { action: "register", name });
  expect(r.status).toBe(201);
  return { id: r.data.playerId, code: r.data.playerId + "." + r.data.token };
}
async function prep(id: string, day = "2026-12-01") {
  await store.pipeline([
    ["ZADD", `lb:tg:daily:${day}`, 22500, id],
    ["ZADD", `lb:cd:daily:${day}`, 4000, id],
  ]);
}
describe("daily score receipts and replay", () => {
  it("requires authentication and the full server-timed sprint", async () => {
    expect((await call("daily")).status).toBe(401);
    const p = await player();
    const a = await call("daily", { action: "start" }, p.code);
    expect(a.data.day).toBe("2026-12-01");
    expect(
      (
        await call(
          "daily",
          { action: "finish", ticket: a.data.ticket, actions: [] },
          p.code,
        )
      ).status,
    ).toBe(422);
    now += 60000;
    const other = await player("Other player");
    expect(
      (
        await call(
          "daily",
          { action: "finish", ticket: a.data.ticket, actions: [] },
          other.code,
        )
      ).status,
    ).toBe(403);
  });
  it("replays the journal and ignores claimed score totals", async () => {
    const p = await player();
    await prep(p.id);
    const a = await call("daily", { action: "start" }, p.code);
    const run = bot(2);
    now += 60000;
    const r = await call(
      "daily",
      {
        action: "finish",
        ticket: a.data.ticket,
        actions: run.actions,
        score: 99999999,
      },
      p.code,
    );
    expect(r.status).toBe(200);
    expect(r.data.result.score).toBe(sprintScore(run.earned));
    expect(r.data.combined.total).toBe(900 + 800 + sprintScore(run.earned));
    expect(r.data.combined.verification).toContain("locally reported");
    const receipt = await call("daily", undefined, p.code);
    expect(receipt.data.total).toBe(r.data.combined.total);
  });
  it("rejects impossible actions and repeated taps in the same quarter second", async () => {
    const p = await player();
    const a = await call("daily", { action: "start" }, p.code);
    now += 60000;
    for (const actions of [
      [{ type: "generator", id: 2, step: 0 }],
      [
        { type: "tap", step: 0 },
        { type: "tap", step: 0 },
      ],
      [{ type: "tap", step: 240 }],
    ])
      expect(
        (
          await call(
            "daily",
            { action: "finish", ticket: a.data.ticket, actions },
            p.code,
          )
        ).status,
      ).toBe(422);
  });
  it("commits combined totals atomically once despite concurrent reads and retries", async () => {
    const p = await player();
    await prep(p.id);
    await store.pipeline([
      [
        "SET",
        `arcade:sprint:2026-12-01:${p.id}`,
        JSON.stringify({ score: 750 }),
      ],
    ]);
    await Promise.all(
      Array.from({ length: 10 }, () => syncCombined(store, p.id, "2026-12-01")),
    );
    const [week, count, daily] = await store.pipeline([
      ["ZSCORE", "lb:arcade:week:2026-11-30", p.id],
      ["ZSCORE", "lb:arcade:completions", p.id],
      ["ZSCORE", "lb:arcade:daily:2026-12-01", p.id],
    ]);
    expect(Number(week)).toBe(2450);
    expect(Number(count)).toBe(1);
    expect(Number(daily)).toBe(2450);
  });
  it("recovers from an aggregate storage failure without consuming the canonical result", async () => {
    const p = await player();
    await prep(p.id);
    await store.pipeline([
      [
        "SET",
        `arcade:sprint:2026-12-01:${p.id}`,
        JSON.stringify({ score: 700 }),
      ],
    ]);
    let fail = true;
    const flaky: Store = {
      pipeline(commands: Command[]) {
        if (fail && commands[0][0] === "EVAL") {
          fail = false;
          throw Error("Temporary storage failure");
        }
        return store.pipeline(commands);
      },
    };
    await expect(syncCombined(flaky, p.id, "2026-12-01")).rejects.toThrow();
    expect((await syncCombined(flaky, p.id, "2026-12-01")).total).toBe(2400);
    expect(
      Number(
        (await store.pipeline([["ZSCORE", "lb:arcade:completions", p.id]]))[0],
      ),
    ).toBe(1);
  });
  it("has truthful empty and reported combined boards and separate calendar periods", async () => {
    const p = await player();
    const empty = await call(
      "leaderboard",
      undefined,
      p.code,
      "GET",
      store,
      "?board=arcade-daily",
    );
    expect(empty.data.entries).toEqual([]);
    expect(empty.data.verified).toBe(false);
    await prep(p.id);
    await store.pipeline([
      [
        "SET",
        `arcade:sprint:2026-12-01:${p.id}`,
        JSON.stringify({ score: 1000 }),
      ],
    ]);
    await syncCombined(store, p.id, "2026-12-01");
    const board = await call(
      "leaderboard",
      undefined,
      p.code,
      "GET",
      store,
      "?board=arcade-month",
    );
    expect(board.data.period).toBe("2026-12");
    expect(board.data.entries[0].score).toBe(2700);
  });
});
describe("private community and administrator authorization", () => {
  it("allows private groups and invite joins, while outsiders cannot read membership", async () => {
    const owner = await player("Owner player"),
      other = await player("Another player");
    expect((await call("groups")).status).toBe(401);
    const created = await call(
      "groups",
      { action: "create", name: "Our private friends" },
      owner.code,
    );
    expect(created.status).toBe(200);
    expect((await call("groups", undefined, other.code)).data.groups).toEqual(
      [],
    );
    await call(
      "groups",
      { action: "join", code: created.data.code },
      other.code,
    );
    const result = await call("groups", undefined, other.code);
    expect(result.data.groups).toHaveLength(1);
    expect(result.data.groups[0].members).toHaveLength(2);
    expect(
      (await call("groups", undefined, owner.id + ".invalid-token-123456789"))
        .status,
    ).toBe(401);
  });
  it("prevents self-referrals, repeated conversions, and multiple inviter credits", async () => {
    const owner = await player("Invite owner"),
      friend = await player("New friend"),
      owner2 = await player("Second owner");
    const code = (await call("referrals", { action: "create" }, owner.code))
      .data.code;
    const visitor = "visitor-1234567890";
    expect(
      (await call("referrals", { action: "open", code, visitor }, owner.code))
        .data.credited,
    ).toBe(false);
    expect(
      (
        await call(
          "referrals",
          { action: "complete", code, visitor },
          friend.code,
        )
      ).data.credited,
    ).toBe(false);
    expect(
      (await call("referrals", { action: "open", code, visitor }, friend.code))
        .data.credited,
    ).toBe(true);
    expect(
      (
        await call(
          "referrals",
          { action: "complete", code, visitor },
          friend.code,
        )
      ).data.credited,
    ).toBe(true);
    expect(
      (
        await call(
          "referrals",
          { action: "complete", code, visitor },
          friend.code,
        )
      ).data.credited,
    ).toBe(false);
    const ownStats = (await call("referrals", undefined, owner.code)).data;
    expect(ownStats.counts).toMatchObject({
      opens: 1,
      completed: 1,
      newPlayers: 1,
    });
    const code2 = (await call("referrals", { action: "create" }, owner2.code))
      .data.code;
    await call(
      "referrals",
      { action: "open", code: code2, visitor },
      friend.code,
    );
    expect(
      (
        await call(
          "referrals",
          { action: "complete", code: code2, visitor },
          friend.code,
        )
      ).data.credited,
    ).toBe(false);
  });
  it("queries real analytics only after authorization, validates filters, and keeps credentials server-side", async () => {
    const owner = await player("Dashboard owner"),
      visitor = await player("Dashboard visitor");
    vi.stubEnv("ARCADE_ADMIN_PLAYER_IDS", owner.id);
    vi.stubEnv("POSTHOG_PERSONAL_API_KEY", "private-provider-key");
    vi.stubEnv("POSTHOG_PROJECT_ID", "321");
    const provider = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            columns: ["metric", "segment", "value"],
            results: [["Active visitors", "Last 1 day(s)", 7]],
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal("fetch", provider);
    expect((await call("admin", undefined, visitor.code)).status).toBe(403);
    expect(provider).not.toHaveBeenCalled();
    expect(
      (
        await call(
          "admin",
          undefined,
          owner.code,
          "GET",
          store,
          "?days=999&game=all",
        )
      ).status,
    ).toBe(422);
    const result = await call(
      "admin",
      undefined,
      owner.code,
      "GET",
      store,
      "?days=7&game=detective",
    );
    expect(result.status).toBe(200);
    expect(result.data.summary.results[0][2]).toBe(7);
    expect(provider).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(result.data)).not.toContain("private-provider-key");
    const calls = provider.mock.calls as unknown as [string, RequestInit][];
    expect(calls[0][1].headers).toMatchObject({
      authorization: "Bearer private-provider-key",
    });
    expect(String(calls[1][1].body)).toContain("Usage by hour (Eastern)");
  });
  it("denies admin access before inspecting provider credentials and never fabricates metrics", async () => {
    const admin = await player("Operator player"),
      other = await player("Normal player");
    vi.stubEnv("ARCADE_ADMIN_PLAYER_IDS", admin.id);
    vi.stubEnv("POSTHOG_PERSONAL_API_KEY", "");
    vi.stubEnv("POSTHOG_PROJECT_ID", "");
    expect((await call("admin")).status).toBe(401);
    expect((await call("admin", undefined, other.code)).status).toBe(403);
    const response = await call("admin", undefined, admin.code);
    expect(response.data.configured).toBe(false);
    expect(response.data).not.toHaveProperty("data");
  });
  it("backs up new platform saves while dropping arbitrary secret keys", async () => {
    const p = await player();
    await call(
      "save",
      {
        save: {
          "terp-arcade:daily:v1": "daily",
          "terp-arcade:friends:v1": "friends",
          "private-api-token": "secret",
        },
      },
      p.code,
      "PUT",
    );
    const response = await call("save", undefined, p.code);
    expect(response.data.save).toEqual({
      "terp-arcade:daily:v1": "daily",
      "terp-arcade:friends:v1": "friends",
    });
  });
});
