import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyGuestToken, generateGuestUserId } from "@/lib/rooms";
import { z } from "zod";

const bodySchema = z.object({
  token: z.string().min(10),
  name: z.string().max(64).optional(),
});

/**
 * Guest join — returns distinct userId + parent session RTC material.
 * Whether AliRTC accepts a second participant is Spike 01.
 */
export async function POST(req: NextRequest) {
  const json = await req.json();
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const verified = verifyGuestToken(parsed.data.token);
  if (!verified) {
    return NextResponse.json(
      { error: "Invalid or expired guest link" },
      { status: 403 }
    );
  }

  const live = await prisma.liveSession.findUnique({
    where: { id: verified.sessionId },
    include: { room: true },
  });

  if (!live || !live.room) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  if (live.room.revokedAt) {
    return NextResponse.json({ error: "Link revoked" }, { status: 403 });
  }

  if (live.state === "ENDED" || live.state === "FAILED") {
    return NextResponse.json({ error: "Call has ended" }, { status: 410 });
  }

  const activeGuests = await prisma.guest.count({
    where: { roomId: live.room.id, leftAt: null },
  });
  if (activeGuests >= live.room.maxGuests) {
    return NextResponse.json({ error: "Room is full" }, { status: 429 });
  }

  const guestUserId = generateGuestUserId();
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    undefined;

  const guest = await prisma.guest.create({
    data: {
      roomId: live.room.id,
      name: parsed.data.name ?? null,
      ip,
    },
  });

  return NextResponse.json({
    guestId: guest.id,
    sessionId: live.id,
    renderUid: live.renderUid,
    rtc: {
      // Spike 01: try operator token + distinct userId; may fail if single-user
      token: live.rtcToken,
      channelId: live.liveId,
      userId: guestUserId,
      operatorUserId: live.rtcUserId,
    },
    operatorDisplayName: "Host",
    spike: {
      message:
        "Attempt AliRTC join with rtc.token + rtc.userId. Record outcome in docs/spikes/01-guest-rtc.md",
    },
  });
}
