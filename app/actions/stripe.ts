"use server";

import { stripe } from "@/lib/stripe";
import {
  normalizePaymentOrder,
  verifyPaymentOrderToken,
  type PaymentOrderItemInput,
} from "@/lib/payment-orders";

function logCheckout(message: string, context?: Record<string, unknown>) {
  console.log("[stripe-checkout]", message, context ?? "");
}

export type OrderDetails = {
  email: string;
  firstName: string;
  lastName: string;
  country: string;
  address1: string;
  address2?: string;
  city: string;
  state: string;
  postalCode: string;
  phone: string;
  shippingMethod: "free" | "express";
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
  try {
    logCheckout("Starting checkout session creation", {
      itemCount: input.items.length,
      hasOrderToken: Boolean(input.orderToken),
      hasExternalReference: Boolean(input.externalReference),
      idempotencyKey: input.idempotencyKey,
    });

    const tokenOrder = input.orderToken
      ? verifyPaymentOrderToken(input.orderToken)
      : undefined;
    const order = tokenOrder
        ? {
          ...tokenOrder,
          customer: {
            name:
              tokenOrder.customer.name ||
              `${input.details.firstName} ${input.details.lastName}`.trim(),
            email: tokenOrder.customer.email || input.details.email.trim(),
            firstName:
              tokenOrder.customer.firstName || input.details.firstName.trim(),
            lastName:
              tokenOrder.customer.lastName || input.details.lastName.trim(),
            country: tokenOrder.customer.country || input.details.country.trim(),
            address1:
              tokenOrder.customer.address1 || input.details.address1.trim(),
            address2:
              tokenOrder.customer.address2 ||
              input.details.address2?.trim() ||
              "",
            city: tokenOrder.customer.city || input.details.city.trim(),
            state: tokenOrder.customer.state || input.details.state.trim(),
            postalCode:
              tokenOrder.customer.postalCode || input.details.postalCode.trim(),
            phone: tokenOrder.customer.phone || input.details.phone.trim(),
          },
          shipping: {
            method: input.details.shippingMethod,
            label:
              input.details.shippingMethod === "express"
                ? "Express shipping"
                : "Free shipping",
            amount: input.details.shippingMethod === "express" ? 10 : 0,
          },
        }
      : normalizePaymentOrder({
          items: input.items,
          customer: input.details,
          shipping: { method: input.details.shippingMethod },
          externalReference: input.externalReference,
        });

    logCheckout("Normalized checkout order", {
      itemCount: order.items.length,
      products: order.items.map((item) => item.slug).join(","),
      subtotal: order.subtotal,
      currency: order.currency,
      totalQuantity: order.items.reduce((sum, item) => sum + item.quantity, 0),
    });

    const firstName = String(order.customer.firstName).trim();
    const lastName = String(order.customer.lastName).trim();
    const name = [firstName, lastName].filter(Boolean).join(" ");
    const email = String(order.customer.email).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("A valid email address is required.");
    }
    if (!firstName) throw new Error("A first name is required.");
    if (!lastName) throw new Error("A last name is required.");
    if (!order.customer.address1) throw new Error("A delivery address is required.");
    if (!order.customer.city) throw new Error("A delivery city is required.");
    if (!order.customer.state) throw new Error("A state or province is required.");
    if (!order.customer.postalCode) throw new Error("A postal code is required.");
    if (!order.customer.phone) throw new Error("A phone number is required.");

    const shippingLineItem =
      order.shipping.amount > 0
        ? [
            {
              price_data: {
                currency: order.currency,
                product_data: {
                  name: order.shipping.label,
                  description: "Delivery for this order",
                },
                unit_amount: Math.round(order.shipping.amount * 100),
              },
              quantity: 1,
            },
          ]
        : [];

    const session = await stripe.checkout.sessions.create(
      {
        ui_mode: "embedded_page",
        redirect_on_completion: "never",
        mode: "payment",
        customer_email: email,
        line_items: [
          ...order.items.map((item) => ({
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
          ...shippingLineItem,
        ],
        metadata: {
          external_reference: order.externalReference,
          products: order.items.map((item) => item.slug).join(","),
          total_quantity: String(
            order.items.reduce((sum, item) => sum + item.quantity, 0),
          ),
          contact_name: name,
          delivery_first_name: firstName,
          delivery_last_name: lastName,
          delivery_country: order.customer.country,
          delivery_address_1: order.customer.address1,
          delivery_address_2: order.customer.address2,
          delivery_city: order.customer.city,
          delivery_state: order.customer.state,
          delivery_postal_code: order.customer.postalCode,
          delivery_phone: order.customer.phone,
          shipping_method: order.shipping.method,
          shipping_label: order.shipping.label,
          shipping_amount: String(order.shipping.amount),
        },
      },
      { idempotencyKey: input.idempotencyKey },
    );

    logCheckout("Created checkout session", {
      sessionId: session.id,
      paymentStatus: session.payment_status,
      amountTotal: session.amount_total,
      currency: session.currency,
      hasClientSecret: Boolean(session.client_secret),
    });

    if (!session.client_secret) {
      throw new Error("Stripe did not return a client secret for checkout.");
    }

    return session.client_secret;
  } catch (error) {
    const stripeError = error as {
      type?: string;
      code?: string;
      statusCode?: number;
      requestId?: string;
      message?: string;
    };
    logCheckout("Checkout session creation failed", {
      type: stripeError.type,
      code: stripeError.code,
      statusCode: stripeError.statusCode,
      requestId: stripeError.requestId,
      message: stripeError.message,
    });

    throw error;
  }
}
