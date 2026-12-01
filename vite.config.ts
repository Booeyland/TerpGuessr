import { defineConfig, loadEnv, type Plugin, type ViteDevServer } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import type { IncomingMessage, ServerResponse } from "node:http";
import { PLATFORM } from "./src/platform/config";

/**
 * Serves the same /api handlers as the Vercel Functions during `npm run dev`
 * and `npm run preview`. Without Upstash credentials in .env.local it uses an
 * in-memory database that resets when the server restarts.
 */
function localApi(): Plugin {
  let middleware:
    | ((req: IncomingMessage, res: ServerResponse, next: () => void) => void)
    | null = null;
  async function setup(server: Pick<ViteDevServer, "ssrLoadModule">) {
    const { MemoryStore, storeFromEnv } =
      await server.ssrLoadModule("/server/store.ts");
    const store = storeFromEnv() || new MemoryStore();
    middleware = async (req, res, next) => {
      const match =
        /^\/api\/(players|scores|leaderboard|save|daily|groups|referrals|admin)(?:\?|$)/.exec(
          req.url || "",
        );
      if (!match) return next();
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers))
        if (typeof v === "string") headers.set(k, v);
      const request = new Request("http://localhost" + req.url, {
        method: req.method,
        headers,
        body:
          req.method === "GET" || req.method === "HEAD"
            ? undefined
            : Buffer.concat(chunks),
      });
      // Loaded per request so edits to server/ apply without a restart.
      const { handle } = await server.ssrLoadModule("/server/handlers.ts");
      const response: Response = await handle(match[1], request, store);
      res.statusCode = response.status;
      response.headers.forEach((value, key) => res.setHeader(key, value));
      res.end(Buffer.from(await response.arrayBuffer()));
    };
  }
  return {
    name: "campus-games-local-api",
    async configureServer(server) {
      await setup(server);
      server.middlewares.use((req, res, next) => middleware!(req, res, next));
    },
    async configurePreviewServer(server) {
      const { createServer } = await import("vite");
      const loader = await createServer({
        server: { middlewareMode: true },
        appType: "custom",
        logLevel: "silent",
      });
      await setup(loader);
      server.middlewares.use((req, res, next) => middleware!(req, res, next));
    },
  };
}

export default defineConfig(({ mode }) => {
  // Make Upstash credentials from .env.local visible to the local API.
  const env = loadEnv(mode, process.cwd(), "");
  for (const key of [
    "KV_REST_API_URL",
    "KV_REST_API_TOKEN",
    "UPSTASH_REDIS_REST_URL",
    "UPSTASH_REDIS_REST_TOKEN",
    "ARCADE_ADMIN_PLAYER_IDS",
    "POSTHOG_PROJECT_ID",
    "POSTHOG_PERSONAL_API_KEY",
    "POSTHOG_API_HOST",
  ])
    if (env[key] && !process.env[key]) process.env[key] = env[key];
  return {
    plugins: [
      react(),
      tailwindcss(),
      localApi(),
      {
        name: "arcade-brand-metadata",
        transformIndexHtml(html: string) {
          return html
            .replaceAll("__PLATFORM_NAME__", PLATFORM.name)
            .replaceAll("__PLATFORM_URL__", PLATFORM.url)
            .replaceAll("__PLATFORM_DESCRIPTION__", PLATFORM.description);
        },
      },
    ],
  };
});
