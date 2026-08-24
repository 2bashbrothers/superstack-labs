"use server";

import { stripe } from "@/lib/stripe";
import {
  normalizePaymentOrder,
  verifyPaymentOrderToken,
  type PaymentOrderItemInput,
} from "@/lib/payment-orders";

export type OrderDetails = {
  name: string;
  email: string;
  matrix?: string;
  batch?: string;
  notes?: string;
};

export type CheckoutInput = {
  items: PaymentOrderItemInput[];
  details: OrderDetails;
  externalReference?: string;
  orderToken?: string;
  /** Client-generated UUID so retries of the same order don't create duplicate sessions. */
  idempotencyKey: string;
};

export async function startCheckoutSession(input: CheckoutInput): Promise<string> {
  const tokenOrder = input.orderToken
    ? verifyPaymentOrderToken(input.orderToken)
    : undefined;
  const order = tokenOrder
    ? {
        ...tokenOrder,
        customer: {
          name: tokenOrder.customer.name || input.details.name.trim(),
          email: tokenOrder.customer.email || input.details.email.trim(),
          matrix: tokenOrder.customer.matrix || input.details.matrix?.trim() || "",
          batch: tokenOrder.customer.batch || input.details.batch?.trim() || "",
          notes: tokenOrder.customer.notes || input.details.notes?.trim() || "",
        },
      }
    : normalizePaymentOrder({
        items: input.items,
        customer: input.details,
        externalReference: input.externalReference,
      });

  const name = String(order.customer.name).trim();
  const email = String(order.customer.email).trim();
  if (!name) throw new Error("A contact name is required.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("A valid email address is required.");
  }

  const session = await stripe.checkout.sessions.create(
    {
      ui_mode: "embedded",
      redirect_on_completion: "never",
      mode: "payment",
      customer_email: email,
      line_items: order.items.map((item) => ({
        price_data: {
          currency: order.currency,
          product_data: {
            name: `${item.compound} - Superstack Analytical`,
            description: `${item.method} per-sample analysis`,
          },
          unit_amount: Math.round(item.unitAmount * 100),
        },
        quantity: item.quantity,
      })),
      metadata: {
        external_reference: order.externalReference,
        products: order.items.map((item) => item.slug).join(","),
        total_quantity: String(
          order.items.reduce((sum, item) => sum + item.quantity, 0),
        ),
        contact_name: name,
        sample_matrix: order.customer.matrix,
        batch_source: order.customer.batch,
        notes: order.customer.notes,
      },
    },
    { idempotencyKey: input.idempotencyKey },
  );

  if (!session.client_secret) {
    throw new Error("Stripe did not return a client secret for checkout.");
  }

  return session.client_secret;
}
