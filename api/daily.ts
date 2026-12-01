import { handle } from "../server/handlers.js";
import { storeFromEnv } from "../server/store.js";
export const GET = (request: Request) =>
  handle("daily", request, storeFromEnv());
export const POST = GET;
