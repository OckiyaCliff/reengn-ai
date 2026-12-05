import { NextRequest, NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { appendLedgerEntry } from "@/lib/ledger";
import { z } from "zod";

export async function GET() {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      status: true,
      createdAt: true,
      balance: { select: { creditsCached: true } },
      _count: { select: { liveSessions: true, identities: true } },
    },
  });

  return NextResponse.json({
    users: users.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      status: u.status,
      minutes: (u.balance?.creditsCached ?? 0) / 100,
      sessions: u._count.liveSessions,
      identities: u._count.identities,
      createdAt: u.createdAt,
    })),
  });
}

const patchSchema = z.object({
  userId: z.string().cuid(),
  adjustMinutes: z.number().min(-10000).max(10000).optional(),
  status: z.enum(["TRIAL", "ACTIVE", "SUSPENDED", "CLOSED"]).optional(),
  role: z.enum(["USER", "ADMIN"]).optional(),
  note: z.string().max(120).optional(),
});

export async function PATCH(req: NextRequest) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const { userId, adjustMinutes, status, role, note } = parsed.data;
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  if (status || role) {
    await prisma.user.update({
      where: { id: userId },
      data: {
        ...(status ? { status } : {}),
        ...(role ? { role } : {}),
      },
    });
  }

  if (typeof adjustMinutes === "number" && adjustMinutes !== 0) {
    const hundredths = Math.round(adjustMinutes * 100);
    await appendLedgerEntry({
      userId,
      kind: "ADMIN_ADJUST",
      credits: hundredths,
      meta: { actorId: admin.id, note: note ?? "admin_adjust" },
    });
  }

  await prisma.adminAction.create({
    data: {
      actorId: admin.id,
      targetType: "User",
      targetId: userId,
      action: "update",
      diff: { adjustMinutes, status, role, note },
    },
  });

  return NextResponse.json({ ok: true });
}
