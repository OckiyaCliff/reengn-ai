import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { z } from "zod";

const bodySchema = z.object({
  sessionId: z.string().cuid(),
});

/**
 * Called by the browser when conn_init_ack.success === true.
 * This is the billing clock start.
 */
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const live = await prisma.liveSession.findFirst({
    where: { id: parsed.data.sessionId, userId: session.user.id },
  });
  if (!live) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (live.state === "ENDED" || live.state === "FAILED") {
    return NextResponse.json({ error: "Session already ended" }, { status: 409 });
  }

  if (live.ackAt) {
    return NextResponse.json({ ok: true, ackAt: live.ackAt, already: true });
  }

  const now = new Date();
  const updated = await prisma.liveSession.updateMany({
    where: {
      id: live.id,
      ackAt: null,
      state: { in: ["CREATED", "WS_OPEN", "READY"] },
    },
    data: {
      ackAt: now,
      state: "LIVE",
      lastHeartbeat: now,
    },
  });

  if (updated.count === 0) {
    return NextResponse.json({ ok: true, already: true });
  }

  return NextResponse.json({ ok: true, ackAt: now.toISOString() });
}
