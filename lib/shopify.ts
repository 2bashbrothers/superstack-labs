import "server-only";

import Stripe from "stripe";

import type { TrustedPaymentOrder } from "@/lib/payment-orders";

type ShopifyLineItem = {
  title: string;
  price: string;
  quantity: number;
  sku?: string;
  requires_shipping: boolean;
  taxable: boolean;
  properties?: { name: string; value: string }[];
};

type ShopifyAddress = {
  first_name?: string;
  last_name?: string;
  address1?: string;
  address2?: string;
  city?: string;
  province?: string;
  zip?: string;
  country?: string;
  phone?: string;
};

type ShopifyOrderResponse = {
  order?: {
    id: number;
    name: string;
    admin_graphql_api_id?: string;
  };
  errors?: unknown;
};

type ShopifyOAuthResponse = {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
};

let cachedShopifyToken:
  | {
      token: string;
      expiresAt: number;
    }
  | undefined;

function requireEnv(name: string) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not configured.`);
  }

  return value;
}

function shopifyEndpoint(path: string) {
  const shopDomain = requireEnv("SHOPIFY_SHOP_DOMAIN");
  const apiVersion = process.env.SHOPIFY_ADMIN_API_VERSION ?? "2026-07";

  return `https://${shopDomain}/admin/api/${apiVersion}/${path}`;
}

function shopifyOAuthEndpoint() {
  return `https://${requireEnv("SHOPIFY_SHOP_DOMAIN")}/admin/oauth/access_token`;
}

async function getShopifyAccessToken({ forceRefresh = false } = {}) {
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedShopifyToken &&
    cachedShopifyToken.expiresAt - now > 60_000
  ) {
    return cachedShopifyToken.token;
  }

  const clientId = process.env.SHOPIFY_CLIENT_ID;
  const clientSecret = process.env.SHOPIFY_CLIENT_SECRET;
  if (clientId && clientSecret) {

    //todo: this should not be sending client_id and secret in the body. These should be query params and then also include grant_type=client_credentials. This is not the correct way to get an access token from Shopify. The correct way is to use the OAuth flow and get an access token from the authorization code. This is just a temporary workaround until we implement the OAuth flow. 
    const response = await fetch(shopifyOAuthEndpoint(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
      }),
    });
    const data = (await response.json()) as ShopifyOAuthResponse;

    if (!response.ok || !data.access_token) {
      throw new Error(
        `Shopify OAuth token request failed: ${JSON.stringify(
          data.error_description ?? data.error ?? data,
        )}`,
      );
    }

    cachedShopifyToken = {
      token: data.access_token,
      expiresAt: data.expires_in
        ? now + data.expires_in * 1000
        : Number.POSITIVE_INFINITY,
    };

    return cachedShopifyToken.token;
  }

  const token = requireEnv("SHOPIFY_ADMIN_ACCESS_TOKEN");
  cachedShopifyToken = {
    token,
    expiresAt: Number.POSITIVE_INFINITY,
  };

  return token;
}

function moneyFromCents(amount?: number | null) {
  return ((amount ?? 0) / 100).toFixed(2);
}

function firstAndLastName(name?: string | null) {
  const parts = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return { first_name: undefined, last_name: undefined };
  }

  return {
    first_name: parts.slice(0, -1).join(" ") || parts[0],
    last_name: parts.length > 1 ? parts.at(-1) : "-",
  };
}

function isShippingLineItem(lineItem: Stripe.LineItem) {
  return lineItem.description?.toLowerCase().includes("shipping") ?? false;
}

function buildLineItem(lineItem: Stripe.LineItem): ShopifyLineItem {
  return {
    title: lineItem.description ?? "Superstack Analytical service",
    price: moneyFromCents(lineItem.price?.unit_amount),
    quantity: lineItem.quantity ?? 1,
    sku: lineItem.price?.product ? String(lineItem.price.product) : undefined,
    requires_shipping: true,
    taxable: false,
  };
}

function buildPaymentOrderLineItem(item: TrustedPaymentOrder["items"][number]): ShopifyLineItem {
  return {
    title: `${item.compound} - Superstack Analytical`,
    price: item.unitAmount.toFixed(2),
    quantity: item.quantity,
    sku: item.slug,
    requires_shipping: true,
    taxable: false,
    properties: [
      {
        name: "Method",
        value: item.method,
      },
    ],
  };
}

function logShopify(message: string, context?: Record<string, unknown>) {
  console.log("[shopify-order]", message, context ?? "");
}

export async function createShopifyOrderFromCheckoutSession({
  session,
  lineItems,
}: {
  session: Stripe.Checkout.Session;
  lineItems: Stripe.ApiList<Stripe.LineItem>;
}) {
  const email =
    session.customer_details?.email ?? session.customer_email ?? undefined;
  if (!email) {
    logShopify("Cannot create Shopify order without customer email", {
      sessionId: session.id,
    });
    throw new Error("Stripe session is missing a customer email.");
  }

  console.log("[shopify-order] Creating Shopify order from Stripe checkout session", {
    sessionId: session.id,
    email,
    lineItemCount: lineItems.data.length,
    metadata: session.metadata
  });

  const contactName =
    session.metadata?.contact_name ?? session.customer_details?.name ?? "";
  const customerName = {
    first_name:
      session.metadata?.delivery_first_name ??
      firstAndLastName(contactName).first_name,
    last_name:
      session.metadata?.delivery_last_name ??
      firstAndLastName(contactName).last_name,
  };
  const shippingAddress: ShopifyAddress = {
    first_name: customerName.first_name,
    last_name: customerName.last_name,
    address1: session.metadata?.delivery_address_1 || undefined,
    address2: session.metadata?.delivery_address_2 || undefined,
    city: session.metadata?.delivery_city || undefined,
    province: session.metadata?.delivery_state || undefined,
    zip: session.metadata?.delivery_postal_code || undefined,
    country: session.metadata?.delivery_country || undefined,
    phone: session.metadata?.delivery_phone || undefined,
  };
  const currency = (session.currency ?? "aud").toUpperCase();
  const paymentIntent =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id;

  const noteAttributes = [
    { name: "Stripe Checkout Session", value: session.id },
    ...(paymentIntent
      ? [{ name: "Stripe Payment Intent", value: paymentIntent }]
      : []),
    ...(session.metadata?.external_reference
      ? [
          {
            name: "External reference",
            value: session.metadata.external_reference,
          },
        ]
      : []),
    ...(session.metadata?.shipping_label
      ? [{ name: "Shipping method", value: session.metadata.shipping_label }]
      : []),
    ...(session.metadata?.delivery_phone
      ? [{ name: "Delivery phone", value: session.metadata.delivery_phone }]
      : []),
  ];
  const shippingAmount = session.metadata?.shipping_amount ?? "0";

  const orderPayload = {
    order: {
      email,
      currency,
      financial_status: "paid",
      send_receipt: true,
      source_name: "stripe",
      source_identifier: session.id,
      tags: "Stripe, Superstack Payments",
      note: session.metadata?.notes || undefined,
      note_attributes: noteAttributes,
      customer: {
        email,
        ...customerName,
      },
      shipping_address: shippingAddress,
      billing_address: shippingAddress,
      line_items: lineItems.data
        .filter((lineItem) => !isShippingLineItem(lineItem))
        .map(buildLineItem),
      shipping_lines: [
        {
          title: session.metadata?.shipping_label ?? "Free shipping",
          price: Number(shippingAmount).toFixed(2),
          code: session.metadata?.shipping_method ?? "free",
        },
      ],
      transactions: [
        {
          kind: "sale",
          status: "success",
          amount: moneyFromCents(session.amount_total),
          currency,
          gateway: "Stripe",
          authorization: paymentIntent ?? session.id,
          processed_at: new Date(
            (session.created ?? Math.floor(Date.now() / 1000)) * 1000,
          ).toISOString(),
        },
      ],
      total_tax: "0.00",
    },
  };

  logShopify("Creating Shopify order", {
    sessionId: session.id,
    lineItemCount: orderPayload.order.line_items.length,
    amountTotal: session.amount_total,
    currency,
    paymentIntent,
  });

  const token = requireEnv("SHOPIFY_ADMIN_ACCESS_TOKEN");
  const response = await fetch(shopifyEndpoint("orders.json"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Access-Token": token,
    },
    body: JSON.stringify(orderPayload),
  });

  const data = (await response.json()) as ShopifyOrderResponse;
  logShopify("Received Shopify order response", {
    sessionId: session.id,
    status: response.status,
    ok: response.ok,
    shopifyOrderId: data.order?.id,
    shopifyOrderName: data.order?.name,
    hasErrors: Boolean(data.errors),
  });

  if (!response.ok || !data.order) {
    throw new Error(
      `Shopify order creation failed: ${JSON.stringify(data.errors ?? data)}`,
    );
  }

  return data.order;
}

export async function createShopifyOrderFromPaymentIntent({
  paymentIntent,
  order,
}: {
  paymentIntent: Stripe.PaymentIntent;
  order: TrustedPaymentOrder;
}) {
  const email = paymentIntent.receipt_email ?? order.customer.email;
  if (!email) {
    logShopify("Cannot create Shopify order without customer email", {
      paymentIntentId: paymentIntent.id,
    });
    throw new Error("Payment intent is missing a customer email.");
  }

  const shipping = paymentIntent.shipping;
  const customerName = {
    first_name:
      order.customer.firstName ||
      firstAndLastName(shipping?.name ?? order.customer.name).first_name,
    last_name:
      order.customer.lastName ||
      firstAndLastName(shipping?.name ?? order.customer.name).last_name,
  };
  const shippingAddress: ShopifyAddress = {
    first_name: customerName.first_name,
    last_name: customerName.last_name,
    address1: shipping?.address?.line1 ?? order.customer.address1,
    address2: shipping?.address?.line2 ?? order.customer.address2,
    city: shipping?.address?.city ?? order.customer.city,
    province: shipping?.address?.state ?? order.customer.state,
    zip: shipping?.address?.postal_code ?? order.customer.postalCode,
    country: order.customer.country || "Australia",
    phone: shipping?.phone ?? order.customer.phone,
  };
  const currency = paymentIntent.currency.toUpperCase();

  const orderPayload = {
    order: {
      email,
      currency,
      financial_status: "paid",
      send_receipt: true,
      source_name: "stripe",
      source_identifier: paymentIntent.id,
      tags: "Stripe, Superstack Payments",
      note_attributes: [
        { name: "Stripe Payment Intent", value: paymentIntent.id },
        { name: "Payment order", value: paymentIntent.metadata.payment_order_id },
        ...(order.discount
          ? [{ name: "Discount code", value: order.discount.code }]
          : []),
        ...(order.externalReference
          ? [{ name: "External reference", value: order.externalReference }]
          : []),
        { name: "Shipping method", value: order.shipping.label },
        ...(shippingAddress.phone
          ? [{ name: "Delivery phone", value: shippingAddress.phone }]
          : []),
      ],
      customer: {
        email,
        ...customerName,
      },
      shipping_address: shippingAddress,
      billing_address: shippingAddress,
      line_items: order.items.map(buildPaymentOrderLineItem),
      shipping_lines: [
        {
          title: order.shipping.label,
          price: order.shipping.amount.toFixed(2),
          code: order.shipping.method,
        },
      ],
      discount_codes: order.discount
        ? [
            {
              code: order.discount.code,
              amount: order.discount.amount.toFixed(2),
              type: "fixed_amount",
            },
          ]
        : [],
      transactions: [
        {
          kind: "sale",
          status: "success",
          amount: moneyFromCents(paymentIntent.amount_received || paymentIntent.amount),
          currency,
          gateway: "Stripe",
          authorization: paymentIntent.id,
          processed_at: new Date(
            (paymentIntent.created ?? Math.floor(Date.now() / 1000)) * 1000,
          ).toISOString(),
        },
      ],
      total_tax: "0.00",
    },
  };

  logShopify("Creating Shopify order from payment intent", {
    paymentIntentId: paymentIntent.id,
    paymentOrderId: paymentIntent.metadata.payment_order_id,
    lineItemCount: orderPayload.order.line_items.length,
    amount: paymentIntent.amount_received || paymentIntent.amount,
    currency,
  });

  const token = requireEnv("SHOPIFY_ADMIN_ACCESS_TOKEN");
  const response = await fetch(shopifyEndpoint("orders.json"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Access-Token": token,
    },
    body: JSON.stringify(orderPayload),
  });

  const data = (await response.json()) as ShopifyOrderResponse;
  logShopify("Received Shopify payment intent order response", {
    paymentIntentId: paymentIntent.id,
    status: response.status,
    ok: response.ok,
    shopifyOrderId: data.order?.id,
    shopifyOrderName: data.order?.name,
    hasErrors: Boolean(data.errors),
  });

  if (!response.ok || !data.order) {
    throw new Error(
      `Shopify order creation failed: ${JSON.stringify(data.errors ?? data)}`,
    );
  }

  return data.order;
}
