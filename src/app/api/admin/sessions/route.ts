import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { sellCentsPerMin } from "@/lib/pricing";

export async function GET() {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const sessions = await prisma.liveSession.findMany({
    where: { state: { in: ["CREATED", "WS_OPEN", "READY", "LIVE"] } },
    orderBy: { startedAt: "desc" },
    take: 100,
    include: {
      user: { select: { id: true, email: true } },
      identity: { select: { name: true } },
    },
  });

  const rate = sellCentsPerMin();
  const now = Date.now();

  return NextResponse.json({
    rateCentsPerMin: rate,
    sessions: sessions.map((s) => {
      const start = s.ackAt?.getTime() ?? s.startedAt?.getTime() ?? now;
      const elapsed = Math.max(0, Math.floor((now - start) / 1000));
      return {
        id: s.id,
        state: s.state,
        email: s.user.email,
        identity: s.identity.name,
        elapsed,
        burnCentsPerMin: s.ackAt ? rate : 0,
        capSeconds: s.capSeconds,
        liveId: s.liveId,
      };
    }),
  });
}
