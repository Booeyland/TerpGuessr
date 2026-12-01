/**
 * Minimal Redis access for the leaderboard API. Production uses Upstash's REST
 * API (no SDK, no connection pooling needed in serverless). Local development
 * and tests use the in-memory implementation below, which supports exactly the
 * commands the handlers use.
 */
export type Command = (string | number)[];
export interface Store {
  pipeline(commands: Command[]): Promise<unknown[]>;
}

export class UpstashStore implements Store {
  constructor(
    private url: string,
    private token: string,
  ) {}
  async pipeline(commands: Command[]) {
    const response = await fetch(`${this.url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(commands.map((c) => c.map(String))),
    });
    if (!response.ok)
      throw new Error(`Redis request failed (${response.status})`);
    const results = (await response.json()) as {
      result?: unknown;
      error?: string;
    }[];
    return results.map((r) => {
      if (r.error) throw new Error(r.error);
      return r.result ?? null;
    });
  }
}

const env = (): Record<string, string | undefined> =>
  (globalThis as { process?: { env: Record<string, string | undefined> } })
    .process?.env || {};

/**
 * Vercel's Upstash integration sets KV_REST_API_URL / KV_REST_API_TOKEN. A
 * database created directly at upstash.com uses UPSTASH_REDIS_REST_*.
 */
export function storeFromEnv(): Store | null {
  const e = env();
  const url = e.KV_REST_API_URL || e.UPSTASH_REDIS_REST_URL;
  const token = e.KV_REST_API_TOKEN || e.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? new UpstashStore(url, token) : null;
}

type Value = string | Map<string, string> | Map<string, number>;

/** In-memory Redis subset for `npm run dev` and tests. Not for production. */
export class MemoryStore implements Store {
  data = new Map<string, Value>();
  expires = new Map<string, number>();
  constructor(private clock: () => number = Date.now) {}

  private live(key: string) {
    const at = this.expires.get(key);
    if (at !== undefined && at <= this.clock()) {
      this.data.delete(key);
      this.expires.delete(key);
    }
    return this.data.get(key);
  }
  private hash(key: string) {
    let v = this.live(key);
    if (!v) this.data.set(key, (v = new Map<string, string>()));
    return v as Map<string, string>;
  }
  private zset(key: string) {
    let v = this.live(key);
    if (!v) this.data.set(key, (v = new Map<string, number>()));
    return v as Map<string, number>;
  }
  private sorted(key: string) {
    const z = (this.live(key) as Map<string, number> | undefined) || new Map();
    // Redis orders ties by member, descending for REV.
    return [...z.entries()].sort(
      (a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1),
    );
  }

  async pipeline(commands: Command[]) {
    return commands.map((c) => this.run(c.map(String)));
  }

  run([name, key, ...args]: string[]): unknown {
    switch (name.toUpperCase()) {
      case "EVAL": {
        if (!key.startsWith("-- terp-arcade-daily-v1"))
          throw Error("Unsupported local script.");
        const count = Number(args[0]);
        const keys = args.slice(1, 1 + count);
        const [receipt, total, player, day, previous] = args.slice(1 + count);
        const old = this.run(["GET", keys[0]]);
        if (old !== null) return old;
        this.run(["SET", keys[0], receipt, "EX", "31536000"]);
        this.run(["ZADD", keys[1], total, player]);
        this.run(["ZINCRBY", keys[2], total, player]);
        this.run(["ZINCRBY", keys[3], total, player]);
        this.run(["ZINCRBY", keys[4], "1", player]);
        const last = this.run(["HGET", keys[6], "last"]) as string | null;
        const streak =
          last === previous
            ? Number(this.run(["HGET", keys[6], "streak"]) || 0) + 1
            : 1;
        if (!last || last < day) {
          this.run(["HSET", keys[6], "last", day, "streak", String(streak)]);
          this.run(["ZADD", keys[5], "GT", String(streak), player]);
        }
        for (const [i, seconds] of [
          [1, 3888000],
          [2, 10368000],
          [3, 31536000],
        ])
          this.run(["EXPIRE", keys[i], String(seconds)]);
        return receipt;
      }
      case "GET": {
        const v = this.live(key);
        return typeof v === "string" ? v : null;
      }
      case "SET": {
        const [value, ...opts] = args;
        const upper = opts.map((o) => o.toUpperCase());
        if (upper.includes("NX") && this.live(key) !== undefined) return null;
        this.data.set(key, value);
        this.expires.delete(key);
        const ex = upper.indexOf("EX");
        if (ex >= 0)
          this.expires.set(key, this.clock() + Number(opts[ex + 1]) * 1000);
        return "OK";
      }
      case "DEL":
        return this.data.delete(key) ? 1 : 0;
      case "EXPIRE":
        if (!this.live(key)) return 0;
        this.expires.set(key, this.clock() + Number(args[0]) * 1000);
        return 1;
      case "INCR": {
        const v = Number(this.live(key) ?? 0) + 1;
        this.data.set(key, String(v));
        return v;
      }
      case "HSET": {
        const h = this.hash(key);
        for (let i = 0; i < args.length; i += 2) h.set(args[i], args[i + 1]);
        return args.length / 2;
      }
      case "HGET":
        return (
          (this.live(key) as Map<string, string> | undefined)?.get(args[0]) ??
          null
        );
      case "HINCRBY": {
        const h = this.hash(key);
        const n = Number(h.get(args[0]) || 0) + Number(args[1]);
        h.set(args[0], String(n));
        return n;
      }
      case "HMGET": {
        const h = this.live(key) as Map<string, string> | undefined;
        return args.map((f) => h?.get(f) ?? null);
      }
      case "HGETALL": {
        const h = this.live(key) as Map<string, string> | undefined;
        return h ? [...h.entries()].flat() : [];
      }
      case "ZADD": {
        const z = this.zset(key);
        let i = 0;
        const flags = new Set<string>();
        while (["GT", "LT", "NX", "XX"].includes(args[i]?.toUpperCase()))
          flags.add(args[i++].toUpperCase());
        let added = 0;
        for (; i < args.length; i += 2) {
          const score = Number(args[i]);
          const member = args[i + 1];
          const old = z.get(member);
          if (old === undefined) {
            if (flags.has("XX")) continue;
            added++;
            z.set(member, score);
          } else if (
            !flags.has("NX") &&
            (!flags.has("GT") || score > old) &&
            (!flags.has("LT") || score < old)
          )
            z.set(member, score);
        }
        return added;
      }
      case "ZINCRBY": {
        const z = this.zset(key);
        const v = (z.get(args[1]) || 0) + Number(args[0]);
        z.set(args[1], v);
        return String(v);
      }
      case "ZSCORE": {
        const v = (this.live(key) as Map<string, number> | undefined)?.get(
          args[0],
        );
        return v === undefined ? null : String(v);
      }
      case "ZCARD":
        return (this.live(key) as Map<string, number> | undefined)?.size || 0;
      case "ZREVRANK": {
        const i = this.sorted(key).findIndex(([m]) => m === args[0]);
        return i < 0 ? null : i;
      }
      case "ZRANGE": {
        // Supports: ZRANGE key start stop REV WITHSCORES
        const [start, stop] = [Number(args[0]), Number(args[1])];
        const list = this.sorted(key).slice(start, stop + 1);
        return args.map((a) => a.toUpperCase()).includes("WITHSCORES")
          ? list.flatMap(([m, s]) => [m, String(s)])
          : list.map(([m]) => m);
      }
      default:
        throw new Error(`MemoryStore: unsupported command ${name}`);
    }
  }
}
