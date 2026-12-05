import { NextRequest } from "next/server";
import { handlePaymentWebhookRequest } from "@/lib/payments/webhook-handler";

export async function POST(req: NextRequest) {
  return handlePaymentWebhookRequest(req);
}
