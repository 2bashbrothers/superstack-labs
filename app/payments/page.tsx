import type { Metadata } from "next";
import { AlertTriangleIcon } from "lucide-react";

import {
  createPaymentOrderToken,
  normalizePaymentOrder,
  parseOrderItemsParam,
  verifyPaymentOrderToken,
} from "@/lib/payment-orders";
import { PaymentsCheckout } from "@/components/payments-checkout";

export const metadata: Metadata = {
  title: "Payments",
  description:
    "Review your Superstack Analytical order and complete secure embedded Stripe payment.",
};

type PaymentsSearchParams = {
  order?: string;
  items?: string;
  compound?: string;
  quantity?: string;
  name?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  country?: string;
  address1?: string;
  address2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  phone?: string;
  shipping?: "free" | "express";
  discount?: string;
  discountCode?: string;
  ref?: string;
  payment?: string;
};

function buildOrderFromQuery(searchParams: PaymentsSearchParams) {
  const items =
    parseOrderItemsParam(searchParams.items).length > 0
      ? parseOrderItemsParam(searchParams.items)
      : searchParams.compound
        ? [
            {
              slug: searchParams.compound,
              quantity: Number(searchParams.quantity ?? 1),
            },
          ]
        : [];

  return normalizePaymentOrder({
    items,
    customer: {
      name: searchParams.name,
      email: searchParams.email,
      firstName: searchParams.firstName,
      lastName: searchParams.lastName,
      country: searchParams.country,
      address1: searchParams.address1,
      address2: searchParams.address2,
      city: searchParams.city,
      state: searchParams.state,
      postalCode: searchParams.postalCode,
      phone: searchParams.phone,
    },
    shipping: { method: searchParams.shipping },
    discountCode: searchParams.discountCode ?? searchParams.discount,
    externalReference: searchParams.ref,
  });
}

function loadPaymentPageState(params: PaymentsSearchParams) {
  return params.order
    ? {
        order: verifyPaymentOrderToken(params.order),
        token: params.order,
      }
    : createPaymentOrderToken(buildOrderFromQuery(params));
}

export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<PaymentsSearchParams>;
}) {
  const params = await searchParams;
  let pageState: ReturnType<typeof loadPaymentPageState>;

  try {
    pageState = loadPaymentPageState(params);
  } catch (error) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-white px-5 py-12">
        <div className="w-full max-w-lg rounded-lg border border-border bg-card p-6 shadow-sm">
          <div className="flex size-11 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
            <AlertTriangleIcon className="size-5" />
          </div>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight">
            We could not load this payment order
          </h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            {error instanceof Error
              ? error.message
              : "The payment link is missing order details or has expired."}
          </p>
          <p className="mt-5 rounded-lg bg-secondary/60 p-4 text-xs leading-5 text-muted-foreground">
            Send orders with a signed payment token from
            <span className="font-mono text-foreground">
              {" "}
              POST /api/payment-orders
            </span>
            , or pass catalog identifiers only, for example
            <span className="font-mono text-foreground">
              {" "}
              /payments?items=semaglutide:1
            </span>
            .
          </p>
        </div>
      </main>
    );
  }

  return (
    <PaymentsCheckout
      order={pageState.order}
      orderToken={pageState.token}
      paymentComplete={params.payment === "complete"}
    />
  );
}
