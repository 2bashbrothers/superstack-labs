import "server-only";

import Stripe from "stripe";

type ShopifyLineItem = {
  title: string;
  price: string;
  quantity: number;
  sku?: string;
  requires_shipping: boolean;
  taxable: boolean;
  properties?: { name: string; value: string }[];
};

type ShopifyOrderResponse = {
  order?: {
    id: number;
    name: string;
    admin_graphql_api_id?: string;
  };
  errors?: unknown;
};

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

function buildLineItem(lineItem: Stripe.LineItem): ShopifyLineItem {
  return {
    title: lineItem.description ?? "Superstack Analytical service",
    price: moneyFromCents(lineItem.price?.unit_amount),
    quantity: lineItem.quantity ?? 1,
    sku: lineItem.price?.product ? String(lineItem.price.product) : undefined,
    requires_shipping: false,
    taxable: false,
  };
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
    throw new Error("Stripe session is missing a customer email.");
  }

  const contactName =
    session.metadata?.contact_name ?? session.customer_details?.name ?? "";
  const customerName = firstAndLastName(contactName);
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
    ...(session.metadata?.sample_matrix
      ? [{ name: "Sample matrix", value: session.metadata.sample_matrix }]
      : []),
    ...(session.metadata?.batch_source
      ? [{ name: "Batch/source", value: session.metadata.batch_source }]
      : []),
  ];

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
      line_items: lineItems.data.map(buildLineItem),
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

  const response = await fetch(shopifyEndpoint("orders.json"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Access-Token": requireEnv("SHOPIFY_ADMIN_ACCESS_TOKEN"),
    },
    body: JSON.stringify(orderPayload),
  });

  const data = (await response.json()) as ShopifyOrderResponse;

  if (!response.ok || !data.order) {
    throw new Error(
      `Shopify order creation failed: ${JSON.stringify(data.errors ?? data)}`,
    );
  }

  return data.order;
}
