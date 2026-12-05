import type {
  PaymentProvider,
  CheckoutSessionInput,
  CheckoutSessionResult,
  WebhookResult,
} from "./types";

export const flutterwaveProvider: PaymentProvider = {
  name: "flutterwave",

  async createCheckout(input: CheckoutSessionInput): Promise<CheckoutSessionResult> {
    const secret = process.env.FLUTTERWAVE_SECRET_KEY;
    if (!secret) throw new Error("FLUTTERWAVE_SECRET_KEY is not set");

    const txRef = `reengn_${input.userId}_${Date.now()}`;
    const res = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        tx_ref: txRef,
        amount: input.pack.priceCents / 100,
        currency: input.pack.currency.toUpperCase(),
        redirect_url: input.successUrl.replace("{CHECKOUT_SESSION_ID}", txRef),
        customer: { email: input.customerEmail },
        meta: {
          userId: input.userId,
          packId: input.pack.id,
          minutes: input.pack.minutes,
        },
        customizations: {
          title: "reengn credits",
          description: `${input.pack.minutes} minutes`,
        },
      }),
    });

    const data = await res.json();
    if (data.status !== "success" || !data.data?.link) {
      throw new Error(data.message ?? "Flutterwave payment init failed");
    }

    return {
      provider: "flutterwave",
      checkoutUrl: data.data.link,
      providerSessionId: String(data.data.id ?? txRef),
    };
  },

  async handleWebhook(
    rawBody: string | Buffer,
    headers: Record<string, string | string[] | undefined>
  ): Promise<WebhookResult> {
    const hash = process.env.FLUTTERWAVE_WEBHOOK_HASH;
    if (!hash) return { ok: false, error: "FLUTTERWAVE_WEBHOOK_HASH not set" };

    const verif = headers["verif-hash"];
    if (!verif || Array.isArray(verif) || verif !== hash) {
      return { ok: false, error: "Invalid Flutterwave verif-hash" };
    }

    const body = typeof rawBody === "string" ? rawBody : rawBody.toString("utf8");
    const event = JSON.parse(body);
    const data = event.data ?? event;

    if (event.event !== "charge.completed" && data.status !== "successful") {
      return { ok: true, type: "ignored" };
    }

    const meta = data.meta ?? data.metadata ?? {};
    const userId = meta.userId;
    const minutes = Number(meta.minutes ?? 0);
    const packId = meta.packId ?? "";

    if (!userId || !minutes) {
      return { ok: false, error: "Missing metadata on Flutterwave charge" };
    }

    return {
      ok: true,
      type: "purchase_completed",
      userId,
      packId,
      minutes,
      providerSessionId: String(data.tx_ref ?? data.id ?? ""),
      amountCents: Math.round(Number(data.amount ?? 0) * 100),
      currency: (data.currency ?? "ngn").toLowerCase(),
    };
  },
};
