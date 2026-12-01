/** Separate 60-second economy. Fixed 250ms steps and integer milli-offerings
 * make browser and server replays identical. No classic save is consulted. */
export const SPRINT_VERSION = 1;
export const SPRINT_TARGET = 18000;
export const SPRINT_STEPS = 240;
export const SPRINT_GENERATORS = [
  { id: "students", name: "Study group", cost: 12000, cps: 2000 },
  { id: "clubs", name: "Campus club", cost: 50000, cps: 9000 },
  { id: "alumni", name: "Alumni network", cost: 140000, cps: 28000 },
] as const;
export const SPRINT_UPGRADES = [
  {
    id: "nose",
    name: "Lucky nose",
    description: "Taps earn 3 offerings instead of 1.",
    cost: 18000,
  },
  {
    id: "spirit",
    name: "Campus spirit",
    description: "All generators produce 75% more.",
    cost: 110000,
  },
] as const;
export type SprintAction =
  | { step: number; type: "tap" }
  | { step: number; type: "generator"; id: number }
  | { step: number; type: "upgrade"; id: string };
export interface SprintState {
  step: number;
  balance: number;
  earned: number;
  remainder: number;
  generators: number[];
  upgrades: string[];
  lastTap: number;
  actions: SprintAction[];
}
export const newSprint = (): SprintState => ({
  step: 0,
  balance: 0,
  earned: 0,
  remainder: 0,
  generators: [0, 0, 0],
  upgrades: [],
  lastTap: -1,
  actions: [],
});
export const sprintCps = (s: SprintState) =>
  Math.round(
    SPRINT_GENERATORS.reduce((n, g, i) => n + g.cps * s.generators[i], 0) *
      (s.upgrades.includes("spirit") ? 1.75 : 1),
  );
export const sprintPrice = (s: SprintState, index: number) =>
  Math.ceil(
    (SPRINT_GENERATORS[index].cost * Math.pow(1.22, s.generators[index])) /
      1000,
  ) * 1000;
export function advanceSprint(s: SprintState, target: number) {
  const to = Math.max(s.step, Math.min(SPRINT_STEPS, Math.floor(target)));
  const numerator = (to - s.step) * sprintCps(s) + s.remainder;
  const earned = Math.floor(numerator / 4);
  return {
    ...s,
    step: to,
    balance: s.balance + earned,
    earned: s.earned + earned,
    remainder: numerator % 4,
  };
}
export function actSprint(state: SprintState, action: SprintAction) {
  let s = advanceSprint(state, action.step);
  if (s.step >= SPRINT_STEPS || action.step < state.step) return s;
  if (action.type === "tap") {
    if (s.lastTap === s.step) return s;
    const amount = s.upgrades.includes("nose") ? 3000 : 1000;
    s = {
      ...s,
      lastTap: s.step,
      balance: s.balance + amount,
      earned: s.earned + amount,
    };
  } else if (action.type === "generator") {
    if (!Number.isInteger(action.id) || !SPRINT_GENERATORS[action.id]) return s;
    const cost = sprintPrice(s, action.id);
    if (cost > s.balance) return s;
    s = {
      ...s,
      balance: s.balance - cost,
      generators: s.generators.map((n, i) => (i === action.id ? n + 1 : n)),
    };
  } else {
    const up = SPRINT_UPGRADES.find((u) => u.id === action.id);
    if (!up || s.upgrades.includes(up.id) || s.balance < up.cost) return s;
    s = {
      ...s,
      balance: s.balance - up.cost,
      upgrades: [...s.upgrades, up.id],
    };
  }
  return { ...s, actions: [...s.actions, { ...action, step: s.step }] };
}
export function replaySprint(actions: SprintAction[]) {
  if (!Array.isArray(actions) || actions.length > 1000)
    throw Error("Invalid sprint journal.");
  let s = newSprint();
  for (const a of actions) {
    if (
      !a ||
      !Number.isInteger(a.step) ||
      a.step < 0 ||
      a.step >= 240 ||
      a.step < s.step ||
      !["tap", "generator", "upgrade"].includes(a.type)
    )
      throw Error("Invalid sprint action.");
    const next = actSprint(s, a);
    if (next.actions.length !== s.actions.length + 1)
      throw Error("Invalid or unaffordable sprint action.");
    s = next;
  }
  return advanceSprint(s, SPRINT_STEPS);
}
/** Fixed curve, version 1: 1,000 points at 18,000 total offerings.
 * Spending never reduces total generated offerings. */
export const sprintScore = (milliOfferings: number) =>
  Math.max(
    0,
    Math.min(
      1000,
      Math.floor(
        (1000 * Math.log1p(Math.max(0, milliOfferings) / 1000)) /
          Math.log1p(SPRINT_TARGET),
      ),
    ),
  );
