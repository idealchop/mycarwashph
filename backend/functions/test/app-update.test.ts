import { describe, expect, it, vi } from "vitest";
import { CHECK_INTERVAL_MS, createUpdateChecker, DISMISS_KEY, shouldPromptUpdate } from "../../../frontend/lib/app-update.js";

function setup() {
  let time = 1000;
  let data: unknown = { build: "build-a", version: "0.10.0" };
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
  const fetch = vi.fn(async (_url: string, _init: unknown) => ({ ok: true, json: async () => data }));
  const onChange = vi.fn();
  const make = () => createUpdateChecker({ running: "build-a", fetch, storage: () => storage, onChange, now: () => time });
  return {
    checker: make(), make, fetch, onChange, values,
    deploy: (next: unknown) => { data = next; },
    advance: (ms: number) => { time += ms; },
  };
}

describe("app update detection", () => {
  it("prompts only for a known, different build that was not skipped", () => {
    expect(shouldPromptUpdate("a", "a", null)).toBe(false);
    expect(shouldPromptUpdate("a", "b", null)).toBe(true);
    expect(shouldPromptUpdate("a", "b", "b")).toBe(false);
    expect(shouldPromptUpdate("a", "c", "b")).toBe(true);
    expect(shouldPromptUpdate(null, "b", null)).toBe(false);
    expect(shouldPromptUpdate("a", null, null)).toBe(false);
    expect(shouldPromptUpdate("a", "", null)).toBe(false);
    expect(CHECK_INTERVAL_MS).toBe(180_000);
  });

  it("makes one cache-busted, no-store request and stays hidden on the current build", async () => {
    const t = setup();
    await t.checker.check(true);
    expect(t.fetch).toHaveBeenCalledTimes(1);
    expect(t.fetch).toHaveBeenCalledWith("/api/version?_v=1000", expect.objectContaining({ cache: "no-store", credentials: "same-origin" }));
    expect(t.onChange).not.toHaveBeenCalled();
  });

  it("shows another deployment even when the release version is unchanged", async () => {
    const t = setup();
    t.deploy({ build: "build-b", version: "0.10.0" });
    await t.checker.check(true);
    expect(t.onChange).toHaveBeenLastCalledWith("build-b");
    t.deploy({ build: "build-a", version: "0.10.0" });
    await t.checker.check(true);
    expect(t.onChange).toHaveBeenLastCalledWith(null);
  });

  it("remembers Skip for that build across the session and prompts for a later build", async () => {
    const t = setup();
    t.deploy({ build: "build-b" });
    await t.checker.check(true);
    t.checker.skip();
    expect(t.values.get(DISMISS_KEY)).toBe("build-b");
    expect(t.onChange).toHaveBeenLastCalledWith(null);
    t.onChange.mockClear();
    await t.checker.check(true);
    await t.make().check(true);
    expect(t.onChange).not.toHaveBeenCalled();
    t.deploy({ build: "build-c" });
    await t.checker.check(true);
    expect(t.onChange).toHaveBeenLastCalledWith("build-c");
  });

  it("deduplicates simultaneous and closely spaced focus checks", async () => {
    const t = setup();
    await Promise.all([t.checker.check(true), t.checker.check(true)]);
    await t.checker.check();
    expect(t.fetch).toHaveBeenCalledTimes(1);
    t.advance(10_000);
    await t.checker.check();
    expect(t.fetch).toHaveBeenCalledTimes(2);
  });

  it("ignores failed or malformed responses and retries later", async () => {
    const t = setup();
    t.fetch.mockRejectedValueOnce(new Error("offline"));
    await t.checker.check(true);
    t.fetch.mockResolvedValueOnce({ ok: false, json: async () => ({ build: "build-b" }) });
    await t.checker.check(true);
    for (const bad of [null, "html", {}, { build: 42 }, { build: "" }]) {
      t.deploy(bad);
      await t.checker.check(true);
    }
    expect(t.onChange).not.toHaveBeenCalled();
    t.deploy({ build: "build-b" });
    await t.checker.check(true);
    expect(t.onChange).toHaveBeenLastCalledWith("build-b");
  });

  it("still allows Skip when session storage is blocked", async () => {
    const onChange = vi.fn();
    const checker = createUpdateChecker({
      running: "a",
      fetch: async () => ({ ok: true, json: async () => ({ build: "b" }) }),
      storage: () => { throw new Error("blocked"); },
      onChange,
    });
    await checker.check(true);
    checker.skip();
    await checker.check(true);
    expect(onChange.mock.calls).toEqual([["b"], [null]]);
  });

  it("ignores a response after unmounting", async () => {
    const t = setup();
    t.deploy({ build: "build-b" });
    const pending = t.checker.check(true);
    t.checker.stop();
    await pending;
    expect(t.onChange).not.toHaveBeenCalled();
  });
});
