import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getBalanceHundredths } from "@/lib/ledger";
import { sellCentsPerMin } from "@/lib/pricing";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;

  const [balanceHundredths, ledger, purchases] = await Promise.all([
    getBalanceHundredths(userId),
    prisma.ledgerEntry.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: {
        id: true,
        kind: true,
        credits: true,
        sessionId: true,
        meta: true,
        createdAt: true,
      },
    }),
    prisma.purchase.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: { pack: { select: { minutes: true, priceCents: true, currency: true } } },
    }),
  ]);

  const activeProvider = (process.env.PAYMENT_PROVIDER ?? "stripe").toLowerCase();
  const configuredProviders = {
    stripe: Boolean(process.env.STRIPE_SECRET_KEY),
    paystack: Boolean(process.env.PAYSTACK_SECRET_KEY),
    flutterwave: Boolean(process.env.FLUTTERWAVE_SECRET_KEY),
  };

  return NextResponse.json({
    balanceHundredths,
    minutes: balanceHundredths / 100,
    sellCentsPerMin: sellCentsPerMin(),
    activeProvider,
    configuredProviders,
    ledger,
    purchases,
  });
}
