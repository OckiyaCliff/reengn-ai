import { NextRequest, NextResponse } from "next/server";
import { DEFAULT_PACKS, getPaymentProvider } from "@/lib/payments";
import { prisma } from "@/lib/db";
import { appendLedgerEntry } from "@/lib/ledger";

export async function handlePaymentWebhookRequest(
  req: NextRequest,
  forcedProvider?: string
) {
  const providerName =
    forcedProvider ??
    req.nextUrl.searchParams.get("provider") ??
    process.env.PAYMENT_PROVIDER ??
    "stripe";

  let provider;
  try {
    provider = getPaymentProvider(providerName);
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message ?? "Unknown provider" },
      { status: 400 }
    );
  }

  const rawBody = await req.text();
  const headers: Record<string, string | string[] | undefined> = {};
  req.headers.forEach((v, k) => {
    headers[k] = v;
  });

  const result = await provider.handleWebhook(rawBody, headers);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  if (result.type === "ignored") {
    return NextResponse.json({ received: true });
  }

  const { userId, packId, minutes, providerSessionId, amountCents, currency } =
    result;

  // Idempotency: skip if we already credited this provider session
  const existing = await prisma.ledgerEntry.findFirst({
    where: {
      userId,
      kind: "PURCHASE",
      meta: { path: ["providerSessionId"], equals: providerSessionId },
    },
  });
  if (existing) {
    return NextResponse.json({ received: true, duplicate: true });
  }

  const resolvedPackId = packId || "pack_30";
  const defaultPack = DEFAULT_PACKS.find((p) => p.id === resolvedPackId);
  await prisma.pack
    .upsert({
      where: { id: resolvedPackId },
      create: {
        id: resolvedPackId,
        minutes: defaultPack?.minutes ?? minutes,
        priceCents: defaultPack?.priceCents ?? amountCents,
        currency: defaultPack?.currency ?? currency,
        active: true,
      },
      update: {},
    })
    .catch(() => {});

  const updated = await prisma.purchase.updateMany({
    where: { stripeSession: providerSessionId },
    data: { status: "COMPLETED" },
  });

  if (updated.count === 0) {
    await prisma.purchase
      .create({
        data: {
          userId,
          packId: resolvedPackId,
          stripeSession: providerSessionId,
          status: "COMPLETED",
        },
      })
      .catch(() => {});
  }

  await appendLedgerEntry({
    userId,
    kind: "PURCHASE",
    credits: minutes * 100,
    meta: {
      provider: provider.name,
      packId: resolvedPackId,
      providerSessionId,
      amountCents,
      currency,
    },
  });

  await prisma.user
    .updateMany({
      where: { id: userId, status: "TRIAL" },
      data: { status: "ACTIVE" },
    })
    .catch(() => {});

  return NextResponse.json({ received: true, credited: minutes });
}
