import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyGuestToken } from "@/lib/rooms";
import { z } from "zod";

const bodySchema = z.object({
  token: z.string().min(10),
  guestId: z.string().cuid(),
});

export async function POST(req: NextRequest) {
  let json: unknown;
  try {
    json = JSON.parse(await req.text());
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const verified = verifyGuestToken(parsed.data.token);
  if (!verified) {
    return NextResponse.json({ error: "Invalid token" }, { status: 403 });
  }

  await prisma.guest.updateMany({
    where: {
      id: parsed.data.guestId,
      room: { sessionId: verified.sessionId },
      leftAt: null,
    },
    data: { leftAt: new Date() },
  });

  return NextResponse.json({ ok: true });
}
