"use client";

import { useMemo, useState } from "react";
import {
  ArrowRightIcon,
  BadgeCheckIcon,
  CreditCardIcon,
  LockKeyholeIcon,
} from "lucide-react";

import type { CheckoutInput } from "@/app/actions/stripe";
import type { TrustedPaymentOrder } from "@/lib/payment-orders";
import { Checkout } from "@/components/checkout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type Errors = Partial<Record<"name" | "email", string>>;

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: "AUD",
    maximumFractionDigits: 0,
  }).format(value);
}

export function PaymentsCheckout({
  order,
  orderToken,
}: {
  order: TrustedPaymentOrder;
  orderToken?: string;
}) {
  const [name, setName] = useState(order.customer.name);
  const [email, setEmail] = useState(order.customer.email);
  const [matrix, setMatrix] = useState(order.customer.matrix);
  const [batch, setBatch] = useState(order.customer.batch);
  const [notes, setNotes] = useState(order.customer.notes);
  const [errors, setErrors] = useState<Errors>({});
  const [confirmed, setConfirmed] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState("");

  const totalQuantity = useMemo(
    () => order.items.reduce((sum, item) => sum + item.quantity, 0),
    [order.items],
  );

  const checkoutOrder: CheckoutInput | null =
    confirmed && idempotencyKey
      ? {
          items: order.items.map((item) => ({
            slug: item.slug,
            quantity: item.quantity,
          })),
          details: { name, email, matrix, batch, notes },
          externalReference: order.externalReference,
          orderToken,
          idempotencyKey,
        }
      : null;

  function startPayment() {
    const next: Errors = {};
    if (!name.trim()) next.name = "Enter the payer or contact name.";
    if (!email.trim()) next.email = "Enter the receipt email.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = "Enter a valid email address.";
    }

    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setIdempotencyKey(crypto.randomUUID());
    setConfirmed(true);
  }

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-[minmax(0,1fr)_minmax(25rem,34rem)]">
      <section className="px-5 py-8 sm:px-8 lg:px-12 lg:py-12">
        <div className="mx-auto flex max-w-3xl flex-col gap-8">
          <header className="flex flex-col gap-4 border-b border-border pb-8">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <CreditCardIcon className="size-5" />
              </div>
              <div>
                <p className="label-technical">Secure payment</p>
                <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                  Review and pay
                </h1>
              </div>
            </div>
            <p className="max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
              Confirm the order details before completing payment. Product
              prices are matched against the Superstack server catalog at
              checkout.
            </p>
          </header>

          {!confirmed ? (
            <FieldGroup>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field data-invalid={!!errors.name || undefined}>
                  <FieldLabel htmlFor="payment-name">Contact name</FieldLabel>
                  <Input
                    id="payment-name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    className="h-11"
                    aria-invalid={!!errors.name || undefined}
                  />
                  <FieldError>{errors.name}</FieldError>
                </Field>
                <Field data-invalid={!!errors.email || undefined}>
                  <FieldLabel htmlFor="payment-email">Receipt email</FieldLabel>
                  <Input
                    id="payment-email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="h-11"
                    aria-invalid={!!errors.email || undefined}
                  />
                  <FieldError>{errors.email}</FieldError>
                </Field>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="payment-matrix">Sample matrix</FieldLabel>
                  <Input
                    id="payment-matrix"
                    value={matrix}
                    onChange={(event) => setMatrix(event.target.value)}
                    placeholder="Optional"
                    className="h-11"
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="payment-batch">
                    Batch or reference
                  </FieldLabel>
                  <Input
                    id="payment-batch"
                    value={batch}
                    onChange={(event) => setBatch(event.target.value)}
                    placeholder="Optional"
                    className="h-11"
                  />
                </Field>
              </div>

              <Field>
                <FieldLabel htmlFor="payment-notes">Order notes</FieldLabel>
                <Textarea
                  id="payment-notes"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  rows={4}
                  placeholder="Optional handling notes"
                />
                <FieldDescription>
                  These details are passed to the payment record for order
                  reconciliation.
                </FieldDescription>
              </Field>

              <div className="flex flex-col gap-3 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <LockKeyholeIcon className="size-4" />
                  <span>Payment details are handled by Stripe.</span>
                </div>
                <Button onClick={startPayment} className="h-12 px-6 text-[15px]">
                  Continue to payment
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
              </div>
            </FieldGroup>
          ) : checkoutOrder ? (
            <div className="overflow-hidden rounded-lg border border-border bg-card">
              <div className="flex items-center gap-3 border-b border-border bg-secondary/50 px-5 py-4">
                <BadgeCheckIcon className="size-5 text-primary" />
                <div>
                  <h2 className="font-medium">Payment details</h2>
                  <p className="text-xs text-muted-foreground">
                    Complete payment without leaving this page.
                  </p>
                </div>
              </div>
              <div className="p-3 sm:p-5">
                <Checkout order={checkoutOrder} />
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <aside className="border-t border-border bg-secondary/35 px-5 py-8 sm:px-8 lg:border-l lg:border-t-0 lg:px-10 lg:py-12">
        <div className="mx-auto max-w-3xl lg:sticky lg:top-8">
          <div className="flex items-start justify-between gap-5">
            <div>
              <p className="label-technical">Order summary</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                {formatCurrency(order.subtotal)}
              </h2>
            </div>
            <Badge variant="outline" className="bg-background font-mono">
              AUD
            </Badge>
          </div>

          <div className="mt-8 divide-y divide-border rounded-lg border border-border bg-background">
            {order.items.map((item) => (
              <div key={item.slug} className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="font-medium">{item.compound}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {item.method}
                    </p>
                  </div>
                  <p className="tabular shrink-0 font-medium">
                    {formatCurrency(item.lineTotal)}
                  </p>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-muted-foreground">Unit price</dt>
                    <dd className="tabular mt-1 font-medium">
                      {formatCurrency(item.unitAmount)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Quantity</dt>
                    <dd className="tabular mt-1 font-medium">
                      {item.quantity}
                    </dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>

          <dl className="mt-6 space-y-4 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted-foreground">Samples</dt>
              <dd className="tabular font-medium">{totalQuantity}</dd>
            </div>
            {order.externalReference ? (
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted-foreground">Reference</dt>
                <dd className="max-w-48 truncate text-right font-medium">
                  {order.externalReference}
                </dd>
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-4 border-t border-border pt-4">
              <dt className="font-medium">Total due</dt>
              <dd className="tabular text-xl font-semibold">
                {formatCurrency(order.subtotal)}
              </dd>
            </div>
          </dl>
        </div>
      </aside>
    </div>
  );
}
