import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { deleteIdentityObject } from "@/lib/r2";
import { z } from "zod";

const patchSchema = z.object({
  name: z.string().trim().min(1).max(64).optional(),
  isDefault: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const existing = await prisma.identity.findFirst({
    where: { id, userId: session.user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Identity not found" }, { status: 404 });
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (parsed.data.isDefault) {
      await tx.identity.updateMany({
        where: { userId: session.user.id, isDefault: true },
        data: { isDefault: false },
      });
    }
    return tx.identity.update({
      where: { id: existing.id },
      data: {
        ...(parsed.data.name ? { name: parsed.data.name } : {}),
        ...(parsed.data.isDefault !== undefined
          ? { isDefault: parsed.data.isDefault }
          : {}),
      },
      select: {
        id: true,
        name: true,
        isDefault: true,
        faceDetected: true,
        defaultEditing: true,
        createdAt: true,
      },
    });
  });

  return NextResponse.json({ identity: updated });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.identity.findFirst({
    where: { id, userId: session.user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Identity not found" }, { status: 404 });
  }

  const activeSession = await prisma.liveSession.findFirst({
    where: {
      identityId: existing.id,
      state: { in: ["CREATED", "WS_OPEN", "READY", "LIVE", "ENDING"] },
    },
    select: { id: true },
  });
  if (activeSession) {
    return NextResponse.json(
      { error: "Cannot delete an identity while a live session uses it" },
      { status: 409 }
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.identity.delete({ where: { id: existing.id } });
    if (existing.isDefault) {
      const next = await tx.identity.findFirst({
        where: { userId: session.user.id },
        orderBy: { createdAt: "desc" },
      });
      if (next) {
        await tx.identity.update({
          where: { id: next.id },
          data: { isDefault: true },
        });
      }
    }
  });

  await deleteIdentityObject(existing.sourceKey);

  return NextResponse.json({ ok: true });
}
