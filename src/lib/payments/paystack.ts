import { createHmac } from "crypto";
import type {
  PaymentProvider,
  CheckoutSessionInput,
  CheckoutSessionResult,
  WebhookResult,
} from "./types";

export const paystackProvider: PaymentProvider = {
  name: "paystack",

  async createCheckout(input: CheckoutSessionInput): Promise<CheckoutSessionResult> {
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) throw new Error("PAYSTACK_SECRET_KEY is not set");

    const res = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: input.customerEmail,
        amount: input.pack.priceCents,
        currency: input.pack.currency.toUpperCase(),
        callback_url: input.successUrl.replace(
          "{CHECKOUT_SESSION_ID}",
          "paystack"
        ),
        metadata: {
          userId: input.userId,
          packId: input.pack.id,
          minutes: input.pack.minutes,
        },
      }),
    });

    const data = await res.json();
    if (!data.status || !data.data?.authorization_url) {
      throw new Error(data.message ?? "Paystack initialize failed");
    }

    return {
      provider: "paystack",
      checkoutUrl: data.data.authorization_url,
      providerSessionId: data.data.reference,
    };
  },

  async handleWebhook(
    rawBody: string | Buffer,
    headers: Record<string, string | string[] | undefined>
  ): Promise<WebhookResult> {
    const secret = process.env.PAYSTACK_SECRET_KEY;
    if (!secret) return { ok: false, error: "PAYSTACK_SECRET_KEY not set" };

    const sig = headers["x-paystack-signature"];
    if (!sig || Array.isArray(sig)) {
      return { ok: false, error: "Missing x-paystack-signature" };
    }

    const body = typeof rawBody === "string" ? rawBody : rawBody.toString("utf8");
    const hash = createHmac("sha512", secret).update(body).digest("hex");
    if (hash !== sig) {
      return { ok: false, error: "Invalid Paystack signature" };
    }

    const event = JSON.parse(body);
    if (event.event !== "charge.success") {
      return { ok: true, type: "ignored" };
    }

    const data = event.data;
    const meta = data.metadata ?? {};
    const userId = meta.userId;
    const minutes = Number(meta.minutes ?? 0);
    const packId = meta.packId ?? "";

    if (!userId || !minutes) {
      return { ok: false, error: "Missing metadata on Paystack charge" };
    }

    return {
      ok: true,
      type: "purchase_completed",
      userId,
      packId,
      minutes,
      providerSessionId: data.reference ?? data.id?.toString() ?? "",
      amountCents: data.amount ?? 0,
      currency: (data.currency ?? "ngn").toLowerCase(),
    };
  },
};
