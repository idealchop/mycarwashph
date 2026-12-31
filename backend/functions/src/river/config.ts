import type { EnvName } from "../config/environments.js";
import type { ApiScope } from "../models/types.js";
import type { ActiveSecret, AuthAudit, NonceStore, OidcVerifier } from "./bridge-kit/index.js";

/**
 * River Bridge two-factor auth for the /v1 partner API (dev and prod).
 *
 * Secret values come from Secret Manager (index.ts binds each environment's
 * secrets to that environment's functions only). Everything else is non-secret
 * config read from env vars, with per-environment defaults. Names use the
 * environment prefix RIVER_DEV_ / RIVER_PROD_:
 *
 *   RIVER_<ENV>_BRIDGE_EMAILS        Bridge service account email(s), comma-separated. Unset = every call is 401.
 *   RIVER_<ENV>_AUDIENCE             OIDC audience (default: that environment's App Hosting origin).
 *   RIVER_<ENV>_REQUEST_KEY_ID_V1/2  Key ids for the two active request secrets.
 *   RIVER_<ENV>_SCOPES               Scopes granted to the Bridge (default: the four below).
 *   RIVER_<ENV>_CLIENT_ID            Owner id stored on bookings the Bridge creates (default river-mobile).
 *   RIVER_<ENV>_BRIDGE_BASE_URL      Bridge base URL; webhooks POST to {base}/hooks/carwash. Unset = not sent.
 *   RIVER_<ENV>_WEBHOOK_KEY_ID_V1/2  Key ids for the two webhook secrets.
 *   RIVER_<ENV>_WEBHOOK_ACTIVE       Which webhook secret signs: v1 (default) or v2.
 */
export const DEV_AUDIENCE = "https://mycarwash-dev--mycarwashph.asia-southeast1.hosted.app";
export const PROD_AUDIENCE = "https://mycarwash-prod--mycarwashph.asia-southeast1.hosted.app";
export const DEFAULT_SCOPES: ApiScope[] = ["shops:read", "orders:read", "orders:write", "checkin:write"];

/** Secret Manager secret names (values never live in git or env files). */
export const RIVER_SECRET_NAMES = {
  requestV1: "RIVER_BRIDGE_REQUEST_HMAC_DEV_V1",
  requestV2: "RIVER_BRIDGE_REQUEST_HMAC_DEV_V2",
  webhookV1: "RIVER_BRIDGE_WEBHOOK_HMAC_DEV_V1",
  webhookV2: "RIVER_BRIDGE_WEBHOOK_HMAC_DEV_V2",
} as const;

export const RIVER_PROD_SECRET_NAMES = {
  requestV1: "RIVER_BRIDGE_REQUEST_HMAC_PROD_V1",
  requestV2: "RIVER_BRIDGE_REQUEST_HMAC_PROD_V2",
  webhookV1: "RIVER_BRIDGE_WEBHOOK_HMAC_PROD_V1",
  webhookV2: "RIVER_BRIDGE_WEBHOOK_HMAC_PROD_V2",
} as const;

export interface RiverAuthConfig {
  audience: string;
  allowedEmails: string[];
  secrets: ActiveSecret[];
  scopes: ApiScope[];
  clientId: string;
  requireHttps: boolean;
  oidc: OidcVerifier;
  nonces: NonceStore;
  onAudit: (entry: AuthAudit) => void;
}

export interface RiverWebhookConfig {
  /** Full URL `{bridge}/hooks/carwash`; null when the Bridge base URL is not configured. */
  url: string | null;
  keyId: string;
  secret: string;
}

const list = (v: string | undefined) => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);

/** Reads one environment's River config. Dev and prod never share a variable, key id or default. */
export function riverEnvFor(name: EnvName, env: NodeJS.ProcessEnv = process.env) {
  const p = name === "prod" ? "RIVER_PROD" : "RIVER_DEV";
  const get = (suffix: string) => env[`${p}_${suffix}`]?.trim();
  const scopes = list(get("SCOPES"));
  const base = get("BRIDGE_BASE_URL")?.replace(/\/+$/, "") || null;
  return {
    audience: get("AUDIENCE") || (name === "prod" ? PROD_AUDIENCE : DEV_AUDIENCE),
    allowedEmails: list(get("BRIDGE_EMAILS")),
    requestKeyIds: [get("REQUEST_KEY_ID_V1") || `bridge-to-carwash-${name}-v1`, get("REQUEST_KEY_ID_V2") || `bridge-to-carwash-${name}-v2`] as const,
    scopes: (scopes.length ? scopes : DEFAULT_SCOPES).filter((s): s is ApiScope => (DEFAULT_SCOPES as string[]).includes(s)),
    clientId: get("CLIENT_ID") || "river-mobile",
    webhookUrl: base && base.startsWith("https://") ? `${base}/hooks/carwash` : null,
    webhookKeyIds: [get("WEBHOOK_KEY_ID_V1") || `carwash-to-bridge-${name}-v1`, get("WEBHOOK_KEY_ID_V2") || `carwash-to-bridge-${name}-v2`] as const,
    webhookActive: (get("WEBHOOK_ACTIVE") === "v2" ? 1 : 0) as 0 | 1,
  };
}

/** Dev config (kept for existing callers). */
export function riverEnv(env: NodeJS.ProcessEnv = process.env) {
  return riverEnvFor("dev", env);
}

/** One structured log line per auth attempt (allow or deny). No secrets, tokens or signatures. */
export function logAudit(entry: AuthAudit) {
  const line = { severity: entry.result === "allow" ? "INFO" : "WARNING", message: "river_auth", ...entry };
  console.log(JSON.stringify(line));
}
