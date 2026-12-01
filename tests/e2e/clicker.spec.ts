import { test, expect, type Page } from "@playwright/test";
import { seedProfile } from "./profile";

const SAVE = "testudo-clicker:save:v1";
const balance = (page: Page) => page.getByTestId("balance");

async function saveState(page: Page, patch: Record<string, unknown>) {
  // Build a real save through the game, then patch fields for the scenario.
  await page.goto("/#clicker");
  await page.getByTestId("testudo").click();
  // Leaving the game unmounts it, which saves; then patch the stored save.
  await page.getByRole("button", { name: "Games", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Continue Testudo Clicker" }),
  ).toBeVisible();
  await page.evaluate(
    ([key, p]) => {
      const raw = JSON.parse(localStorage.getItem(key as string)!);
      localStorage.setItem(
        key as string,
        JSON.stringify({ ...raw, ...(p as object) }),
      );
    },
    [SAVE, patch],
  );
}

test.describe("first visit", () => {
  test("asks a new player for a name, then remembers them", async ({
    page,
  }) => {
    await page.goto("/");
    const dialog = page.getByRole("dialog", {
      name: /What should we call you/,
    });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Player name").fill("x");
    await dialog.getByRole("button", { name: "Start playing" }).click();
    await expect(dialog.getByRole("alert")).toContainText("3–20");
    const name = `Terp ${Date.now() % 100000}`;
    await dialog.getByLabel("Player name").fill(name);
    await dialog.getByRole("button", { name: "Start playing" }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole("button", { name: "Profile", exact: true }).click();
    await expect(page.locator(".profile-title h1")).toHaveText(name);
    await page.reload();
    await expect(page.getByRole("dialog")).toBeHidden();
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "Show player code" }).click();
    await expect(page.getByTestId("player-code")).toHaveText(
      /^[0-9a-f]{16}\.[A-Za-z0-9_-]+$/,
    );
  });

  test("ranks a server-verified score on the leaderboard", async ({ page }) => {
    await page.goto("/");
    const name = `Ranked ${Date.now() % 100000}`;
    await page.getByLabel("Player name").fill(name);
    await page.getByRole("button", { name: "Start playing" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    // Submit a Classic game through the same client API the game uses.
    const result = await page.evaluate(async () => {
      const profile = JSON.parse(
        localStorage.getItem("campus-games:profile:v1")!,
      );
      const starter = await (await fetch("/locations-starter.json")).json();
      const list = (
        Array.isArray(starter) ? starter : starter.locations
      ).filter(
        (l: { enabled: boolean; cameraStatus: string }) =>
          l.enabled && l.cameraStatus !== "needs-review",
      );
      const seen = new Set<string>();
      const rounds = [];
      for (const l of list) {
        const site = l.siteId || l.id;
        if (seen.has(site)) continue;
        seen.add(site);
        rounds.push({ id: l.id, guess: { lat: l.lat, lng: l.lng } });
        if (rounds.length === 5) break;
      }
      const res = await fetch("/api/scores", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${profile.playerId}.${profile.token}`,
        },
        body: JSON.stringify({ game: "terpguessr", mode: "classic", rounds }),
      });
      return res.json();
    });
    expect(result).toMatchObject({ accepted: true, score: 25000 });
    await page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("button", { name: "Leaderboards", exact: true })
      .click();
    await page.getByRole("button", { name: "All-time" }).first().click();
    const row = page.locator(".board-table li.you");
    await expect(row).toContainText(name);
    await expect(row).toContainText("25,000");
    await expect(page.getByText("Scored by the server")).toBeVisible();
  });
});

test.describe("Testudo Clicker", () => {
  test.beforeEach(async ({ page }) => seedProfile(page, "Clicker Tester"));

  test("clicks, buys, upgrades, and keeps progress across games and reloads", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Testudo Clicker" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Start clicking" }).click();
    const testudo = page.getByTestId("testudo");
    for (let i = 0; i < 40; i++) await testudo.click();
    await expect(balance(page)).toHaveText(/^(39|40|41)$/);
    await page.getByTestId("buy-freshman").click();
    await expect(page.getByTestId("buy-freshman")).toContainText("1");
    await expect(page.getByText("Fear the Turtle").first()).toBeVisible();
    // Rub the Nose unlocks after 30 clicks and costs 100.
    for (let i = 0; i < 80; i++) await testudo.click();
    await page.getByTestId("upgrade-rub-nose").click();
    await expect(testudo).toHaveAttribute("aria-label", /for 2 offerings/);
    // Bulk buying quotes ten at once.
    await page.getByRole("button", { name: "×10", exact: true }).click();
    await expect(page.getByTestId("buy-freshman")).toHaveAttribute(
      "aria-label",
      /Buy 10 Lost Freshmen/,
    );
    // Leave for another game and come back.
    const before = Number(
      (await balance(page).textContent())!.replace(/,/g, ""),
    );
    await page.getByRole("button", { name: "Games", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Continue Testudo Clicker" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Play TerpGuessr" }).click();
    await page.goto("/#clicker");
    const after = Number(
      (await balance(page).textContent())!.replace(/,/g, ""),
    );
    expect(after).toBeGreaterThanOrEqual(before);
    await page.reload();
    await expect(page.getByTestId("buy-freshman")).toContainText("1");
    await expect(testudo).toHaveAttribute("aria-label", /for 2 offerings/);
  });

  test("welcomes the player back with offline earnings", async ({ page }) => {
    await saveState(page, {
      generators: { sleepy: 10 },
      lastTick: Date.now() - 2 * 3600_000,
    });
    await page.goto("/#clicker");
    const dialog = page.getByRole("dialog", { name: "Welcome back, Terp." });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("2h");
    // 10/s × 50% × 7,200 s ≈ 36,000
    await expect(page.getByTestId("offline-earned")).toHaveText(
      /^3[56],\d{3}$/,
    );
    await dialog.getByRole("button", { name: "Back to the turtle" }).click();
    await page.reload();
    await expect(page.getByRole("dialog")).toBeHidden(); // no duplicate reward
  });

  test("spawns a clickable Golden Testudo", async ({ page }) => {
    await saveState(page, {
      nextGoldenAt: Date.now() - 1000,
      generators: { sleepy: 5 },
    });
    await page.goto("/#clicker");
    const golden = page.getByTestId("golden");
    await expect(golden).toBeVisible({ timeout: 5000 });
    // It bobs constantly, so Playwright never sees it "hold still". Check that it
    // is the topmost element at its center, then click it.
    await page.waitForTimeout(500);
    const onTop = await golden.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(
        document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
      );
    });
    expect(onTop).toBe(true);
    await golden.dispatchEvent("click");
    await expect(
      page.locator(".toast-golden, .toast-collectible").first(),
    ).toBeVisible();
    await expect(golden).toBeHidden();
  });

  test("exports, imports, recovers from corruption, and resets", async ({
    page,
  }) => {
    await saveState(page, { offerings: "123456", lifetime: "999999" });
    await page.goto("/#clicker");
    await expect(balance(page)).toHaveText(/^123,4\d\d$/);
    await page.getByRole("button", { name: "Options", exact: true }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export save" }).click();
    const file = await (await download).path();
    expect(file).toBeTruthy();
    const code = await page.evaluate(() => {
      const raw = JSON.parse(localStorage.getItem("testudo-clicker:save:v1")!);
      return btoa(
        JSON.stringify({ game: "testudo-clicker", ...raw, offerings: "777" }),
      );
    });
    await page.getByLabel("Or paste a save code").fill(code);
    await page.getByRole("button", { name: "Load pasted save" }).click();
    await page.getByRole("button", { name: "Import save" }).click();
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await expect(balance(page)).toHaveText(/^77\d$/);

    // Leave the game first so its exit save doesn't overwrite the damage.
    await page.getByRole("button", { name: "Games", exact: true }).click();
    await page.evaluate(() =>
      localStorage.setItem("testudo-clicker:save:v1", "{broken"),
    );
    await page.goto("/#clicker");
    await expect(page.getByText(/couldn't be read/)).toBeVisible();
    expect(
      await page.evaluate(() =>
        localStorage.getItem("testudo-clicker:save:corrupt-backup"),
      ),
    ).toBe("{broken");

    await page.getByRole("button", { name: "Options", exact: true }).click();
    await page.getByRole("button", { name: "Reset progress" }).click();
    await page.getByRole("button", { name: "Reset everything" }).click();
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await expect(balance(page)).toHaveText("0");
  });

  test("works with touch-sized panels on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/#clicker");
    await page.getByTestId("testudo").click();
    await page.getByRole("button", { name: "Shop", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: /Campus shop/ }),
    ).toBeVisible();
    await expect(page.getByTestId("testudo")).toBeHidden();
    await page.locator(".mobile-balance button").click();
    await page.getByRole("button", { name: "Campus", exact: true }).click();
    await expect(page.getByText("CAMPUS WIRE")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
  });
});
