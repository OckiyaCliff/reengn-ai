import type { PaymentProvider } from "./types";
import { stripeProvider } from "./stripe";
import { paystackProvider } from "./paystack";
import { flutterwaveProvider } from "./flutterwave";

export * from "./types";

const providers: Record<string, PaymentProvider> = {
  stripe: stripeProvider,
  paystack: paystackProvider,
  flutterwave: flutterwaveProvider,
};

/**
 * Resolve provider provider from env.
 * PAYMENT_PROVIDER=stripe|paystack|flutterwave (default: stripe)
 */
export function getPaymentProvider(
  name?: string
): PaymentProvider {
  const key = (name ?? process.env.PAYMENT_PROVIDER ?? "stripe").toLowerCase();
  const provider = providers[key];
  if (!provider) {
    throw new Error(
      `Unknown payment provider "${key}". Set PAYMENT_PROVIDER to stripe, paystack, or flutterwave.`
    );
  }
  return provider;
}

export function listProviders(): string[] {
  return Object.keys(providers);
}
