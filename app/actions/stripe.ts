"use server";

import Stripe from "stripe";

import { stripe } from "@/lib/stripe";
import { emailClaimHash, getDiscountRule } from "@/lib/discounts";
import {
  createPaymentOrderToken,
  getPaymentOrderId,
  paymentOrderAmountCents,
  paymentOrderItemsMetadata,
  type PaymentOrderItemInput,
  verifyPaymentOrderToken,
} from "@/lib/payment-orders";

function logPaymentIntent(message: string, context?: Record<string, unknown>) {
  console.log("[stripe-payment-intent]", message, context ?? "");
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
};

export type PreparePaymentOrderInput = {
  orderToken: string;
  details: OrderDetails;
};

export type CreatePaymentOrderForCheckoutInput = {
  items: PaymentOrderItemInput[];
  details: OrderDetails;
  shippingMethod?: "free" | "express";
  discountCode?: string;
  externalReference?: string;
};

export type PaymentOrderPaymentState = {
  status: Stripe.PaymentIntent.Status | "not_started";
  clientSecret: string | null;
};

export async function previewPaymentOrderDiscount({
  items,
  shippingMethod = "free",
  discountCode,
}: {
  items: PaymentOrderItemInput[];
  shippingMethod?: "free" | "express";
  discountCode: string;
}) {
  return createPaymentOrderToken({
    items,
    shipping: { method: shippingMethod },
    discountCode,
  }).order.discount;
}

function validateDetails(details: OrderDetails) {
  const email = details.email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("A valid email address is required.");
  }
  if (!details.firstName.trim()) throw new Error("A first name is required.");
  if (!details.lastName.trim()) throw new Error("A last name is required.");
  if (!details.address1.trim()) throw new Error("A delivery address is required.");
  if (!details.city.trim()) throw new Error("A delivery city is required.");
  if (!details.state.trim()) throw new Error("A state or province is required.");
  if (!details.postalCode.trim()) throw new Error("A postal code is required.");
  if (!details.phone.trim()) throw new Error("A phone number is required.");

  return {
    email,
    firstName: details.firstName.trim(),
    lastName: details.lastName.trim(),
    country: details.country.trim() || "Australia",
    address1: details.address1.trim(),
    address2: details.address2?.trim() ?? "",
    city: details.city.trim(),
    state: details.state.trim(),
    postalCode: details.postalCode.trim(),
    phone: details.phone.trim(),
  };
}

async function findReusablePaymentIntent(paymentOrderId: string) {
  const existing = await stripe.paymentIntents.search({
    query: `metadata['payment_order_id']:'${paymentOrderId}'`,
    limit: 10,
  });

  return existing.data.find(
    (intent) =>
      intent.status !== "canceled" &&
      intent.status !== "requires_capture",
  );
}

async function assertDiscountClaimAllowed({
  code,
  email,
}: {
  code?: string;
  email: string;
}) {
  const rule = getDiscountRule(code);
  if (!rule?.oncePerEmail) return;

  const customerEmailHash = emailClaimHash(email);
  const claimed = await stripe.paymentIntents.search({
    query: `metadata['discount_code']:'${rule.code}' AND metadata['customer_email_hash']:'${customerEmailHash}' AND status:'succeeded'`,
    limit: 1,
  });

  if (claimed.data.length > 0) {
    throw new Error("This discount code has already been used for this email.");
  }
}

export async function getPaymentOrderPaymentState(
  orderToken: string,
): Promise<PaymentOrderPaymentState> {
  verifyPaymentOrderToken(orderToken);
  const paymentOrderId = getPaymentOrderId(orderToken);
  const paymentIntent = await findReusablePaymentIntent(paymentOrderId);

  return {
    status: paymentIntent?.status ?? "not_started",
    clientSecret:
      paymentIntent?.status === "succeeded"
        ? null
        : paymentIntent?.client_secret ?? null,
  };
}

export async function createPaymentOrderForCheckout(
  input: CreatePaymentOrderForCheckoutInput,
) {
  const details = validateDetails(input.details);

  return createPaymentOrderToken({
    items: input.items,
    customer: {
      name: `${details.firstName} ${details.lastName}`.trim(),
      email: details.email,
      firstName: details.firstName,
      lastName: details.lastName,
      country: details.country,
      address1: details.address1,
      address2: details.address2,
      city: details.city,
      state: details.state,
      postalCode: details.postalCode,
      phone: details.phone,
    },
    shipping: { method: input.shippingMethod ?? "free" },
    discountCode: input.discountCode,
    externalReference: input.externalReference,
  });
}

export async function preparePaymentOrderPayment(
  input: PreparePaymentOrderInput,
): Promise<PaymentOrderPaymentState> {
  const order = verifyPaymentOrderToken(input.orderToken);
  const details = validateDetails(input.details);
  const paymentOrderId = getPaymentOrderId(input.orderToken);
  const amount = paymentOrderAmountCents(order);

  await assertDiscountClaimAllowed({
    code: order.discount?.code,
    email: details.email,
  });

  if (amount <= 0) {
    throw new Error("Payment order total must be greater than zero.");
  }

  const shipping: Stripe.PaymentIntentCreateParams.Shipping = {
    name: `${details.firstName} ${details.lastName}`.trim(),
    phone: details.phone,
    address: {
      line1: details.address1,
      line2: details.address2 || undefined,
      city: details.city,
      state: details.state,
      postal_code: details.postalCode,
      country: "AU",
    },
  };

  const metadata = {
    payment_order_id: paymentOrderId,
    payment_order_items: paymentOrderItemsMetadata(order),
    external_reference: order.externalReference,
    shipping_method: order.shipping.method,
    shipping_label: order.shipping.label,
    shipping_amount: String(order.shipping.amount),
    discount_code: order.discount?.code ?? "",
    discount_label: order.discount?.label ?? "",
    discount_amount: String(order.discount?.amount ?? 0),
    customer_email_hash: emailClaimHash(details.email),
  };

  const existingIntent = await findReusablePaymentIntent(paymentOrderId);
  if (existingIntent) {
    logPaymentIntent("Reusing payment intent", {
      paymentOrderId,
      paymentIntentId: existingIntent.id,
      status: existingIntent.status,
      amount: existingIntent.amount,
    });

    if (existingIntent.status === "succeeded") {
      return { status: existingIntent.status, clientSecret: null };
    }

    if (
      existingIntent.status === "requires_payment_method" ||
      existingIntent.status === "requires_confirmation"
    ) {
      const updatedIntent = await stripe.paymentIntents.update(existingIntent.id, {
        amount,
        currency: order.currency,
        receipt_email: details.email,
        shipping,
        metadata: {
          ...existingIntent.metadata,
          ...metadata,
        },
      });

      return {
        status: updatedIntent.status,
        clientSecret: updatedIntent.client_secret,
      };
    }

    return {
      status: existingIntent.status,
      clientSecret: existingIntent.client_secret,
    };
  }

  const paymentIntent = await stripe.paymentIntents.create(
    {
      amount,
      currency: order.currency,
      automatic_payment_methods: {
        enabled: true,
      },
      receipt_email: details.email,
      shipping,
      metadata,
    },
    {
      idempotencyKey: `payment-order:${paymentOrderId}:payment-intent`,
    },
  );

  logPaymentIntent("Created payment intent", {
    paymentOrderId,
    paymentIntentId: paymentIntent.id,
    amount: paymentIntent.amount,
    currency: paymentIntent.currency,
    status: paymentIntent.status,
  });

  return {
    status: paymentIntent.status,
    clientSecret: paymentIntent.client_secret,
  };
}
