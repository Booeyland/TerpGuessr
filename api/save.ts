// Vercel Function: /api/save. Logic lives in server/handlers.ts.
import { handle } from "../server/handlers.js";
import { storeFromEnv } from "../server/store.js";

export const GET = (request: Request) =>
  handle("save", request, storeFromEnv());
export const PUT = (request: Request) =>
  handle("save", request, storeFromEnv());
