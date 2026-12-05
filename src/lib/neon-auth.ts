import { createRemoteJWKSet, jwtVerify } from "jose";
import { getNeonAuthEnv } from "./neon-env";

let cachedJwksUrl: string | null = null;
let cachedJwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function getJwks() {
  const authEnv = getNeonAuthEnv();
  if (!authEnv) return null;
  if (cachedJwks && cachedJwksUrl === authEnv.jwksUrl) {
    return { jwks: cachedJwks, baseUrl: authEnv.baseUrl, jwksUrl: authEnv.jwksUrl };
  }
  cachedJwksUrl = authEnv.jwksUrl;
  cachedJwks = createRemoteJWKSet(new URL(authEnv.jwksUrl));
  return { jwks: cachedJwks, baseUrl: authEnv.baseUrl, jwksUrl: authEnv.jwksUrl };
}

/**
 * Verify a JWT issued by Neon Auth against NEON_AUTH_JWKS_URL.
 */
export async function verifyNeonAuthToken(
  token: string
): Promise<{ sub: string; email?: string } | null> {
  const ctx = getJwks();
  if (!ctx) return null;

  try {
    const origin = new URL(ctx.baseUrl).origin;
    const { payload } = await jwtVerify(token, ctx.jwks, {
      issuer: origin,
      audience: origin,
    });
    if (!payload.sub) return null;
    return {
      sub: payload.sub,
      email: typeof payload.email === "string" ? payload.email : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Probe the Neon Auth JWKS and get-session endpoints for connectivity checks.
 */
export async function checkNeonAuthStatus() {
  const authEnv = getNeonAuthEnv();
  if (!authEnv) {
    return { configured: false as const };
  }

  const [jwksRes, sessionRes] = await Promise.all([
    fetch(authEnv.jwksUrl, { cache: "no-store" })
      .then(async (r) => ({
        ok: r.ok,
        status: r.status,
        keys: r.ok ? ((await r.json().catch(() => ({}))).keys?.length ?? 0) : 0,
      }))
      .catch(() => ({ ok: false, status: 0, keys: 0 })),
    fetch(`${authEnv.baseUrl.replace(/\/$/, "")}/get-session`, {
      cache: "no-store",
    })
      .then((r) => ({ ok: r.ok, status: r.status }))
      .catch(() => ({ ok: false, status: 0 })),
  ]);

  return {
    configured: true as const,
    baseUrl: authEnv.baseUrl,
    jwksUrl: authEnv.jwksUrl,
    jwksOk: jwksRes.ok,
    jwksKeyCount: jwksRes.keys,
    sessionEndpointStatus: sessionRes.status,
  };
}

