/**
 * @deprecated Prefer @/lib/payments.
 * Thin re-export so older imports keep working during migration.
 */
import Stripe from "stripe";
import { DEFAULT_PACKS } from "./payments/types";

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? "", {
  apiVersion: "2025-03-31.basil" as any,
  typescript: true,
});

export const CREDIT_PACKS = DEFAULT_PACKS.filter((p) => p.currency === "usd").map(
  (p) => ({
    minutes: p.minutes,
    priceCents: p.priceCents,
    label: p.label,
  })
);
