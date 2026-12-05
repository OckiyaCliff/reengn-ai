import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { endSessionInternal } from "@/lib/session/end-internal";

/**
 * Vercel Cron / external cron: every 60s.
 * Ends sessions that missed heartbeat (>45s) or exceeded hard cap.
 * Auth: Authorization: Bearer CRON_SECRET
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = Date.now();
  const heartbeatCutoff = new Date(now - 45_000);

  const stale = await prisma.liveSession.findMany({
    where: {
      state: { in: ["CREATED", "WS_OPEN", "READY", "LIVE"] },
      OR: [
        { lastHeartbeat: { lt: heartbeatCutoff } },
        {
          AND: [
            { ackAt: { not: null } },
            // cap exceeded: handled in JS below (ackAt + capSeconds)
          ],
        },
      ],
    },
    take: 50,
  });

  const results: { id: string; reason: string }[] = [];

  for (const s of stale) {
    let reason: string | null = null;
    if (!s.lastHeartbeat || s.lastHeartbeat < heartbeatCutoff) {
      reason = "watchdog_heartbeat";
    }
    if (s.ackAt) {
      const elapsed = (now - s.ackAt.getTime()) / 1000;
      if (elapsed > s.capSeconds) reason = "watchdog_cap";
    }
    // CREATED stuck > 3 min without ack
    if (
      !s.ackAt &&
      s.startedAt &&
      now - s.startedAt.getTime() > 180_000
    ) {
      reason = "watchdog_stuck_created";
    }
    if (!reason) continue;

    await endSessionInternal({ sessionId: s.id, reason });
    results.push({ id: s.id, reason });
  }

  return NextResponse.json({
    ok: true,
    checked: stale.length,
    ended: results,
  });
}
