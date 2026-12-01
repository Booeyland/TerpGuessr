import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
const sdk = vi.hoisted(() => ({
  init: vi.fn(),
  capture: vi.fn(),
  identify: vi.fn(),
  opt_in_capturing: vi.fn(),
  opt_out_capturing: vi.fn(),
}));
vi.mock("posthog-js", () => ({ default: sdk }));
const memory = new Map<string, string>();
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  memory.clear();
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("navigator", { webdriver: false });
  vi.stubGlobal("location", {
    hostname: "arcade.example.com",
    pathname: "/",
    hash: "#home",
  });
  vi.stubGlobal("innerWidth", 1440);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => memory.set(k, v),
    removeItem: (k: string) => memory.delete(k),
  });
  vi.stubEnv("PROD", true);
  vi.stubEnv("VITE_ENABLE_ANALYTICS", "true");
  vi.stubEnv("VITE_POSTHOG_KEY", "public-project-token");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  sdk.init.mockReset();
});
describe("optional analytics", () => {
  it("sends nothing and does not initialize a provider before consent", async () => {
    const a = await import("../src/platform/analytics");
    a.track("game_started", { game: "clicker" });
    await Promise.resolve();
    expect(sdk.init).not.toHaveBeenCalled();
    expect(sdk.capture).not.toHaveBeenCalled();
    a.setAnalyticsConsent("declined");
    a.track("game_completed");
    expect(sdk.capture).not.toHaveBeenCalled();
  });
  it("captures curated safe properties, uses anonymous identity, and deduplicates completions", async () => {
    const a = await import("../src/platform/analytics");
    a.setAnalyticsConsent("accepted");
    a.track(
      "game_completed",
      {
        game: "clicker",
        score: 500,
        email: "secret@example.com",
        token: "private",
        name: "Player name",
      },
      "one-game",
    );
    a.track("game_completed", { game: "clicker" }, "one-game");
    await vi.waitFor(() => expect(sdk.capture).toHaveBeenCalledTimes(1));
    expect(sdk.capture.mock.calls[0][1]).toEqual({
      game: "clicker",
      score: 500,
      device: "desktop",
    });
    expect(sdk.identify).toHaveBeenCalledWith(
      expect.stringMatching(/^[a-f0-9-]{36}$/),
    );
    expect(sdk.init.mock.calls[0][1]).toMatchObject({
      autocapture: false,
      disable_session_recording: true,
      advanced_disable_flags: true,
      person_profiles: "never",
      ip: false,
    });
  });
  it("stops new events after withdrawal and filters queued provider events using live consent", async () => {
    const a = await import("../src/platform/analytics");
    a.setAnalyticsConsent("accepted");
    a.track("game_started");
    await vi.waitFor(() => expect(sdk.init).toHaveBeenCalled());
    const config = sdk.init.mock.calls[0][1];
    const event = {
      properties: {
        $current_url: "https://example.com/?private=secret",
        game: "clicker",
      },
    };
    expect(config.before_send(event).properties).not.toHaveProperty(
      "$current_url",
    );
    a.setAnalyticsConsent("declined");
    expect(config.before_send({ properties: { game: "clicker" } })).toBeNull();
    const before = sdk.capture.mock.calls.length;
    a.track("game_completed");
    await Promise.resolve();
    expect(sdk.capture).toHaveBeenCalledTimes(before);
    expect(memory.has("terp-arcade:analytics-id:v1")).toBe(false);
  });
  it("keeps gameplay safe when credentials are absent or a provider fails", async () => {
    vi.stubEnv("VITE_POSTHOG_KEY", "");
    const a = await import("../src/platform/analytics");
    a.setAnalyticsConsent("accepted");
    expect(() => a.track("game_started")).not.toThrow();
    await Promise.resolve();
    expect(sdk.init).not.toHaveBeenCalled();
    vi.stubEnv("VITE_POSTHOG_KEY", "public-token");
    sdk.init.mockImplementationOnce(() => {
      throw Error("Provider unavailable");
    });
    expect(() => a.track("game_completed")).not.toThrow();
    await vi.waitFor(() => expect(sdk.init).toHaveBeenCalled());
    expect(sdk.capture).not.toHaveBeenCalled();
  });
  it("excludes automated and local development traffic", async () => {
    vi.stubGlobal("navigator", { webdriver: true });
    const a = await import("../src/platform/analytics");
    a.setAnalyticsConsent("accepted");
    a.track("game_started");
    await Promise.resolve();
    expect(sdk.init).not.toHaveBeenCalled();
    vi.stubGlobal("navigator", { webdriver: false });
    vi.stubGlobal("location", { hostname: "127.0.0.1" });
    a.track("game_started");
    expect(sdk.init).not.toHaveBeenCalled();
  });
});
