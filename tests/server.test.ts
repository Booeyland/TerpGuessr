import { beforeEach, describe, expect, it } from "vitest";
import { handle, type Route } from "../server/handlers";
import { MemoryStore } from "../server/store";
import { formatLog, log10Of, weekStart } from "../server/verify";
import { easternDay, selectLocations } from "../src/logic";
import { bundledMysteries } from "../src/detective/bank";
import { chooseMysteries } from "../src/detective/logic";
import starter from "../src/locations.json";
import type { CampusLocation } from "../src/types";
import { nameError, nameKey } from "../src/platform/names";

const locations = starter as CampusLocation[];
let now = Date.parse("2026-11-30T17:00:00Z");
let store: MemoryStore;
beforeEach(() => {
  now = Date.parse("2026-11-30T17:00:00Z");
  store = new MemoryStore(() => now);
});

async function call(
  route: Route,
  {
    method = "POST",
    body,
    auth,
    query = "",
    ip = "1.1.1.1",
  }: {
    method?: string;
    body?: unknown;
    auth?: string;
    query?: string;
    ip?: string;
  } = {},
) {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-real-ip": ip,
  };
  if (auth) headers.authorization = `Bearer ${auth}`;
  const res = await handle(
    route,
    new Request(`http://local/api/${route}${query}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    store,
    now,
  );
  return {
    status: res.status,
    data: (await res.json()) as Record<string, any>,
  };
}
async function register(name: string) {
  const { status, data } = await call("players", {
    body: { action: "register", name },
  });
  expect(status).toBe(201);
  return `${data.playerId}.${data.token}`;
}
const perfectRounds = (picked: CampusLocation[]) =>
  picked.map((l) => ({ id: l.id, guess: { lat: l.lat, lng: l.lng } }));

describe("player names", () => {
  it("validates and normalizes names", () => {
    expect(nameError("ab")).toMatch(/3–20/);
    expect(nameError("Terp Fan 1")).toBeNull();
    expect(nameError("<script>")).toMatch(/letters/);
    expect(nameError("Official Testudo")).toMatch(/different/);
    expect(nameKey("Terp_Fan")).toBe(nameKey("terp fan"));
  });
  it("registers unique names and supports rename and restore", async () => {
    const code = await register("Shell Shocker");
    const dup = await call("players", {
      body: { action: "register", name: "shell_shocker" },
    });
    expect(dup.status).toBe(409);
    expect(
      (await call("players", { body: { action: "register", name: "x" } }))
        .status,
    ).toBe(422);

    const renamed = await call("players", {
      body: { action: "rename", name: "Nose Rubber" },
      auth: code,
    });
    expect(renamed.data.name).toBe("Nose Rubber");
    // The old name is free again.
    await register("Shell Shocker");
    expect(
      (
        await call("players", {
          body: { action: "rename", name: "Shell Shocker" },
          auth: code,
        })
      ).status,
    ).toBe(409);

    const saved = await call("save", {
      method: "PUT",
      auth: code,
      body: { save: { "terpguessr:stats:v1": "{}", "evil:key": "x" } },
    });
    expect(saved.data.ok).toBe(true);
    const restored = await call("players", {
      body: { action: "restore", code },
    });
    expect(restored.data.name).toBe("Nose Rubber");
    expect(restored.data.save).toEqual({ "terpguessr:stats:v1": "{}" });
    expect(
      (
        await call("players", {
          body: { action: "restore", code: code.slice(0, -2) + "zz" },
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await call("save", {
          method: "GET",
          auth: "0123456789abcdef.not-a-real-token-xxxxxxxx",
        })
      ).status,
    ).toBe(401);
  });
  it("rate limits new players from one network", async () => {
    for (let i = 0; i < 200; i++) await register(`Player ${i}x`);
    expect(
      (
        await call("players", {
          body: { action: "register", name: "One More" },
        })
      ).status,
    ).toBe(429);
  });
});

describe("TerpGuessr scores", () => {
  it("recomputes the daily score on the server and counts only the first attempt", async () => {
    const code = await register("Daily Terp");
    const day = easternDay(new Date(now));
    const picked = selectLocations(locations, "daily", day);
    const rounds = perfectRounds(picked);
    rounds[4] = {
      id: picked[4].id,
      guess: { lat: picked[4].lat + 0.001, lng: picked[4].lng },
    }; // ~365 ft off
    const first = await call("scores", {
      auth: code,
      body: {
        game: "terpguessr",
        id: "g1",
        mode: "daily",
        day,
        rounds,
        score: 999999,
      },
    });
    expect(first.data.accepted).toBe(true);
    expect(first.data.score).toBeGreaterThan(22000);
    expect(first.data.score).toBeLessThan(25000);
    expect(first.data.rank).toBe(1);
    expect(first.data.players).toBe(1);
    const again = await call("scores", {
      auth: code,
      body: {
        game: "terpguessr",
        id: "g2",
        mode: "daily",
        day,
        rounds: perfectRounds(picked),
      },
    });
    expect(again.data.accepted).toBe(false);
    const board = await call("leaderboard", {
      method: "GET",
      query: "?board=tg-daily",
    });
    expect(board.data.entries).toEqual([
      expect.objectContaining({
        rank: 1,
        name: "Daily Terp",
        score: first.data.score,
      }),
    ]);
    const week = await call("leaderboard", {
      method: "GET",
      query: "?board=tg-week",
      auth: code,
    });
    expect(week.data.you.score).toBe(first.data.score);
    expect(week.data.period).toBe(`Week of ${weekStart(day)}`);
  });
  it("rejects the wrong daily set, closed days, custom locations, and repeats", async () => {
    const code = await register("Rule Tester");
    const day = easternDay(new Date(now));
    const picked = selectLocations(locations, "daily", day);
    const wrong = [...picked].reverse();
    const post = (body: object) =>
      call("scores", { auth: code, body: { game: "terpguessr", ...body } });
    expect(
      (await post({ mode: "daily", day, rounds: perfectRounds(wrong) })).status,
    ).toBe(422);
    expect(
      (
        await post({
          mode: "daily",
          day: "2020-01-01",
          rounds: perfectRounds(picked),
        })
      ).status,
    ).toBe(422);
    const custom = perfectRounds(picked);
    custom[0].id = "my-custom-photo";
    expect((await post({ mode: "classic", rounds: custom })).status).toBe(422);
    const repeat = perfectRounds([
      picked[0],
      picked[0],
      picked[1],
      picked[2],
      picked[3],
    ]);
    expect((await post({ mode: "classic", rounds: repeat })).status).toBe(422);
    const easy = locations.find(
      (l) =>
        l.enabled &&
        l.difficulty !== "hard" &&
        l.cameraStatus !== "needs-review",
    )!;
    expect(
      (
        await post({
          mode: "hard",
          rounds: perfectRounds([easy, ...picked.slice(0, 4)]),
        })
      ).status,
    ).toBe(422);
    expect(
      (await post({ mode: "unlimited", rounds: perfectRounds(picked) })).status,
    ).toBe(422);
  });
  it("keeps each player's best classic score", async () => {
    const code = await register("Best Keeper");
    const picked = selectLocations(locations, "classic");
    await call("scores", {
      auth: code,
      body: {
        game: "terpguessr",
        mode: "classic",
        rounds: perfectRounds(picked),
      },
    });
    const worse = picked.map((l) => ({ id: l.id, guess: null }));
    await call("scores", {
      auth: code,
      body: { game: "terpguessr", mode: "classic", rounds: worse },
    });
    const board = await call("leaderboard", {
      method: "GET",
      query: "?board=tg-best",
    });
    expect(board.data.entries[0].score).toBe(25000);
  });
  it("requires a valid player code", async () => {
    expect(
      (await call("scores", { body: { game: "terpguessr" } })).status,
    ).toBe(401);
  });
});

describe("Campus Detective scores", () => {
  it("scores the daily mystery from clues used", async () => {
    const code = await register("Detective Terp");
    const day = easternDay(new Date(now));
    const [mystery] = chooseMysteries(bundledMysteries, "daily", day);
    const ok = await call("scores", {
      auth: code,
      body: {
        game: "detective",
        mode: "daily",
        day,
        rounds: [{ id: mystery.id, cluesUsed: 2, solved: true }],
      },
    });
    expect(ok.data).toMatchObject({ accepted: true, score: 4000 });
    for (const board of ["cd-daily", "cd-week", "cd-best"]) {
      const result = await call("leaderboard", {
        method: "GET",
        query: "?board=" + board,
      });
      expect(result.data.verified).toBe(false);
    }
    const other = bundledMysteries.find(
      (m) => m.id !== mystery.id && m.enabled,
    )!;
    const code2 = await register("Other Sleuth");
    expect(
      (
        await call("scores", {
          auth: code2,
          body: {
            game: "detective",
            mode: "daily",
            day,
            rounds: [{ id: other.id, cluesUsed: 1, solved: true }],
          },
        })
      ).status,
    ).toBe(422);
    expect(
      (
        await call("scores", {
          auth: code2,
          body: {
            game: "detective",
            mode: "daily",
            day,
            rounds: [{ id: mystery.id, cluesUsed: 9, solved: true }],
          },
        })
      ).status,
    ).toBe(422);
  });
});

describe("Testudo Clicker progress", () => {
  it("accepts plausible self-reported progress and rejects impossible jumps", async () => {
    const code = await register("Clicker Terp");
    const report = (lifetime: string) =>
      call("scores", {
        auth: code,
        body: {
          game: "clicker",
          lifetime,
          cps: "10",
          graduations: 1,
          achievements: 12,
          collectibles: 4,
        },
      });
    expect((await report("123456789")).data.accepted).toBe(true);
    expect((await report("1e60")).data.accepted).toBe(false);
    now += 48 * 3600_000;
    expect((await report("2.5e14")).data.accepted).toBe(true);
    const board = await call("leaderboard", {
      method: "GET",
      query: "?board=tc-lifetime",
    });
    expect(board.data.verified).toBe(false);
    expect(board.data.entries[0].display).toBe("250 Trillion");
    expect((await report("not-a-number")).status).toBe(422);
  });
  it("parses and formats huge numbers", () => {
    expect(log10Of("1e400")).toBe(400);
    expect(log10Of("12345")).toBeCloseTo(4.0915);
    expect(log10Of("-5")).toBeNull();
    expect(formatLog(Math.log10(1.25e9))).toBe("1.25 Billion");
    expect(formatLog(400)).toBe("1.00e400");
  });
});

describe("configuration", () => {
  it("explains a missing database", async () => {
    const res = await handle(
      "leaderboard",
      new Request("http://local/api/leaderboard"),
      null,
    );
    expect(res.status).toBe(503);
    expect(((await res.json()) as { error: string }).error).toMatch(/README/);
  });
  it("rejects unknown boards", async () => {
    expect(
      (await call("leaderboard", { method: "GET", query: "?board=nope" }))
        .status,
    ).toBe(404);
  });
});
