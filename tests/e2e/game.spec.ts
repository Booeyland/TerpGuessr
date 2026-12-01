import { seedProfile } from "./profile";
import { test, expect } from "@playwright/test";
import { tmpdir } from "node:os";
import path from "node:path";
import { readFileSync } from "node:fs";
import sharp from "sharp";
const STARTER_COUNT = JSON.parse(
  readFileSync("src/locations.json", "utf8"),
).length;

test.beforeEach(async ({ page }) => seedProfile(page));

test("detailed map uses key-free tiles, switches to simple map, and makes no paid Google Maps requests", async ({
  page,
}) => {
  const googleRequests: string[] = [];
  const missingIconWarnings: string[] = [];
  page.on("console", (message) => {
    if (
      message.type() === "warning" &&
      message.text().includes("could not be loaded")
    )
      missingIconWarnings.push(message.text());
  });
  page.on("request", (request) => {
    if (request.url().includes("maps.googleapis.com"))
      googleRequests.push(request.url());
  });
  await page.goto("/#terpguessr");
  await page.getByRole("button", { name: "Play now" }).click();
  const map = page.getByTestId("campus-map");
  await expect(map).toHaveAttribute("data-map-ready", "true", {
    timeout: 20000,
  });
  await expect(map).toHaveAttribute("data-basemap", "openfreemap");
  await expect(page.locator(".maplibregl-canvas")).toBeVisible();
  await page.getByRole("button", { name: "Use simple map" }).click();
  await expect(map).toHaveAttribute("data-basemap", "openstreetmap");
  await expect(map).toHaveAttribute("data-map-ready", "true", {
    timeout: 20000,
  });
  await pin(page);
  await page.getByRole("button", { name: "Use detailed map" }).click();
  await expect(map).toHaveAttribute("data-basemap", "openfreemap");
  await expect(map).toHaveAttribute("data-map-ready", "true", {
    timeout: 20000,
  });
  expect(googleRequests).toEqual([]);
  expect(missingIconWarnings).toEqual([]);
});

test("unavailable vector tiles automatically fall back to the playable free simple map", async ({
  page,
}) => {
  await page.route("https://tiles.openfreemap.org/**", (route) =>
    route.abort(),
  );
  await page.goto("/#terpguessr");
  await page.getByRole("button", { name: "Play now" }).click();
  await expect(page.getByTestId("campus-map")).toHaveAttribute(
    "data-basemap",
    "openstreetmap",
    { timeout: 20000 },
  );
  await expect(page.getByTestId("campus-map")).toHaveAttribute(
    "data-map-ready",
    "true",
    { timeout: 20000 },
  );
  await pin(page);
  await page.getByRole("button", { name: "Lock in guess" }).click();
  await expect(page.locator(".camera-answer")).toContainText("Camera spot:");
});
async function pin(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "Pin map center" }).click();
  await expect(page.getByRole("button", { name: "Lock in guess" })).toBeEnabled(
    { timeout: 20000 },
  );
}
async function finish(page: import("@playwright/test").Page) {
  for (let i = 0; i < 5; i++) {
    await pin(page);
    await page.getByRole("button", { name: "Lock in guess" }).click();
    await expect(
      page.getByText("LOCATION REVEALED", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", {
        name: i === 4 ? "See my results" : "Next round",
        exact: true,
      })
      .click();
  }
  await expect(
    page.getByRole("heading", { name: "Your campus recap" }),
  ).toBeVisible();
}
test("classic loop, draggable marker, photo controls, sharing, persistence and honest local stats", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/#terpguessr");
  await expect(page).toHaveTitle(/TerpGuessr/);
  await expect(
    page.getByRole("heading", { name: "Think you know campus?" }),
  ).toBeVisible();
  await page.screenshot({
    animations: "disabled",
    path: path.join(tmpdir(), "terpguessr-desktop.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Play now" }).click();
  await expect(
    page.getByRole("button", { name: "Lock in guess" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Zoom in photograph" }).click();
  await expect(page.getByText("1.5×")).toBeVisible();
  await page.getByRole("button", { name: "Reset photograph" }).click();
  await page.getByRole("button", { name: "Expand map", exact: true }).click();
  await expect(page.locator(".guess-panel")).toHaveClass(/expanded/);
  const map = page.getByTestId("campus-map");
  await map.click({ position: { x: 200, y: 110 } });
  await expect(page.locator(".pin:not(.pin-correct)")).toBeVisible();
  const marker = page.locator(".leaflet-marker-draggable");
  const box = await marker.boundingBox();
  if (box) {
    await page.mouse.move(box.x + 14, box.y + 14);
    await page.mouse.down();
    await page.mouse.move(box.x + 45, box.y + 35, { steps: 5 });
    await page.mouse.up();
  }
  await page.getByRole("button", { name: "Shrink map" }).click();
  await page.screenshot({
    animations: "disabled",
    path: path.join(tmpdir(), "terpguessr-game.png"),
  });
  await finish(page);
  await expect(page.locator(".round-row")).toHaveCount(5);
  await page.screenshot({
    animations: "disabled",
    path: path.join(tmpdir(), "terpguessr-results.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Share results" }).click();
  await expect(
    page
      .getByRole("button", { name: "Copied to clipboard" })
      .or(page.getByText("Copy your results", { exact: true })),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Profile", exact: true }).click();
  await expect(page.getByText("UNLOCKED", { exact: true })).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  expect(errors).toEqual([]);
});
test("daily is consistent across browsers and practice does not duplicate scores or streaks", async ({
  page,
  browser,
}) => {
  await page.goto("/#terpguessr");
  await page.getByRole("button", { name: /Daily challenge A NEW/ }).click();
  await expect(page.getByText(/Next challenge in/)).toBeVisible();
  await page.getByRole("button", { name: "Play now" }).click();
  const source = await page.locator(".photo-frame img").getAttribute("src");
  const other = await browser.newPage();
  await seedProfile(other);
  await other.goto("/#terpguessr");
  await other.getByRole("button", { name: /Daily challenge A NEW/ }).click();
  await other.getByRole("button", { name: "Play now" }).click();
  await expect(other.locator(".photo-frame img")).toHaveAttribute(
    "src",
    source!,
  );
  await other.close();
  await finish(page);
  await page.getByRole("button", { name: "Play again" }).click();
  await finish(page);
  await expect(
    page.getByText("Practice complete", { exact: false }),
  ).toBeVisible();
  const s = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("terpguessr:stats:v1")!),
  );
  expect(s.games).toHaveLength(1);
  expect(s.streak).toBe(1);
  // The centralized daily screen shares the normalized three-game progress.
  await page.goto("/#daily");
  await page.evaluate(() => {
    const w = window as unknown as { shared?: ShareData };
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (data: ShareData) => {
        w.shared = data;
      },
    });
  });
  await page.getByRole("button", { name: "Share daily results" }).click();
  const shared = await page.evaluate(
    () => (window as unknown as { shared?: ShareData }).shared?.text || "",
  );
  expect(shared).toContain("Daily Terp Challenge #");
  expect(shared).toMatch(/TerpGuessr: [\d,]+\/1,000/u);
  expect(shared).toContain("Campus Detective: Not played");
});
test("speed run expiry submits zero without a pin, latest placed pin is used", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/#terpguessr");
  await page.getByRole("button", { name: /Speed run BEAT/ }).click();
  await page.getByRole("button", { name: "Play now" }).click();
  await expect(page.locator(".photo-frame img")).toHaveClass("loaded");
  await expect(page.getByTestId("campus-map")).toHaveAttribute(
    "data-map-ready",
    "true",
    { timeout: 20000 },
  );
  await expect(
    page.getByRole("button", { name: "Lock in guess" }),
  ).toBeDisabled();
  await page.clock.fastForward(16000);
  await expect(
    page.getByText("LOCATION REVEALED", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".round-reveal")).toContainText("No guess");
  await page.getByRole("button", { name: "Next round", exact: true }).click();
  await pin(page);
  await page.clock.fastForward(16000);
  await expect(
    page.getByText("LOCATION REVEALED", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".round-reveal")).toContainText("away");
});
test("hard mode and unlimited finish work", async ({ page }) => {
  await page.goto("/#terpguessr");
  await page.getByRole("button", { name: /Hard mode THE ROAD/ }).click();
  await page.getByRole("button", { name: "Play now" }).click();
  await finish(page);
  await page.getByRole("button", { name: "Back to campus" }).click();
  await page.getByRole("button", { name: /Unlimited KEEP/ }).click();
  await page.getByRole("button", { name: "Play now" }).click();
  await pin(page);
  await page.getByRole("button", { name: "Lock in guess" }).click();
  await page.getByRole("button", { name: "Finish & save score" }).click();
  await expect(
    page.getByRole("heading", { name: "Campus, explored." }),
  ).toBeVisible();
  await expect(page.locator(".round-row")).toHaveCount(1);
});
test("location editor upload, pin, preview, edit, enable/disable, export/import and delete", async ({
  page,
}) => {
  await page.goto("/#terpguessr");
  await page.getByRole("button", { name: "Manage campus locations" }).click();
  await expect(page.locator(".location-list article")).toHaveCount(
    STARTER_COUNT,
  );
  await page.getByRole("button", { name: "Add location", exact: true }).click();
  const original = await sharp(readFileSync("public/photos/p01.webp"))
    .resize(2000)
    .jpeg()
    .withMetadata({
      exif: {
        IFD0: {
          Artist: "Private camera metadata",
          ImageDescription: "Location answer in EXIF",
        },
      },
    })
    .toBuffer();
  await page.getByLabel("Upload campus photograph").setInputFiles({
    name: "my-campus.jpg",
    mimeType: "image/jpeg",
    buffer: original,
  });
  await page
    .getByLabel("Location name", { exact: true })
    .fill("My campus corner");
  await page.getByLabel("Short description").fill("A photo from my walk.");
  await page.getByLabel("Photographer credit").fill("Test Photographer");
  await page
    .getByRole("combobox", { name: "Difficulty", exact: true })
    .selectOption("hard");
  await page.getByRole("button", { name: "Pin map center" }).click();
  await expect(
    page.getByRole("button", { name: "Save location" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Save location" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "camera position",
  );
  await page
    .getByLabel(
      "I confirmed the pin marks where the camera was, not the landmark.",
    )
    .check();
  await page.getByRole("button", { name: "Save location" }).click();
  await expect(page.locator(".location-list article")).toHaveCount(
    STARTER_COUNT + 1,
  );
  await page.getByRole("button", { name: "Preview My campus corner" }).click();
  await expect(
    page.getByRole("dialog").getByRole("heading", { name: "My campus corner" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close preview" }).click();
  const uploaded = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("terpguessr:locations:v1")!).find(
        (l: { name: string }) => l.name === "My campus corner",
      ).image,
  );
  const metadata = await sharp(
    Buffer.from(uploaded.split(",")[1], "base64"),
  ).metadata();
  expect(metadata.exif).toBeUndefined();
  expect(Math.max(metadata.width!, metadata.height!)).toBeLessThanOrEqual(1600);
  await page.getByRole("button", { name: "Edit My campus corner" }).click();
  await page.getByLabel("Short description").fill("Edited description.");
  await page.getByRole("button", { name: "Save location" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Disable My campus corner" }).click();
  await expect(
    page.getByRole("button", { name: "Enable My campus corner" }),
  ).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON" }).click();
  const download = await downloadPromise;
  const exportPath = path.join(tmpdir(), "terpguessr-test-export.json");
  await download.saveAs(exportPath);
  await page.getByRole("button", { name: "Delete My campus corner" }).click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.locator(".location-list article")).toHaveCount(
    STARTER_COUNT,
  );
  await page.getByLabel("Import location database").setInputFiles(exportPath);
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.locator(".location-list article")).toHaveCount(
    STARTER_COUNT + 1,
  );
  await page.reload();
  await page.getByRole("button", { name: "Manage campus locations" }).click();
  await expect(page.locator(".location-list article")).toHaveCount(
    STARTER_COUNT + 1,
  );
});
test("mobile home, map drawer, gameplay, help focus and no horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#terpguessr");
  await page.screenshot({
    animations: "disabled",
    path: path.join(tmpdir(), "terpguessr-mobile.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole("button", { name: "01 Look around", exact: false })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Play now" }).click();
  await page.locator(".map-panel-header>button").first().click();
  await expect(page.locator(".guess-panel")).toHaveClass(/collapsed/);
  await page.locator(".map-panel-header>button").first().click();
  await pin(page);
  await page.getByRole("button", { name: "Lock in guess" }).click();
  await expect(
    page.getByRole("button", { name: "Next round", exact: true }),
  ).toBeInViewport();
  await expect(page.getByTestId("campus-map")).toHaveAttribute(
    "data-map-ready",
    "true",
    { timeout: 20000 },
  );
  await expect(page.locator(".leaflet-pan-anim")).toHaveCount(0);
  await expect(page.locator(".pin-correct")).toBeInViewport();
  await expect(page.locator(".pin:not(.pin-correct)")).toBeInViewport();
  await page.screenshot({
    animations: "disabled",
    path: path.join(tmpdir(), "terpguessr-mobile-game.png"),
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Next round", exact: true }).click();
  await expect(page.locator(".round-count")).toContainText("02");
});
