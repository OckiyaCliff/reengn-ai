import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { endSessionInternal } from "@/lib/session/end-internal";
import bcrypt from "bcryptjs";
import { z } from "zod";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      status: true,
      passwordHash: true,
      createdAt: true,
    },
  });
  if (!user) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({
    id: user.id,
    email: user.email,
    name: user.name ?? "",
    role: user.role,
    status: user.status,
    hasPassword: Boolean(user.passwordHash),
    createdAt: user.createdAt,
  });
}

const patchSchema = z.object({
  name: z.string().trim().max(80).optional(),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(8).max(128).optional(),
});

export async function PATCH(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
  });
  if (!user) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const data: { name?: string | null; passwordHash?: string } = {};
  if (parsed.data.name !== undefined) {
    data.name = parsed.data.name || null;
  }

  if (parsed.data.newPassword) {
    if (user.passwordHash) {
      if (!parsed.data.currentPassword) {
        return NextResponse.json(
          { error: "Current password is required" },
          { status: 400 }
        );
      }
      const ok = await bcrypt.compare(
        parsed.data.currentPassword,
        user.passwordHash
      );
      if (!ok) {
        return NextResponse.json(
          { error: "Current password is incorrect" },
          { status: 400 }
        );
      }
    }
    data.passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
  }

  await prisma.user.update({
    where: { id: user.id },
    data,
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const active = await prisma.liveSession.findMany({
    where: {
      userId: session.user.id,
      state: { in: ["CREATED", "WS_OPEN", "READY", "LIVE", "ENDING"] },
    },
    select: { id: true },
  });
  for (const s of active) {
    await endSessionInternal({ sessionId: s.id, reason: "account_closed" });
  }

  await prisma.user.update({
    where: { id: session.user.id },
    data: { status: "CLOSED" },
  });

  return NextResponse.json({ ok: true });
}
