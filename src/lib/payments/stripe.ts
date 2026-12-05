import Stripe from "stripe";
import type {
  PaymentProvider,
  CheckoutSessionInput,
  CheckoutSessionResult,
  WebhookResult,
} from "./types";

function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  return new Stripe(key, {
    apiVersion: "2025-03-31.basil" as any,
    typescript: true,
  });
}

export const stripeProvider: PaymentProvider = {
  name: "stripe",

  async createCheckout(input: CheckoutSessionInput): Promise<CheckoutSessionResult> {
    const stripe = getStripe();
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: input.customerEmail,
      line_items: [
        {
          price_data: {
            currency: input.pack.currency,
            unit_amount: input.pack.priceCents,
            product_data: {
              name: `${input.pack.minutes} minutes — reengn`,
              description: `Face-swap studio credits (${input.pack.minutes} min)`,
            },
          },
          quantity: 1,
        },
      ],
      metadata: {
        userId: input.userId,
        packId: input.pack.id,
        minutes: String(input.pack.minutes),
      },
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
    });

    if (!session.url || !session.id) {
      throw new Error("Stripe did not return a checkout URL");
    }

    return {
      provider: "stripe",
      checkoutUrl: session.url,
      providerSessionId: session.id,
    };
  },

  async handleWebhook(
    rawBody: string | Buffer,
    headers: Record<string, string | string[] | undefined>
  ): Promise<WebhookResult> {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) {
      return { ok: false, error: "STRIPE_WEBHOOK_SECRET not configured" };
    }

    const sig = headers["stripe-signature"];
    if (!sig || Array.isArray(sig)) {
      return { ok: false, error: "Missing stripe-signature" };
    }

    const stripe = getStripe();
    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(rawBody, sig, secret);
    } catch (err: any) {
      return { ok: false, error: `Signature verification failed: ${err.message}` };
    }

    if (event.type !== "checkout.session.completed") {
      return { ok: true, type: "ignored" };
    }

    const session = event.data.object as Stripe.Checkout.Session;
    const userId = session.metadata?.userId;
    const packId = session.metadata?.packId ?? "";
    const minutes = Number(session.metadata?.minutes ?? 0);

    if (!userId || !minutes) {
      return { ok: false, error: "Missing metadata on checkout session" };
    }

    return {
      ok: true,
      type: "purchase_completed",
      userId,
      packId,
      minutes,
      providerSessionId: session.id,
      amountCents: session.amount_total ?? 0,
      currency: session.currency ?? "usd",
    };
  },
};
