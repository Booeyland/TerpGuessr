// Vercel Function: /api/scores. Logic lives in server/handlers.ts.
import { handle } from "../server/handlers.js";
import { storeFromEnv } from "../server/store.js";

export const POST = (request: Request) =>
  handle("scores", request, storeFromEnv());
