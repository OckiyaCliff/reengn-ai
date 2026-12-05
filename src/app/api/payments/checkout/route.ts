import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getPaymentProvider, DEFAULT_PACKS } from "@/lib/payments";
import { prisma } from "@/lib/db";
import { getAppOrigin } from "@/lib/utils";
import { z } from "zod";

const bodySchema = z.object({
  packId: z.string(),
  provider: z.enum(["stripe", "paystack", "flutterwave"]).optional(),
});

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { status: true, email: true },
  });
  if (!user || user.status === "SUSPENDED" || user.status === "CLOSED") {
    return NextResponse.json({ error: "Account suspended or closed" }, { status: 403 });
  }

  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const pack = DEFAULT_PACKS.find((p) => p.id === parsed.data.packId);
  if (!pack) {
    return NextResponse.json({ error: "Unknown pack" }, { status: 400 });
  }

  const origin = getAppOrigin(req);
  let provider;
  try {
    provider = getPaymentProvider(parsed.data.provider);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }

  try {
    const result = await provider.createCheckout({
      userId: session.user.id,
      pack,
      customerEmail: user.email ?? session.user.email ?? undefined,
      successUrl: `${origin}/wallet?success=1&session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${origin}/wallet?cancelled=1`,
    });

    await prisma.pack.upsert({
      where: { id: pack.id },
      create: {
        id: pack.id,
        minutes: pack.minutes,
        priceCents: pack.priceCents,
        currency: pack.currency,
        active: true,
      },
      update: {},
    });

    await prisma.purchase.create({
      data: {
        userId: session.user.id,
        packId: pack.id,
        stripeSession: result.providerSessionId,
        status: "PENDING",
      },
    });

    return NextResponse.json({
      checkoutUrl: result.checkoutUrl,
      provider: result.provider,
      sessionId: result.providerSessionId,
    });
  } catch (err: any) {
    console.error("Checkout create failed", err);
    return NextResponse.json(
      { error: err.message ?? "Failed to create checkout" },
      { status: 502 }
    );
  }
}
