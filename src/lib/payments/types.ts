/**
 * Payment provider abstraction.
 */

export type Currency = "usd" | "ngn";

export type CreditPack = {
  id: string;
  minutes: number;
  priceCents: number;
  currency: Currency;
  label: string;
};

export type CheckoutSessionInput = {
  userId: string;
  pack: CreditPack;
  successUrl: string;
  cancelUrl: string;
  customerEmail?: string;
};

export type CheckoutSessionResult = {
  provider: string;
  checkoutUrl: string;
  providerSessionId: string;
};

export type WebhookResult =
  | {
      ok: true;
      type: "purchase_completed";
      userId: string;
      packId: string;
      minutes: number;
      providerSessionId: string;
      amountCents: number;
      currency: string;
    }
  | { ok: true; type: "ignored" }
  | { ok: false; error: string };

export interface PaymentProvider {
  readonly name: string;
  createCheckout(input: CheckoutSessionInput): Promise<CheckoutSessionResult>;
  handleWebhook(
    rawBody: string | Buffer,
    headers: Record<string, string | string[] | undefined>
  ): Promise<WebhookResult>;
}

/**
 * Pack prices = original PRD list + 50%.
 * Per-minute metered rate: Vidu cost × 1.5 (see lib/pricing.ts).
 */
export const DEFAULT_PACKS: CreditPack[] = [
  { id: "pack_30", minutes: 30, priceCents: 4050, currency: "usd", label: "30 min" },
  { id: "pack_100", minutes: 100, priceCents: 12750, currency: "usd", label: "100 min" },
  { id: "pack_300", minutes: 300, priceCents: 36000, currency: "usd", label: "300 min" },
  { id: "pack_1000", minutes: 1000, priceCents: 112500, currency: "usd", label: "1000 min" },
  { id: "pack_30_ngn", minutes: 30, priceCents: 6300000, currency: "ngn", label: "30 min (NGN)" },
  { id: "pack_100_ngn", minutes: 100, priceCents: 20250000, currency: "ngn", label: "100 min (NGN)" },
];
