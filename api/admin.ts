import { handle } from "../server/handlers.js";
import { storeFromEnv } from "../server/store.js";
export const GET = (request: Request) =>
  handle("admin", request, storeFromEnv());
