import {
  actSprint,
  advanceSprint,
  newSprint,
  sprintCps,
  sprintPrice,
  SPRINT_GENERATORS,
  SPRINT_UPGRADES,
  type SprintAction,
} from "../../src/platform/sprint.ts";
export function bot(
  tapsPerSecond: number,
  strategy: "none" | "greedy" | "saving" = "greedy",
) {
  let s = newSprint();
  const gap = 4 / tapsPerSecond;
  for (let step = 0; step < 240; step++) {
    s = advanceSprint(s, step);
    if (tapsPerSecond > 0 && step % gap === 0)
      s = actSprint(s, { type: "tap", step });
    if (strategy === "none") continue;
    for (let n = 0; n < 10; n++) {
      const remaining = (240 - step) / 4;
      const options: { action: SprintAction; gain: number; cost: number }[] =
        [];
      for (let i = 0; i < 3; i++) {
        const cost = sprintPrice(s, i);
        options.push({
          action: { type: "generator", id: i, step },
          cost,
          gain:
            SPRINT_GENERATORS[i].cps *
              (s.upgrades.includes("spirit") ? 1.75 : 1) *
              remaining -
            cost,
        });
      }
      for (const u of SPRINT_UPGRADES)
        if (!s.upgrades.includes(u.id)) {
          const gain =
            (u.id === "nose" ? tapsPerSecond * 2000 : sprintCps(s) * 0.75) *
              remaining -
            u.cost;
          options.push({
            action: { type: "upgrade", id: u.id, step },
            cost: u.cost,
            gain,
          });
        }
      const useful = options
        .filter((o) => o.gain > 0)
        .sort((a, b) =>
          strategy === "saving"
            ? b.gain - a.gain
            : b.gain / b.cost - a.gain / a.cost,
        );
      const best =
        strategy === "saving"
          ? useful[0]
          : useful.find((o) => o.cost <= s.balance);
      if (!best || best.cost > s.balance) break;
      s = actSprint(s, best.action);
    }
  }
  return advanceSprint(s, 240);
}
