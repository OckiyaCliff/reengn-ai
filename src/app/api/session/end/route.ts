import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { endSessionInternal } from "@/lib/session/end-internal";
import { z } from "zod";

const bodySchema = z.object({
  sessionId: z.string().cuid(),
  reason: z.string().max(40).optional(),
});

const ALLOWED_USER_REASONS = new Set([
  "user",
  "remote",
  "unload",
  "cap_reached",
  "rtc_error",
  "ws_error",
]);

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let json: unknown;
  try {
    const text = await req.text();
    json = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const { sessionId, reason } = parsed.data;
  const safeReason =
    reason && ALLOWED_USER_REASONS.has(reason) ? reason : "user";

  const live = await prisma.liveSession.findFirst({
    where: { id: sessionId, userId: session.user.id },
    select: { id: true },
  });

  if (!live) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  const result = await endSessionInternal({
    sessionId,
    reason: safeReason,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 404 });
  }

  return NextResponse.json(result);
}
