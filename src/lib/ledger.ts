import { prisma } from "./db";
import { LedgerKind, Prisma } from "@prisma/client";

/**
 * Double-entry style ledger helpers.
 * Credits are stored as integers in hundredths (1.00 credit = 100).
 * Balance.creditsCached is a denormalized cache; source of truth is the ledger.
 */

export async function getBalanceHundredths(userId: string): Promise<number> {
  const balance = await prisma.balance.findUnique({ where: { userId } });
  return balance?.creditsCached ?? 0;
}

export async function ensureBalance(userId: string) {
  return prisma.balance.upsert({
    where: { userId },
    create: { userId, creditsCached: 0 },
    update: {},
  });
}

/**
 * Append a ledger entry and update the cached balance atomically.
 */
export async function appendLedgerEntry(params: {
  userId: string;
  kind: LedgerKind;
  credits: number; // positive = credit, negative = debit
  sessionId?: string;
  meta?: Record<string, unknown>;
}) {
  const { userId, kind, credits, sessionId, meta } = params;

  return prisma.$transaction(async (tx) => {
    const entry = await tx.ledgerEntry.create({
      data: {
        userId,
        kind,
        credits,
        sessionId,
        meta: (meta as Prisma.InputJsonValue) ?? undefined,
      },
    });

    await tx.balance.upsert({
      where: { userId },
      create: { userId, creditsCached: Math.max(0, credits) },
      update: {
        creditsCached: {
          increment: credits,
        },
      },
    });

    // Prevent negative cache (soft floor)
    await tx.balance.updateMany({
      where: { userId, creditsCached: { lt: 0 } },
      data: { creditsCached: 0 },
    });

    return entry;
  });
}

export async function consumeSessionCredits(params: {
  userId: string;
  sessionId: string;
  billedSeconds: number;
  costCents: number;
}) {
  // Round up to whole minutes for billing
  const minutes = Math.ceil(params.billedSeconds / 60);
  const hundredths = minutes * 100;

  return appendLedgerEntry({
    userId: params.userId,
    kind: "CONSUME",
    credits: -hundredths,
    sessionId: params.sessionId,
    meta: {
      billedSeconds: params.billedSeconds,
      minutes,
      costCents: params.costCents,
    },
  });
}
