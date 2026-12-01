import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { seedProfile } from "./profile";
const mysteries = ["a", "b", "c"].flatMap((part) =>
  JSON.parse(readFileSync(`src/detective/data-${part}.json`, "utf8")),
);
async function nav(page: Page, label: string) {
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  if (!(await navigation.isVisible()))
    await page.getByRole("button", { name: "Toggle navigation" }).click();
  await navigation.getByRole("button", { name: label, exact: true }).click();
}
async function pin(page: Page) {
  await page.getByRole("button", { name: "Pin map center" }).click();
  await expect(page.getByRole("button", { name: "Lock in guess" })).toBeEnabled(
    { timeout: 20000 },
  );
  await page.getByRole("button", { name: "Lock in guess" }).click();
}
async function finishPhoto(page: Page, record?: string[]) {
  for (let i = 0; i < 5; i++) {
    if (record)
      record.push(
        (await page.locator(".photo-frame img").getAttribute("src"))!,
      );
    await pin(page);
    await page
      .getByRole("button", {
        name: i === 4 ? "See my results" : "Next round",
        exact: true,
      })
      .click();
  }
  await expect(page.locator(".results")).toBeVisible();
}
async function solveCase(page: Page) {
  const clue = await page
    .locator(".evidence-card")
    .first()
    .locator("p")
    .innerText();
  const m = mysteries.find((m) => m.clues[0].text === clue);
  expect(m).toBeTruthy();
  await page
    .getByRole("combobox", { name: "Search campus locations" })
    .fill(m.answer);
  await page.getByRole("button", { name: "Submit guess", exact: true }).click();
  return m;
}
test.beforeEach(async ({ page }) =>
  seedProfile(page, "Arcade " + crypto.randomUUID().slice(0, 8)),
);
test("brand, seven navigation destinations, original game art, metadata and first viewport", async ({
  page,
}) => {
  const errors: string[] = [];
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page).toHaveTitle(/Terp Arcade/);
  await expect(
    page.getByRole("heading", {
      name: "Your campus. Your arcade.",
      exact: true,
    }),
  ).toBeVisible();
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  for (const label of [
    "Home",
    "Games",
    "Daily Challenge",
    "Leaderboards",
    "Achievements",
    "Profile",
    "Settings",
  ])
    await expect(
      navigation.getByRole("button", { name: label, exact: true }),
    ).toBeVisible();
  await expect(page.locator(".arcade-game-cards article")).toHaveCount(3);
  for (const module of [
    "/src/clicker/Clicker.tsx",
    "/src/detective/Detective.tsx",
    "/src/components/Game.tsx",
    "/src/components/CampusMap.tsx",
  ])
    expect(requests.some((url) => url.includes(module))).toBe(false);
  await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute(
    "content",
    "Terp Arcade",
  );
  await page.screenshot({
    path: path.join(tmpdir(), "terp-arcade-home-desktop.png"),
    fullPage: true,
    animations: "disabled",
  });
  await nav(page, "Daily Challenge");
  await expect(page.locator(".daily-game-list article")).toHaveCount(3);
  await expect(page.locator(".daily-total")).toContainText("0");
  await page.screenshot({
    path: path.join(tmpdir(), "terp-arcade-daily-desktop.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.setViewportSize({ width: 1468, height: 1071 });
  await page.screenshot({
    path: path.join(tmpdir(), "terp-arcade-daily-native.png"),
    animations: "disabled",
  });
  await nav(page, "Home");
  await page.setViewportSize({ width: 1135, height: 1386 });
  await page.screenshot({
    path: path.join(tmpdir(), "terp-arcade-home-native.png"),
    animations: "disabled",
  });
  expect(errors).toEqual([]);
});
test("daily trio plays all three games, normalizes totals, and never changes the ordinary Clicker save", async ({
  page,
}) => {
  test.setTimeout(90000);
  const original =
    '{"game":"testudo-clicker","version":1,"offerings":"12345","lifetime":"67890"}';
  await page.addInitScript(
    (value) => localStorage.setItem("testudo-clicker:save:v1", value),
    original,
  );
  await page.route("**/api/daily**", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: '{"error":"Offline test"}',
    }),
  );
  await page.goto("/#daily");
  await page
    .locator(".daily-game-list article")
    .nth(1)
    .getByRole("button", { name: "Play daily" })
    .click();
  await expect(page.locator(".detective-hud")).toContainText("Daily mystery");
  await solveCase(page);
  await page
    .getByRole("button", { name: "See investigation results", exact: true })
    .click();
  await nav(page, "Daily Challenge");
  await expect(page.locator(".daily-progress")).toContainText("1 of 3");
  await page
    .locator(".daily-game-list article")
    .nth(0)
    .getByRole("button", { name: "Play daily" })
    .click();
  await finishPhoto(page);
  await nav(page, "Daily Challenge");
  await expect(page.locator(".daily-progress")).toContainText("2 of 3");
  await page
    .locator(".daily-game-list article")
    .nth(2)
    .getByRole("button", { name: "Play daily" })
    .click();
  await page.clock.install();
  await page
    .getByRole("button", { name: "Start 60-second sprint", exact: true })
    .click();
  const turtle = page.getByRole("button", {
    name: "Offer to Testudo",
    exact: true,
  });
  for (let i = 0; i < 14; i++) {
    await turtle.click();
    await page.clock.fastForward(1000);
  }
  await page.getByRole("button", { name: /Buy · 12$/, exact: false }).click();
  await page.clock.fastForward(47000);
  await expect(
    page.getByRole("heading", { name: "Sprint complete." }),
  ).toBeVisible();
  const store = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("terp-arcade:daily:v1")!),
  );
  const entry = Object.values(store.days).find(
    (d: any) => Object.keys(d.games).length === 3,
  ) as any;
  expect(entry).toBeTruthy();
  expect(entry.games.detective.score).toBe(1000);
  expect(entry.games.terpguessr.score).toBe(
    Math.round(entry.games.terpguessr.raw / 25),
  );
  expect(store.unlocked).toContain("trio-first");
  expect(
    await page.evaluate(() => localStorage.getItem("testudo-clicker:save:v1")),
  ).toBe(original);
  await page
    .getByRole("button", { name: "Daily challenge results", exact: true })
    .click();
  await expect(page.locator(".daily-progress")).toContainText("3 of 3");
  await expect(page.locator(".daily-score-panel .daily-total")).toContainText(
    Object.values(entry.games)
      .reduce((sum: number, r: any) => sum + r.score, 0)
      .toLocaleString(),
  );
});
test("paused photo and detective rounds survive game switching and reload", async ({
  page,
}) => {
  await page.goto("/#terpguessr");
  await page.getByRole("button", { name: "Play now", exact: true }).click();
  const photo = await page.locator(".photo-frame img").getAttribute("src");
  await pin(page);
  await nav(page, "Games");
  await expect(page.locator(".game")).toBeHidden();
  await page
    .getByRole("button", { name: "Continue TerpGuessr", exact: true })
    .click();
  await expect(page.locator(".photo-frame img")).toHaveAttribute("src", photo!);
  await expect(
    page.getByRole("button", { name: "Next round", exact: true }),
  ).toBeVisible();
  await nav(page, "Games");
  await page.getByRole("button", { name: "Open a case", exact: true }).click();
  await page.getByRole("button", { name: "Open a case", exact: true }).click();
  await page
    .getByRole("button", { name: "Reveal next clue", exact: true })
    .click();
  const text = await page
    .locator(".evidence-card")
    .first()
    .locator("p")
    .innerText();
  await nav(page, "Games");
  await page.reload();
  await page
    .getByRole("button", { name: "Continue Campus Detective", exact: true })
    .click();
  await expect(page.locator(".evidence-card.revealed")).toHaveCount(2);
  await expect(page.locator(".evidence-card").first().locator("p")).toHaveText(
    text,
  );
  await nav(page, "Games");
  await page
    .getByRole("button", { name: "Continue TerpGuessr", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Next round", exact: true }),
  ).toBeVisible();
});
test("result card downloads have the exact three social dimensions and friend links reproduce photo order", async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  await page.goto("/#terpguessr");
  await page.getByRole("button", { name: "Play now", exact: true }).click();
  const photos: string[] = [];
  await finishPhoto(page, photos);
  for (const [format, w, h] of [
    ["square", 1080, 1080],
    ["story", 1080, 1920],
    ["landscape", 1200, 630],
  ] as const) {
    await page.getByLabel("Image format", { exact: true }).selectOption(format);
    const pending = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Download result card", exact: true })
      .click();
    const download = await pending;
    const filename = path.join(tmpdir(), `arcade-result-${format}.png`);
    await download.saveAs(filename);
    const image = await sharp(filename).metadata();
    expect(image.width).toBe(w);
    expect(image.height).toBe(h);
  }
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          (window as any).__friendLink = text;
        },
      },
    });
  });
  await page
    .getByRole("button", { name: "Challenge a friend", exact: true })
    .click();
  const link = await page.evaluate(
    () => (window as any).__friendLink as string,
  );
  expect(link).toContain("#challenge=");
  const payload = JSON.parse(
    Buffer.from(
      link.split("#challenge=")[1].replaceAll("-", "+").replaceAll("_", "/"),
      "base64",
    ).toString(),
  );
  expect(payload).not.toHaveProperty("rounds");
  expect(JSON.stringify(payload)).not.toMatch(
    /answer|solution|locationId|latitude|longitude|playerId|token/,
  );
  const other = await browser.newPage();
  await seedProfile(other, "Friend " + crypto.randomUUID().slice(0, 8));
  await other.goto(link);
  await expect(other.getByText(/original score is reported/)).toBeVisible();
  await other
    .getByRole("button", { name: "Accept friend challenge", exact: true })
    .click();
  const received: string[] = [];
  await finishPhoto(other, received);
  expect(received).toEqual(photos);
  await expect(other.locator(".friend-comparison tbody tr")).toHaveCount(5);
  await expect(other.locator(".friend-comparison")).toContainText(
    "locally reported",
  );
  await other.close();
});
test("detective challenges use the same ordered cases and report comparisons without exposing solutions in the link", async ({
  page,
  browser,
}) => {
  await page.goto("/#detective");
  await page.getByRole("button", { name: "Open a case", exact: true }).click();
  const answers: string[] = [];
  for (let i = 0; i < 5; i++) {
    answers.push((await solveCase(page)).answer);
    await page
      .getByRole("button", {
        name: i === 4 ? "See investigation results" : "Next mystery",
        exact: true,
      })
      .click();
  }
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", {
      value: undefined,
      configurable: true,
    });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (t: string) => {
          (window as any).__friendLink = t;
        },
      },
      configurable: true,
    });
  });
  await page
    .getByRole("button", { name: "Challenge a friend", exact: true })
    .click();
  const link = await page.evaluate(
    () => (window as any).__friendLink as string,
  );
  for (const answer of answers) expect(link).not.toContain(answer);
  const other = await browser.newPage();
  await seedProfile(other, "Detective " + crypto.randomUUID().slice(0, 7));
  await other.goto(link);
  await other
    .getByRole("button", { name: "Accept friend challenge", exact: true })
    .click();
  for (let i = 0; i < 5; i++) {
    expect((await solveCase(other)).answer).toBe(answers[i]);
    await other
      .getByRole("button", {
        name: i === 4 ? "See investigation results" : "Next mystery",
        exact: true,
      })
      .click();
  }
  await expect(other.locator(".friend-comparison")).toContainText(
    "A campus tie.",
  );
  await other.close();
});
test("privacy opt-out works without analytics requests, backend failures stay non-blocking, and public admin access is denied", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (r) => {
    if (/posthog|vercel-insights|insights\/script/.test(r.url()))
      requests.push(r.url());
  });
  await page.goto("/#settings");
  await page.getByLabel("Allow optional usage analytics").check();
  await page.getByLabel("Allow optional usage analytics").uncheck();
  await expect(
    page.getByLabel("Allow optional usage analytics"),
  ).not.toBeChecked();
  await page.reload();
  await expect(
    page.getByLabel("Allow optional usage analytics"),
  ).not.toBeChecked();
  expect(requests).toEqual([]);
  await page.goto("/#analytics-admin");
  await expect(page.getByRole("alert")).toContainText(
    /Administrator|Player code|Not registered/,
  );
  await page.route("**/api/**", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: '{"error":"Service offline"}',
    }),
  );
  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      name: "Your campus. Your arcade.",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Open a case", exact: true }).click();
  await page.getByRole("button", { name: "Open a case", exact: true }).click();
  await solveCase(page);
  await expect(page.locator(".case-reveal h2")).toBeVisible();
});
test("private groups are visible only to members and invite codes work", async ({
  page,
  browser,
}) => {
  await page.goto("/#profile");
  await page
    .getByLabel("Private group name", { exact: true })
    .fill("QA friends");
  await page
    .getByRole("button", { name: "Create private group", exact: true })
    .click();
  await expect(page.locator(".player-community > article")).toHaveCount(1);
  const code = await page
    .locator(".player-community > article code")
    .innerText();
  const other = await browser.newPage();
  await seedProfile(other, "Group " + crypto.randomUUID().slice(0, 8));
  await other.goto("/#profile");
  await expect(other.locator(".player-community > article")).toHaveCount(0);
  await other.getByLabel("Group invite code", { exact: true }).fill(code);
  await other.getByRole("button", { name: "Join group", exact: true }).click();
  await expect(other.locator(".player-community > article")).toHaveCount(1);
  await expect(other.locator(".player-community > article li")).toHaveCount(2);
  await other.close();
});
test("mobile navigation, daily module, and sprint controls stay usable with no horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.screenshot({
    path: path.join(tmpdir(), "terp-arcade-home-mobile.png"),
    fullPage: true,
    animations: "disabled",
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await nav(page, "Daily Challenge");
  await expect(
    page.getByRole("heading", {
      name: "The Daily Terp Challenge",
      exact: true,
    }),
  ).toBeVisible();
  await page.screenshot({
    path: path.join(tmpdir(), "terp-arcade-daily-mobile.png"),
    fullPage: true,
    animations: "disabled",
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page
    .locator(".daily-game-list article")
    .nth(2)
    .getByRole("button", { name: "Play daily" })
    .click();
  await page.route("**/api/daily**", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: '{"error":"Offline"}',
    }),
  );
  await page.clock.install();
  await page.getByRole("button", { name: "Start 60-second sprint" }).click();
  await page
    .getByRole("button", { name: "Offer to Testudo", exact: true })
    .press("Enter");
  await page.clock.fastForward(1000);
  await page
    .getByRole("button", { name: "Offer to Testudo", exact: true })
    .press("Space");
  await expect(page.locator(".sprint-turtle strong")).toHaveText("2");
  await page.screenshot({
    path: path.join(tmpdir(), "terp-arcade-sprint-mobile.png"),
    fullPage: true,
    animations: "disabled",
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
