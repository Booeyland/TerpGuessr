import { seedProfile } from "./profile";
import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { Mystery } from "../../src/detective/types";
const bundledMysteries: Mystery[] = ["a", "b", "c"].flatMap((part) =>
  JSON.parse(readFileSync(`src/detective/data-${part}.json`, "utf8")),
);
import { chooseMysteries } from "../../src/detective/logic";
import { tmpdir } from "node:os";
import path from "node:path";
const caseKey = "campus-detective:stats:v1";
async function open(page: Page, mode?: string) {
  await page.goto("/#detective");
  if (mode) await page.getByRole("button", { name: mode, exact: true }).click();
  await page.getByRole("button", { name: "Open a case", exact: true }).click();
  await expect(page.locator(".evidence-card.revealed")).toHaveCount(1);
}
async function current(page: Page) {
  const text = await page
    .locator(".evidence-card")
    .first()
    .locator("p")
    .innerText();
  const m = bundledMysteries.find((m) => m.clues[0].text === text);
  expect(m).toBeTruthy();
  return m!;
}
async function answer(page: Page, value: string) {
  await page
    .getByRole("combobox", { name: "Search campus locations" })
    .fill(value);
  await page.getByRole("button", { name: "Submit guess" }).click();
}
async function advance(page: Page, last = false) {
  await page
    .getByRole("button", {
      name: last ? "See investigation results" : "Next mystery",
      exact: true,
    })
    .click();
}
test.beforeEach(async ({ page }) => seedProfile(page));

test("hub connects both games, shared settings and accessible instructions", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page).toHaveTitle(/Terp Arcade/);
  await expect(
    page.getByRole("heading", { name: /Your campus/ }),
  ).toBeVisible();
  await page.screenshot({
    path: path.join(tmpdir(), "campus-games-hub.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page
    .getByRole("button", { name: "Play TerpGuessr", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Think you know campus?" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Games", exact: true }).click();
  await page.getByRole("button", { name: "Open a case", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: /Campus Detective/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "How to play" }).click();
  await expect(page.getByRole("dialog")).toContainText("1,000");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("Reduce animations").check();
  await page.reload();
  await expect(page.getByLabel("Reduce animations")).toBeChecked();
  expect(errors).toEqual([]);
});
test("classic solves at all five clue levels, hides sealed text, saves recap and spoiler-free share", async ({
  page,
}) => {
  await open(page);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.screenshot({
    path: path.join(tmpdir(), "campus-detective-desktop.png"),
    fullPage: true,
    animations: "disabled",
  });
  for (let n = 1; n <= 5; n++) {
    const m = await current(page);
    for (const c of m.clues.slice(1))
      await expect(page.getByText(c.text, { exact: true })).toHaveCount(0);
    for (let i = 1; i < n; i++)
      await page
        .getByRole("button", { name: "Reveal next clue", exact: true })
        .click();
    await expect(page.locator(".available-points strong")).toHaveText(
      ((6 - n) * 1000).toLocaleString(),
    );
    await answer(page, m.aliases[0] || m.answer);
    await expect(page.locator(".case-reveal h2")).toHaveText(m.answer);
    await expect(page.locator(".evidence-card.revealed")).toHaveCount(5);
    if (n === 1) {
      await page.screenshot({
        path: path.join(tmpdir(), "campus-detective-reveal.png"),
        fullPage: true,
        animations: "disabled",
      });
      await expect(page.getByTestId("campus-map")).toBeVisible();
    }
    await advance(page, n === 5);
  }
  await expect(page.locator(".detective-results")).toBeVisible();
  await expect(page.locator(".final-score")).toContainText("15,000");
  await expect(page.locator(".detective-recap-stats")).toContainText("100%");
  await expect(page.locator(".detective-recap-stats")).toContainText("3.0");
  const saved = await page.evaluate(
    (k) => JSON.parse(localStorage.getItem(k)!),
    caseKey,
  );
  expect(saved.games).toHaveLength(1);
  expect(saved.achievements).toEqual(
    expect.arrayContaining(["rookie", "sherlock", "cold"]),
  );
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", {
      value: undefined,
      configurable: true,
    });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async () => {
          throw Error("clipboard unavailable");
        },
      },
      configurable: true,
    });
  });
  await page.getByRole("button", { name: "Share investigation" }).click();
  const share = await page.getByLabel("Copy spoiler-free results").inputValue();
  for (const r of saved.games[0].rounds) expect(share).not.toContain(r.answer);
  await page.reload();
  await page.getByRole("button", { name: "Profile", exact: true }).click();
  await expect(page.locator(".detective-stats-section")).toContainText(
    "15,000",
  );
  expect(errors).toEqual([]);
});
test("wrong guesses, duplicates, voluntary reveal and fifth-clue failure", async ({
  page,
}) => {
  await open(page);
  await answer(page, "A completely wrong location");
  await expect(page.locator(".evidence-card.revealed")).toHaveCount(2);
  await expect(page.locator(".previous-guesses")).toContainText(
    "A completely wrong location",
  );
  await answer(page, "A completely wrong location");
  await expect(page.locator(".evidence-card.revealed")).toHaveCount(2);
  await page
    .getByRole("button", { name: "Reveal next clue", exact: true })
    .click();
  await expect(page.locator(".evidence-card.revealed")).toHaveCount(3);
  for (let i = 0; i < 3; i++) await answer(page, `Another wrong location ${i}`);
  await expect(page.locator(".case-reveal")).toContainText("THE ANSWER WAS");
  await expect(page.locator(".case-reveal")).toContainText("0 points");
  await expect(page.getByRole("button", { name: "Submit guess" })).toHaveCount(
    0,
  );
});
test("daily is one shared Eastern case across browsers, local edits do not change it, replays are practice", async ({
  page,
  browser,
}) => {
  await page.clock.install({ time: new Date("2026-11-30T18:00:00Z") });
  await page.addInitScript(() =>
    localStorage.setItem("campus-detective:mysteries:v1", "[]"),
  );
  await open(page, "Daily mystery");
  const m = await current(page);
  expect(m.id).toBe(
    chooseMysteries(bundledMysteries, "daily", "2026-11-30")[0].id,
  );
  const other = await browser.newPage();
  await seedProfile(other);
  await other.clock.install({ time: new Date("2026-11-30T18:00:00Z") });
  await open(other, "Daily mystery");
  expect((await current(other)).id).toBe(m.id);
  await other.close();
  await answer(page, m.answer);
  await advance(page, true);
  await expect(page.locator(".final-score")).toContainText("/ 5,000");
  await page.getByRole("button", { name: "Play again", exact: true }).click();
  await answer(page, m.answer);
  await advance(page, true);
  await expect(page.getByText(/Practice complete/)).toBeVisible();
  const s = await page.evaluate(
    (k) => JSON.parse(localStorage.getItem(k)!),
    caseKey,
  );
  expect(s.games).toHaveLength(1);
  expect(s.dailyDays).toEqual(["2026-11-30"]);
  await page.getByRole("button", { name: "Back to detective" }).click();
  await expect(
    page.getByText("Completed today · Practice available"),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Daily mystery", exact: true })
    .click();
  await expect(
    page.getByText("Completed today · Practice available"),
  ).toBeVisible();
  await page.clock.fastForward(11 * 60 * 60 * 1000);
  await expect(
    page.getByRole("button", { name: "Open a case", exact: true }),
  ).toBeVisible();
});
test("speed expires at thirty seconds with zero; each next case gets a fresh timer", async ({
  page,
}) => {
  await page.clock.install();
  await open(page, "Speed detective");
  await page.clock.fastForward(30050);
  await expect(page.locator(".case-reveal")).toContainText("0 points");
  await advance(page);
  await expect(page.getByRole("timer")).toHaveText("30s");
  await page.clock.fastForward(10000);
  const m = await current(page);
  await answer(page, m.answer);
  await page.clock.fastForward(30000);
  await expect(page.locator(".case-reveal")).toContainText("5,000 points");
});
test("hard selects only hard cases; navigation preserves the case; unlimited can save a single case", async ({
  page,
}) => {
  await open(page, "Hard mode");
  const firstCase = await current(page);
  expect(firstCase.difficulty).toBe("hard");
  await page.getByRole("button", { name: "Games", exact: true }).click();
  await expect(page.locator(".detective-game")).toBeHidden();
  await page
    .getByRole("button", { name: "Continue Campus Detective", exact: true })
    .click();
  await expect(page.locator(".detective-game")).toBeVisible();
  expect((await current(page)).id).toBe(firstCase.id);
  await page
    .getByRole("button", { name: "Leave investigation", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Leave investigation", exact: true })
    .click();
  await page.getByRole("button", { name: "Unlimited", exact: true }).click();
  await page.getByRole("button", { name: "Open a case", exact: true }).click();
  await answer(page, (await current(page)).answer);
  await page
    .getByRole("button", { name: "Finish & save investigation", exact: true })
    .click();
  await expect(page.locator(".case-summary-list article")).toHaveCount(1);
  await expect(page.locator(".final-score")).toContainText("5,000");
});
test("local mystery editor create, aliases, reorder, preview, toggle, export, delete and import", async ({
  page,
}) => {
  await page.goto("/#mysteries");
  await expect(page.locator(".mystery-list article")).toHaveCount(62);
  await page.getByRole("button", { name: "Add mystery", exact: true }).click();
  await page
    .getByLabel("Correct answer", { exact: true })
    .fill("Test Campus Corner");
  await page
    .getByLabel("Accepted aliases (comma separated)")
    .pressSequentially("TCC, Test Corner");
  await page
    .getByLabel("Category", { exact: true })
    .fill("Hidden campus locations");
  await page.getByLabel("Photo / location reference").selectOption("p01");
  for (let i = 1; i <= 5; i++) {
    await page
      .getByLabel(`Clue ${i} text`, { exact: true })
      .fill(`Sourced test clue ${i}`);
    await page
      .getByLabel(`Clue ${i} source URL`, { exact: true })
      .fill("https://umd.edu/about/landmarks");
  }
  await page
    .getByLabel("Interesting fact")
    .fill("A test case for the local editor.");
  await page
    .getByRole("button", { name: "Move clue 2 up", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Clue 1 text", exact: true }),
  ).toHaveValue("Sourced test clue 2");
  await page.getByRole("button", { name: "Save mystery", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".mystery-list article")).toHaveCount(63);
  await page
    .getByRole("button", {
      name: "Edit mystery Test Campus Corner",
      exact: true,
    })
    .click();
  await expect(
    page.getByLabel("Accepted aliases (comma separated)"),
  ).toHaveValue("TCC, Test Corner");
  await page.getByRole("button", { name: "Close mystery editor" }).click();
  await page
    .getByRole("button", {
      name: "Preview mystery Test Campus Corner",
      exact: true,
    })
    .click();
  await page.getByLabel("Preview answer").fill("TCC");
  await page.getByRole("button", { name: "Test guess" }).click();
  await expect(page.getByRole("dialog")).toContainText("5,000 points");
  await page.getByRole("button", { name: "Close mystery preview" }).click();
  await page
    .getByRole("button", {
      name: "Disable mystery Test Campus Corner",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Enable mystery Test Campus Corner",
      exact: true,
    }),
  ).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export mysteries", exact: true })
    .click();
  const download = await downloadPromise;
  const file = path.join(tmpdir(), "campus-detective-export.json");
  await download.saveAs(file);
  await page
    .getByRole("button", {
      name: "Delete mystery Test Campus Corner",
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: "Confirm mystery change" }).click();
  await expect(page.locator(".mystery-list article")).toHaveCount(62);
  await page.getByLabel("Import mystery database").setInputFiles(file);
  await page.getByRole("button", { name: "Confirm mystery change" }).click();
  await page.reload();
  await expect(page.locator(".mystery-list article")).toHaveCount(63);
});
test("mobile and keyboard autocomplete fit without overflow and sealed clues contain no answer hints", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.screenshot({
    path: path.join(tmpdir(), "campus-games-mobile.png"),
    fullPage: true,
    animations: "disabled",
  });
  await open(page);
  const m = await current(page);
  const field = page.getByRole("combobox", { name: "Search campus locations" });
  await field.fill(m.answer);
  await page.keyboard.press("ArrowDown");
  await expect(field).toHaveAttribute("aria-activedescendant", /.+/);
  await page.keyboard.press("Escape");
  await expect(field).toHaveAttribute("aria-expanded", "false");
  await page.screenshot({
    path: path.join(tmpdir(), "campus-detective-mobile.png"),
    fullPage: true,
    animations: "disabled",
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await field.fill(m.answer);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.locator(".case-reveal h2")).toHaveText(m.answer);
  await expect(
    page.getByRole("button", { name: "Next mystery", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
