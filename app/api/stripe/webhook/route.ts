import Stripe from "stripe";

import { createShopifyOrderFromCheckoutSession } from "@/lib/shopify";
import { stripe } from "@/lib/stripe";

export const runtime = "nodejs";

type FulfillmentResult = {
  received: true;
  skipped?: string;
  shopifyOrderId?: string | number;
  shopifyOrderName?: string;
};

const checkoutSessionFulfillments = new Map<string, Promise<FulfillmentResult>>();

function logWebhook(message: string, context?: Record<string, unknown>) {
  console.log("[stripe-webhook]", message, context ?? "");
}

async function fulfillCheckoutSession(
  sessionId: string,
): Promise<FulfillmentResult> {
  const session = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ["payment_intent"],
  });
  logWebhook("Retrieved checkout session", {
    sessionId: session.id,
    paymentStatus: session.payment_status,
    amountTotal: session.amount_total,
    currency: session.currency,
    hasShopifyOrderId: Boolean(session.metadata?.shopify_order_id),
  });

  if (session.payment_status !== "paid") {
    logWebhook("Skipping unpaid checkout session", {
      sessionId: session.id,
      paymentStatus: session.payment_status,
    });
    return { received: true, skipped: "payment_not_paid" };
  }

  if (session.metadata?.shopify_order_id) {
    logWebhook("Checkout session already processed", {
      sessionId: session.id,
      shopifyOrderId: session.metadata.shopify_order_id,
      shopifyOrderName: session.metadata.shopify_order_name,
    });
    return {
      received: true,
      shopifyOrderId: session.metadata.shopify_order_id,
    };
  }

  const lineItems = await stripe.checkout.sessions.listLineItems(session.id, {
    limit: 100,
  });
  logWebhook("Retrieved checkout session line items", {
    sessionId: session.id,
    lineItemCount: lineItems.data.length,
  });

  const shopifyOrder = await createShopifyOrderFromCheckoutSession({
    session,
    lineItems,
  });
  logWebhook("Created Shopify order", {
    sessionId: session.id,
    shopifyOrderId: shopifyOrder.id,
    shopifyOrderName: shopifyOrder.name,
  });

  await stripe.checkout.sessions.update(session.id, {
    metadata: {
      ...session.metadata,
      shopify_order_id: String(shopifyOrder.id),
      shopify_order_name: shopifyOrder.name,
    },
  });
  logWebhook("Updated Stripe checkout session metadata", {
    sessionId: session.id,
    shopifyOrderId: shopifyOrder.id,
    shopifyOrderName: shopifyOrder.name,
  });

  return {
    received: true,
    shopifyOrderId: shopifyOrder.id,
    shopifyOrderName: shopifyOrder.name,
  };
}

async function fulfillCheckoutSessionOnce(sessionId: string) {
  const pendingFulfillment = checkoutSessionFulfillments.get(sessionId);
  if (pendingFulfillment) {
    logWebhook("Waiting for checkout session fulfillment already in progress", {
      sessionId,
    });
    return pendingFulfillment;
  }

  const fulfillment = fulfillCheckoutSession(sessionId).finally(() => {
    checkoutSessionFulfillments.delete(sessionId);
  });
  checkoutSessionFulfillments.set(sessionId, fulfillment);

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
    if (event.type === "checkout.session.completed") {
      const eventSession = event.data.object as Stripe.Checkout.Session;
      logWebhook("Processing checkout session", {
        eventId: event.id,
        sessionId: eventSession.id,
      });

      const result = await fulfillCheckoutSessionOnce(eventSession.id);
      return Response.json(result);
    }

    if (event.type === "payment_intent.succeeded") {
      const paymentIntent = event.data.object as Stripe.PaymentIntent;
      logWebhook("Looking for checkout session from payment intent", {
        eventId: event.id,
        paymentIntentId: paymentIntent.id,
      });

      const sessions = await stripe.checkout.sessions.list({
        payment_intent: paymentIntent.id,
        limit: 1,
      });

      const session = sessions.data[0];
      if (!session) {
        logWebhook("No checkout session found for payment intent", {
          eventId: event.id,
          paymentIntentId: paymentIntent.id,
        });
        return Response.json({
          received: true,
          skipped: "checkout_session_not_found",
        });
      }

      logWebhook("Skipping payment intent fulfillment; checkout session event handles it", {
        eventId: event.id,
        paymentIntentId: paymentIntent.id,
        sessionId: session.id,
      });

      return Response.json({
        received: true,
        skipped: "handled_by_checkout_session_completed",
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
