import { functionBaseUrl, parseEnv } from "@neon/env";
import config from "../../neon";

/**
 * Typed Neon environment accessors backed by @neon/env and neon.ts.
 * Reads process.env without throwing during static Next.js build phases.
 */
export function getNeonPostgresEnv() {
  return parseEnv(config, ["DATABASE_URL", "DATABASE_URL_UNPOOLED"]).postgres;
}

export function getNeonAuthEnv() {
  if (!process.env.NEON_AUTH_BASE_URL || !process.env.NEON_AUTH_JWKS_URL) {
    return null;
  }
  return parseEnv(config, ["NEON_AUTH_BASE_URL", "NEON_AUTH_JWKS_URL"]).auth;
}

export function getNeonStorageEnv() {
  if (
    !process.env.AWS_ACCESS_KEY_ID ||
    !process.env.AWS_SECRET_ACCESS_KEY ||
    !process.env.AWS_ENDPOINT_URL_S3 ||
    !process.env.AWS_REGION
  ) {
    return null;
  }
  return parseEnv(config, [
    "AWS_ACCESS_KEY_ID",
    "AWS_SECRET_ACCESS_KEY",
    "AWS_ENDPOINT_URL_S3",
    "AWS_REGION",
  ]).storage;
}

export function getNeonRealtimeEnv() {
  if (!process.env.NEON_REALTIME_URL || !process.env.NEON_REALTIME_SECRET) {
    return null;
  }
  return parseEnv(config, ["NEON_REALTIME_URL", "NEON_REALTIME_SECRET"])
    .realtime;
}

export function getNeonHelloFunctionUrl(): string | null {
  try {
    return functionBaseUrl("hello");
  } catch {
    return null;
  }
}

export function getDbNameFromUrl(urlStr = process.env.DATABASE_URL): string {
  if (!urlStr) return "neondb";
  try {
    const u = new URL(urlStr);
    return u.pathname.replace(/^\//, "") || "neondb";
  } catch {
    return "neondb";
  }
}

