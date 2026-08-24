import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import {
  MAX_ORDER_QUANTITY,
  getOrderableBySlug,
  slugify,
  type PricingRow,
} from "@/lib/pricing";

export type PaymentOrderItemInput = {
  slug: string;
  quantity: number;
};

export type PaymentCustomerInput = {
  name?: string;
  email?: string;
  matrix?: string;
  batch?: string;
  notes?: string;
};

export type PaymentOrderInput = {
  items?: PaymentOrderItemInput[];
  customer?: PaymentCustomerInput;
  externalReference?: string;
};

export type TrustedPaymentOrderItem = {
  slug: string;
  compound: string;
  category: PricingRow["category"];
  method: string;
  unitAmount: number;
  quantity: number;
  lineTotal: number;
};

export type TrustedPaymentOrder = {
  items: TrustedPaymentOrderItem[];
  customer: Required<PaymentCustomerInput>;
  externalReference: string;
  currency: "aud";
  subtotal: number;
  expiresAt?: number;
};

const TOKEN_VERSION = "v1";
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

function clean(value: unknown, max = 200) {
  return String(value ?? "").trim().slice(0, max);
}

function signingSecret() {
  const secret =
    process.env.PAYMENT_ORDER_SIGNING_SECRET ?? process.env.STRIPE_SECRET_KEY;

  if (!secret) {
    throw new Error("PAYMENT_ORDER_SIGNING_SECRET is not configured.");
  }

  return secret;
}

function base64UrlEncode(value: string) {
  return Buffer.from(value, "utf8").toString("base64url");
}

function base64UrlDecode(value: string) {
  return Buffer.from(value, "base64url").toString("utf8");
}

function signPayload(payload: string) {
  return createHmac("sha256", signingSecret())
    .update(payload)
    .digest("base64url");
}

export function parseOrderItemsParam(value?: string): PaymentOrderItemInput[] {
  if (!value) return [];

  return value
    .split(",")
    .map((part) => {
      const [rawSlug, rawQuantity] = part.split(":");
      return {
        slug: clean(rawSlug, 100),
        quantity: Number(rawQuantity ?? 1),
      };
    })
    .filter((item) => item.slug);
}

export function normalizePaymentOrder(input: PaymentOrderInput): TrustedPaymentOrder {
  const items = input.items ?? [];
  if (items.length === 0) {
    throw new Error("At least one order item is required.");
  }

  const resolved = items.map((item) => {
    const slug = clean(item.slug, 100);
    const product = getOrderableBySlug(slug);
    if (!product) {
      throw new Error(`Unknown or unavailable product: ${slug}`);
    }

    const quantity = Number(item.quantity);
    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > MAX_ORDER_QUANTITY
    ) {
      throw new Error(
        `Quantity must be a whole number between 1 and ${MAX_ORDER_QUANTITY}.`,
      );
    }

    return {
      slug: slugify(product.compound),
      compound: product.compound,
      category: product.category,
      method: product.method,
      unitAmount: product.price,
      quantity,
      lineTotal: product.price * quantity,
    };
  });

  const totalQuantity = resolved.reduce((sum, item) => sum + item.quantity, 0);
  if (totalQuantity > MAX_ORDER_QUANTITY) {
    throw new Error(
      `A single payment order can include up to ${MAX_ORDER_QUANTITY} samples.`,
    );
  }

  const customer = input.customer ?? {};

  return {
    items: resolved,
    customer: {
      name: clean(customer.name, 120),
      email: clean(customer.email, 180),
      matrix: clean(customer.matrix, 200),
      batch: clean(customer.batch, 200),
      notes: clean(customer.notes, 500),
    },
    externalReference: clean(input.externalReference, 120),
    currency: "aud",
    subtotal: resolved.reduce((sum, item) => sum + item.lineTotal, 0),
  };
}

export function createPaymentOrderToken(input: PaymentOrderInput) {
  const order = normalizePaymentOrder(input);
  const payloadOrder = {
    ...order,
    expiresAt: Date.now() + TOKEN_TTL_MS,
  };
  const payload = base64UrlEncode(
    JSON.stringify({ version: TOKEN_VERSION, order: payloadOrder }),
  );
  const signature = signPayload(payload);

  return {
    token: `${payload}.${signature}`,
    order: payloadOrder,
  };
}

export function verifyPaymentOrderToken(token: string): TrustedPaymentOrder {
  const [payload, signature] = token.split(".");
  if (!payload || !signature) {
    throw new Error("Invalid order token.");
  }

  const expected = signPayload(payload);
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);

  if (
    actualBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(actualBuffer, expectedBuffer)
  ) {
    throw new Error("Invalid order token signature.");
  }

  const decoded = JSON.parse(base64UrlDecode(payload)) as {
    version: string;
    order: TrustedPaymentOrder;
  };

  if (decoded.version !== TOKEN_VERSION) {
    throw new Error("Unsupported order token version.");
  }

  if (decoded.order.expiresAt && decoded.order.expiresAt < Date.now()) {
    throw new Error("This order link has expired.");
  }

  return normalizePaymentOrder({
    items: decoded.order.items.map((item) => ({
      slug: item.slug,
      quantity: item.quantity,
    })),
    customer: decoded.order.customer,
    externalReference: decoded.order.externalReference,
  });
}
