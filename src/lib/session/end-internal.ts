import { prisma } from "@/lib/db";
import { consumeSessionCredits, appendLedgerEntry } from "@/lib/ledger";
import { endRealtimeSession, getRealtimeSessionStatus } from "@/lib/vidu";
import { chargeCentsForSeconds } from "@/lib/pricing";

/**
 * Server-side session end (user hangup, watchdog, admin kill).
 * Atomic state transition prevents double-billing on concurrent end + watchdog calls.
 */
export async function endSessionInternal(params: {
  sessionId: string;
  reason: string;
  actorId?: string;
}) {
  const live = await prisma.liveSession.findUnique({
    where: { id: params.sessionId },
  });
  if (!live) return { ok: false as const, error: "not_found" };
  if (live.state === "ENDED" || live.state === "FAILED") {
    return { ok: true as const, alreadyEnded: true };
  }

  const now = new Date();
  const ackAt = live.ackAt ?? live.startedAt ?? now;
  const rawElapsed = live.ackAt
    ? Math.max(0, Math.floor((now.getTime() - ackAt.getTime()) / 1000))
    : 0;
  // Cap billed seconds to session capSeconds if watchdog ran slightly late
  const billedSeconds = Math.min(rawElapsed, live.capSeconds);
  const costCents = chargeCentsForSeconds(billedSeconds);
  const targetState = params.reason === "admin_kill" ? "FAILED" : "ENDED";

  // Atomically claim the transition from an active state
  const claimed = await prisma.liveSession.updateMany({
    where: {
      id: live.id,
      state: { in: ["CREATED", "WS_OPEN", "READY", "LIVE", "ENDING"] },
    },
    data: {
      state: targetState,
      endedAt: now,
      billedSeconds,
      costCents,
      errorCode: params.reason,
    },
  });

  if (claimed.count === 0) {
    return { ok: true as const, alreadyEnded: true };
  }

  let viduCloseReason: string | null = null;
  if (live.liveId) {
    if (params.reason === "ws_error" || params.reason === "remote") {
      const st = await getRealtimeSessionStatus(live.liveId);
      viduCloseReason = st?.close_reason ?? null;
    }
    await endRealtimeSession(live.liveId).catch(console.error);
  }

  await prisma.room.updateMany({
    where: { sessionId: live.id, revokedAt: null },
    data: { revokedAt: now },
  });

  if (billedSeconds > 0 && live.ackAt) {
    await consumeSessionCredits({
      userId: live.userId,
      sessionId: live.id,
      billedSeconds,
      costCents,
    });
  }

  if (params.reason === "admin_kill" && params.actorId) {
    await appendLedgerEntry({
      userId: live.userId,
      kind: "ADMIN_KILL",
      credits: 0,
      sessionId: live.id,
      meta: { actorId: params.actorId },
    }).catch(() => {});

    await prisma.adminAction.create({
      data: {
        actorId: params.actorId,
        targetType: "LiveSession",
        targetId: live.id,
        action: "kill",
        diff: { reason: params.reason, billedSeconds, costCents },
      },
    }).catch(() => {});
  }

  return {
    ok: true as const,
    billedSeconds,
    costCents,
    userId: live.userId,
    viduCloseReason,
  };
}
