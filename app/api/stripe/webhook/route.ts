import Stripe from "stripe";

import {
  normalizePaymentOrder,
  parsePaymentOrderItemsMetadata,
  paymentOrderAmountCents,
} from "@/lib/payment-orders";
import { createShopifyOrderFromPaymentIntent } from "@/lib/shopify";
import { stripe } from "@/lib/stripe";

export const runtime = "nodejs";

type FulfillmentResult = {
  received: true;
  skipped?: string;
  shopifyOrderId?: string | number;
  shopifyOrderName?: string;
};

const paymentIntentFulfillments = new Map<string, Promise<FulfillmentResult>>();

function logWebhook(message: string, context?: Record<string, unknown>) {
  console.log("[stripe-webhook]", message, context ?? "");
}

async function fulfillPaymentIntent(
  paymentIntentId: string,
): Promise<FulfillmentResult> {
  const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);

  logWebhook("Retrieved payment intent", {
    paymentIntentId: paymentIntent.id,
    status: paymentIntent.status,
    amount: paymentIntent.amount,
    currency: paymentIntent.currency,
    paymentOrderId: paymentIntent.metadata.payment_order_id,
    hasShopifyOrderId: Boolean(paymentIntent.metadata.shopify_order_id),
  });

  if (paymentIntent.status !== "succeeded") {
    return { received: true, skipped: "payment_not_succeeded" };
  }

  if (
    !paymentIntent.metadata.payment_order_id ||
    !paymentIntent.metadata.payment_order_items
  ) {
    logWebhook("Skipping payment intent without payment order metadata", {
      paymentIntentId: paymentIntent.id,
    });
    return { received: true, skipped: "payment_order_metadata_missing" };
  }

  if (paymentIntent.metadata.shopify_order_id) {
    return {
      received: true,
      shopifyOrderId: paymentIntent.metadata.shopify_order_id,
      shopifyOrderName: paymentIntent.metadata.shopify_order_name,
    };
  }

  const order = normalizePaymentOrder({
    items: parsePaymentOrderItemsMetadata(
      paymentIntent.metadata.payment_order_items,
    ),
    customer: {
      email: paymentIntent.receipt_email ?? undefined,
      name: paymentIntent.shipping?.name ?? undefined,
      country: "Australia",
      address1: paymentIntent.shipping?.address?.line1 ?? undefined,
      address2: paymentIntent.shipping?.address?.line2 ?? undefined,
      city: paymentIntent.shipping?.address?.city ?? undefined,
      state: paymentIntent.shipping?.address?.state ?? undefined,
      postalCode: paymentIntent.shipping?.address?.postal_code ?? undefined,
      phone: paymentIntent.shipping?.phone ?? undefined,
    },
    shipping: {
      method:
        paymentIntent.metadata.shipping_method === "express"
          ? "express"
          : "free",
    },
    discountCode: paymentIntent.metadata.discount_code,
    externalReference: paymentIntent.metadata.external_reference,
  });

  if (paymentOrderAmountCents(order) !== paymentIntent.amount) {
    throw new Error(
      `PaymentIntent amount ${paymentIntent.amount} does not match payment order amount ${paymentOrderAmountCents(
        order,
      )}.`,
    );
  }

  await stripe.paymentIntents.update(paymentIntent.id, {
    metadata: {
      ...paymentIntent.metadata,
      payment_order_status: "paid",
      shopify_order_status: "creating",
    },
  });

  try {
    const shopifyOrder = await createShopifyOrderFromPaymentIntent({
      paymentIntent,
      order,
    });

    await stripe.paymentIntents.update(paymentIntent.id, {
      metadata: {
        ...paymentIntent.metadata,
        payment_order_status: "order_completed",
        shopify_order_status: "completed",
        shopify_order_id: String(shopifyOrder.id),
        shopify_order_name: shopifyOrder.name,
      },
    });

    logWebhook("Created Shopify order from payment intent", {
      paymentIntentId: paymentIntent.id,
      shopifyOrderId: shopifyOrder.id,
      shopifyOrderName: shopifyOrder.name,
    });

    return {
      received: true,
      shopifyOrderId: shopifyOrder.id,
      shopifyOrderName: shopifyOrder.name,
    };
  } catch (error) {
    await stripe.paymentIntents.update(paymentIntent.id, {
      metadata: {
        ...paymentIntent.metadata,
        payment_order_status: "paid",
        shopify_order_status: "failed",
        shopify_order_error:
          error instanceof Error ? error.message.slice(0, 500) : "unknown",
      },
    });

    throw error;
  }
}

async function fulfillPaymentIntentOnce(paymentIntentId: string) {
  const pendingFulfillment = paymentIntentFulfillments.get(paymentIntentId);
  if (pendingFulfillment) {
    logWebhook("Waiting for payment intent fulfillment already in progress", {
      paymentIntentId,
    });
    return pendingFulfillment;
  }

  const fulfillment = fulfillPaymentIntent(paymentIntentId).finally(() => {
    paymentIntentFulfillments.delete(paymentIntentId);
  });
  paymentIntentFulfillments.set(paymentIntentId, fulfillment);

  return fulfillment;
}

export async function POST(request: Request) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    logWebhook("Missing STRIPE_WEBHOOK_SECRET");
    return Response.json(
      { error: "STRIPE_WEBHOOK_SECRET is not configured." },
      { status: 500 },
    );
  }

  if (!webhookSecret.startsWith("whsec_")) {
    logWebhook("Invalid STRIPE_WEBHOOK_SECRET format");
    return Response.json(
      {
        error:
          "STRIPE_WEBHOOK_SECRET must be the webhook signing secret that starts with whsec_. For Stripe CLI forwarding, use the whsec_ value printed by `stripe listen`.",
      },
      { status: 500 },
    );
  }

  const body = await request.text();
  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    logWebhook("Missing Stripe signature header");
    return Response.json({ error: "Missing Stripe signature." }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
  } catch (error) {
    console.error("Invalid Stripe webhook signature", error);
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Invalid Stripe webhook signature.",
      },
      { status: 400 },
    );
  }

  logWebhook("Verified Stripe event", {
    eventId: event.id,
    type: event.type,
  });

  try {
    if (event.type === "payment_intent.succeeded") {
      const paymentIntent = event.data.object as Stripe.PaymentIntent;
      logWebhook("Processing successful payment intent", {
        eventId: event.id,
        paymentIntentId: paymentIntent.id,
      });

      const result = await fulfillPaymentIntentOnce(paymentIntent.id);
      return Response.json(result);
    }

    if (event.type === "payment_intent.payment_failed") {
      const paymentIntent = event.data.object as Stripe.PaymentIntent;
      await stripe.paymentIntents.update(paymentIntent.id, {
        metadata: {
          ...paymentIntent.metadata,
          payment_order_status: "payment_failed",
        },
      });
      return Response.json({
        received: true,
        skipped: "payment_failed_recorded",
      });
    }

    logWebhook("Skipping unsupported event type", {
      eventId: event.id,
      type: event.type,
    });
    return Response.json({ received: true });
  } catch (error) {
    console.error("Stripe webhook fulfillment failed", error);

    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Stripe webhook fulfillment failed.",
      },
      { status: 500 },
    );
  }
}
