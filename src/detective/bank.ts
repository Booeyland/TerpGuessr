import first from "./data-a.json" with { type: "json" };
import second from "./data-b.json" with { type: "json" };
import type { Mystery } from "./types";
export const bundledMysteries = [...first, ...second] as Mystery[];
