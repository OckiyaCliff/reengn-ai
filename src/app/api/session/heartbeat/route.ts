import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { endSessionInternal } from "@/lib/session/end-internal";
import { z } from "zod";

const bodySchema = z.object({
  sessionId: z.string().cuid(),
});

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const live = await prisma.liveSession.findFirst({
    where: {
      id: parsed.data.sessionId,
      userId: session.user.id,
      state: { in: ["CREATED", "WS_OPEN", "READY", "LIVE"] },
    },
    select: { id: true, ackAt: true, capSeconds: true },
  });

  if (!live) {
    return NextResponse.json({ error: "Session not active" }, { status: 409 });
  }

  const now = new Date();
  const elapsed = live.ackAt
    ? Math.max(0, Math.floor((now.getTime() - live.ackAt.getTime()) / 1000))
    : 0;

  if (live.ackAt && elapsed >= live.capSeconds) {
    await endSessionInternal({
      sessionId: live.id,
      reason: "cap_reached",
    });
    return NextResponse.json(
      { error: "Credit or session cap reached", ended: true, elapsed },
      { status: 409 }
    );
  }

  await prisma.liveSession.update({
    where: { id: live.id },
    data: { lastHeartbeat: now },
  });

  return NextResponse.json({
    ok: true,
    elapsed,
    capSeconds: live.capSeconds,
    remainingSeconds: Math.max(0, live.capSeconds - elapsed),
  });
}
