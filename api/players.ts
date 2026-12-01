// Vercel Function: /api/players. Logic lives in server/handlers.ts.
import { handle } from "../server/handlers.js";
import { storeFromEnv } from "../server/store.js";

export const POST = (request: Request) =>
  handle("players", request, storeFromEnv());
