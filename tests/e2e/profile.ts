import type { Page } from "@playwright/test";

/** Existing suites test the games, not the first-visit name prompt. */
export async function seedProfile(page: Page, name = "E2E Tester") {
  await page.addInitScript((playerName) => {
    if (!localStorage.getItem("campus-games:profile:v1"))
      localStorage.setItem(
        "campus-games:profile:v1",
        JSON.stringify({
          version: 1,
          name: playerName,
          createdAt: "2026-01-01T00:00:00.000Z",
        }),
      );
  }, name);
}
