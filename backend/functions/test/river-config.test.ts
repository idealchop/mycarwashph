import { describe, expect, it } from "vitest";
import { DEFAULT_SCOPES, DEV_AUDIENCE, PROD_AUDIENCE, RIVER_PROD_SECRET_NAMES, RIVER_SECRET_NAMES, riverEnv, riverEnvFor } from "../src/river/config.js";
import { FirestoreNonceStore } from "../src/river/nonce-store.js";
import { MemoryStore } from "../src/store/memory-store.js";

describe("River config", () => {
  it("defaults to the dev origin, no allowlisted callers and no webhook URL", () => {
    const c = riverEnv({});
    expect(c.audience).toBe(DEV_AUDIENCE);
    expect(c.allowedEmails).toEqual([]);
    expect(c.scopes).toEqual(DEFAULT_SCOPES);
    expect(c.requestKeyIds).toEqual(["bridge-to-carwash-dev-v1", "bridge-to-carwash-dev-v2"]);
    expect(c.webhookUrl).toBeNull();
  });

  it("reads emails, scopes and the HTTPS Bridge base", () => {
    const c = riverEnv({ RIVER_DEV_BRIDGE_EMAILS: "a@x.iam.gserviceaccount.com, b@y.iam.gserviceaccount.com", RIVER_DEV_SCOPES: "shops:read,bogus", RIVER_DEV_BRIDGE_BASE_URL: "https://bridge.example/bridge/", RIVER_DEV_WEBHOOK_ACTIVE: "v2" });
    expect(c.allowedEmails).toHaveLength(2);
    expect(c.scopes).toEqual(["shops:read"]);
    expect(c.webhookUrl).toBe("https://bridge.example/bridge/hooks/carwash");
    expect(c.webhookKeyIds[c.webhookActive]).toBe("carwash-to-bridge-dev-v2");
    expect(riverEnv({ RIVER_DEV_BRIDGE_BASE_URL: "http://insecure.example" }).webhookUrl).toBeNull();
  });

  it("shares nonces through the store: second claim is a replay", async () => {
    const store = new MemoryStore();
    const a = new FirestoreNonceStore(store);
    const b = new FirestoreNonceStore(store);
    const now = new Date();
    expect(await a.claim("k1", "n1", now)).toBe("ok");
    expect(await b.claim("k1", "n1", now)).toBe("replay");
    expect(await b.claim("k2", "n1", now)).toBe("ok");
    const [row] = await store.list<{ expireAt: Date }>("river_nonces");
    expect(row!.expireAt.getTime() - now.getTime()).toBe(10 * 60_000);
  });
});

describe("River config: prod", () => {
  it("defaults to the prod origin and prod key ids, with no callers and no webhook URL", () => {
    const c = riverEnvFor("prod", {});
    expect(c.audience).toBe(PROD_AUDIENCE);
    expect(c.audience).toBe("https://mycarwash-prod--mycarwashph.asia-southeast1.hosted.app");
    expect(c.allowedEmails).toEqual([]);
    expect(c.scopes).toEqual(DEFAULT_SCOPES);
    expect(c.requestKeyIds).toEqual(["bridge-to-carwash-prod-v1", "bridge-to-carwash-prod-v2"]);
    expect(c.webhookKeyIds).toEqual(["carwash-to-bridge-prod-v1", "carwash-to-bridge-prod-v2"]);
    expect(c.webhookUrl).toBeNull();
  });

  it("reads only RIVER_PROD_* variables and builds the bridgeProd webhook URL", () => {
    const env = {
      RIVER_DEV_BRIDGE_EMAILS: "dev@x.iam.gserviceaccount.com",
      RIVER_DEV_BRIDGE_BASE_URL: "https://asia-southeast1-rivermobile-ph.cloudfunctions.net/bridge",
      RIVER_PROD_BRIDGE_EMAILS: "248617671827-compute@developer.gserviceaccount.com",
      RIVER_PROD_BRIDGE_BASE_URL: "https://asia-southeast1-rivermobile-ph.cloudfunctions.net/bridgeProd/",
      RIVER_PROD_WEBHOOK_ACTIVE: "v2",
    };
    const c = riverEnvFor("prod", env);
    expect(c.allowedEmails).toEqual(["248617671827-compute@developer.gserviceaccount.com"]);
    expect(c.webhookUrl).toBe("https://asia-southeast1-rivermobile-ph.cloudfunctions.net/bridgeProd/hooks/carwash");
    expect(c.webhookKeyIds[c.webhookActive]).toBe("carwash-to-bridge-prod-v2");
    expect(riverEnvFor("prod", { RIVER_PROD_BRIDGE_BASE_URL: "http://insecure.example" }).webhookUrl).toBeNull();
    // Dev ignores prod variables and keeps its own defaults.
    const d = riverEnvFor("dev", { RIVER_PROD_BRIDGE_EMAILS: "p@x", RIVER_PROD_AUDIENCE: "https://other.example" });
    expect(d.allowedEmails).toEqual([]);
    expect(d.audience).toBe(DEV_AUDIENCE);
    expect(riverEnv(env).webhookUrl).toBe("https://asia-southeast1-rivermobile-ph.cloudfunctions.net/bridge/hooks/carwash");
  });

  it("names prod secrets separately from dev secrets", () => {
    const dev = Object.values(RIVER_SECRET_NAMES);
    const prod = Object.values(RIVER_PROD_SECRET_NAMES);
    expect(prod).toEqual([
      "RIVER_BRIDGE_REQUEST_HMAC_PROD_V1",
      "RIVER_BRIDGE_REQUEST_HMAC_PROD_V2",
      "RIVER_BRIDGE_WEBHOOK_HMAC_PROD_V1",
      "RIVER_BRIDGE_WEBHOOK_HMAC_PROD_V2",
    ]);
    expect(new Set([...dev, ...prod]).size).toBe(8);
  });
});
