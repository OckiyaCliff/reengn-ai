import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { prisma } from "./db";

const SECRET = () => process.env.GUEST_TOKEN_SECRET ?? "dev-guest-secret-change-me";

/**
 * Create a signed guest room token for a live session.
 * Token format: base64url(payload).base64url(sig)
 * payload = sessionId:expiresAtUnix
 */
export function signGuestToken(sessionId: string, expiresAt: Date): string {
  const payload = `${sessionId}:${Math.floor(expiresAt.getTime() / 1000)}`;
  const sig = createHmac("sha256", SECRET())
    .update(payload)
    .digest("base64url");
  return `${Buffer.from(payload).toString("base64url")}.${sig}`;
}

export function verifyGuestToken(
  token: string
): { sessionId: string; expiresAt: Date } | null {
  const [payloadB64, sig] = token.split(".");
  if (!payloadB64 || !sig) return null;

  const payload = Buffer.from(payloadB64, "base64url").toString("utf8");
  const expected = createHmac("sha256", SECRET())
    .update(payload)
    .digest("base64url");

  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }

  const [sessionId, expStr] = payload.split(":");
  const expiresAt = new Date(Number(expStr) * 1000);
  if (!sessionId || Number.isNaN(expiresAt.getTime())) return null;
  if (expiresAt.getTime() < Date.now()) return null;

  return { sessionId, expiresAt };
}

export async function createRoomForSession(params: {
  sessionId: string;
  capSeconds: number;
  maxGuests?: number;
}) {
  const expiresAt = new Date(
    Date.now() + (params.capSeconds + 600) * 1000 // +10 min grace
  );
  const token = signGuestToken(params.sessionId, expiresAt);
  const tokenHash = createHmac("sha256", SECRET()).update(token).digest("hex");

  const room = await prisma.room.create({
    data: {
      sessionId: params.sessionId,
      tokenHash,
      expiresAt,
      maxGuests: params.maxGuests ?? 3,
    },
  });

  return { room, token };
}

export function generateGuestUserId(): string {
  return `guest_${randomBytes(8).toString("hex")}`;
}
