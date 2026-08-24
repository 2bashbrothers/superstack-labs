import Stripe from "stripe";

import { createShopifyOrderFromCheckoutSession } from "@/lib/shopify";
import { stripe } from "@/lib/stripe";

export async function POST(request: Request) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  console.log("Stripe webhook secret:", webhookSecret);
  if (!webhookSecret) {
    return Response.json(
      { error: "STRIPE_WEBHOOK_SECRET is not configured." },
      { status: 500 },
    );
  }

  const body = await request.text();
  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    console.log("Missing Stripe signature.");
    return Response.json({ error: "Missing Stripe signature." }, { status: 400 });
  }

  console.log("Stripe webhook signature:", signature);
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

  if (event.type !== "checkout.session.completed") {
    return Response.json({ received: true });
  }

  const eventSession = event.data.object as Stripe.Checkout.Session;

  try {
    const session = await stripe.checkout.sessions.retrieve(eventSession.id, {
      expand: ["payment_intent"],
    });

    if (session.payment_status !== "paid") {
      return Response.json({ received: true, skipped: "payment_not_paid" });
    }

    if (session.metadata?.shopify_order_id) {
      return Response.json({
        received: true,
        shopifyOrderId: session.metadata.shopify_order_id,
      });
    }

    const lineItems = await stripe.checkout.sessions.listLineItems(session.id, {
      limit: 100,
    });
    const shopifyOrder = await createShopifyOrderFromCheckoutSession({
      session,
      lineItems,
    });

    await stripe.checkout.sessions.update(session.id, {
      metadata: {
        ...session.metadata,
        shopify_order_id: String(shopifyOrder.id),
        shopify_order_name: shopifyOrder.name,
      },
    });

    return Response.json({
      received: true,
      shopifyOrderId: shopifyOrder.id,
      shopifyOrderName: shopifyOrder.name,
    });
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
