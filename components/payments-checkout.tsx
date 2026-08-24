"use client";

import { useMemo, useState } from "react";
import {
  ArrowRightIcon,
  BadgeCheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CreditCardIcon,
  MailIcon,
  MapPinIcon,
  TruckIcon,
} from "lucide-react";

import type { CheckoutInput } from "@/app/actions/stripe";
import type { TrustedPaymentOrder } from "@/lib/payment-orders";
import { Checkout } from "@/components/checkout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";

type ShippingMethod = "free" | "express";

type Errors = Partial<
  Record<
    | "email"
    | "firstName"
    | "lastName"
    | "address1"
    | "city"
    | "state"
    | "postalCode"
    | "phone",
    string
  >
>;

const shippingOptions: Record<
  ShippingMethod,
  { label: string; description: string; amount: number }
> = {
  free: {
    label: "Free shipping",
    description: "2-4 business days",
    amount: 0,
  },
  express: {
    label: "Express shipping",
    description: "Overnight shipping using Australia Post",
    amount: 10,
  },
};

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: "AUD",
    maximumFractionDigits: 0,
  }).format(value);
}

function splitName(value: string) {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] ?? "",
    lastName: parts.slice(1).join(" "),
  };
}

export function PaymentsCheckout({
  order,
  orderToken,
}: {
  order: TrustedPaymentOrder;
  orderToken?: string;
}) {
  const fallbackName = splitName(order.customer.name);
  const [email, setEmail] = useState(order.customer.email);
  const [firstName, setFirstName] = useState(
    order.customer.firstName || fallbackName.firstName,
  );
  const [lastName, setLastName] = useState(
    order.customer.lastName || fallbackName.lastName,
  );
  const [country, setCountry] = useState(order.customer.country || "Australia");
  const [address1, setAddress1] = useState(order.customer.address1);
  const [address2, setAddress2] = useState(order.customer.address2);
  const [city, setCity] = useState(order.customer.city);
  const [state, setState] = useState(order.customer.state);
  const [postalCode, setPostalCode] = useState(order.customer.postalCode);
  const [phone, setPhone] = useState(order.customer.phone);
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>(
    order.shipping.method,
  );
  const [summaryOpen, setSummaryOpen] = useState(true);
  const [errors, setErrors] = useState<Errors>({});
  const [confirmed, setConfirmed] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState("");

  const totalQuantity = useMemo(
    () => order.items.reduce((sum, item) => sum + item.quantity, 0),
    [order.items],
  );
  const shipping = shippingOptions[shippingMethod];
  const total = order.subtotal + shipping.amount;

  const checkoutOrder: CheckoutInput | null =
    confirmed && idempotencyKey
      ? {
          items: order.items.map((item) => ({
            slug: item.slug,
            quantity: item.quantity,
          })),
          details: {
            email,
            firstName,
            lastName,
            country,
            address1,
            address2,
            city,
            state,
            postalCode,
            phone,
            shippingMethod,
          },
          externalReference: order.externalReference,
          orderToken,
          idempotencyKey,
        }
      : null;

  function startPayment() {
    const next: Errors = {};
    if (!email.trim()) next.email = "Enter the receipt email.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = "Enter a valid email address.";
    }
    if (!firstName.trim()) next.firstName = "Enter a first name.";
    if (!lastName.trim()) next.lastName = "Enter a last name.";
    if (!address1.trim()) next.address1 = "Enter a delivery address.";
    if (!city.trim()) next.city = "Enter a city.";
    if (!state.trim()) next.state = "Enter a state or province.";
    if (!postalCode.trim()) next.postalCode = "Enter a postal code.";
    if (!phone.trim()) next.phone = "Enter a phone number.";

    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setIdempotencyKey(crypto.randomUUID());
    setConfirmed(true);
  }

  const orderSummary = (
    <div className="mx-auto max-w-3xl lg:sticky lg:top-8">
      <button
        type="button"
        onClick={() => setSummaryOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-4 py-5 text-left lg:hidden"
        aria-expanded={summaryOpen}
      >
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
          {summaryOpen ? (
            <ChevronUpIcon className="size-4" />
          ) : (
            <ChevronDownIcon className="size-4" />
          )}
          {summaryOpen ? "Hide order summary" : "Show order summary"}
        </span>
        <span className="tabular text-lg font-semibold">
          {formatCurrency(total)}
        </span>
      </button>

      <div className={summaryOpen ? "block" : "hidden lg:block"}>
        <h2 className="hidden text-lg font-semibold tracking-tight lg:block">
          Order summary
        </h2>
        <div className="space-y-5 lg:mt-7">
          {order.items.map((item) => (
            <div key={item.slug} className="flex items-start justify-between gap-4">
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
          ))}
        </div>

        <dl className="mt-6 space-y-3 border-t border-border pt-5 text-sm">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">
              Subtotal - {totalQuantity} {totalQuantity === 1 ? "item" : "items"}
            </dt>
            <dd className="tabular font-medium">{formatCurrency(order.subtotal)}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">Shipping</dt>
            <dd className="tabular font-medium">
              {shipping.amount === 0 ? "Free" : formatCurrency(shipping.amount)}
            </dd>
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
            <dt className="font-semibold">Total</dt>
            <dd className="tabular text-xl font-semibold">
              {formatCurrency(total)}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(25rem,34rem)]">
      <aside className="order-1 border-b border-border bg-secondary/35 px-5 sm:px-8 lg:order-2 lg:border-b-0 lg:border-l lg:px-10 lg:py-12">
        {orderSummary}
      </aside>

      <section className="order-2 px-5 py-8 sm:px-8 lg:order-1 lg:px-12 lg:py-12">
        <div className="mx-auto flex max-w-3xl flex-col gap-9">
          <header className="flex flex-col gap-3">
            <p className="label-technical">Secure checkout</p>
            <h1 className="text-3xl font-semibold tracking-tight">Checkout</h1>
          </header>

          <FieldGroup>
            <section className="space-y-4">
              <div className="flex items-start gap-3">
                <MailIcon className="mt-1 size-5 text-primary" />
                <div>
                  <h2 className="font-semibold">Contact</h2>
                  <p className="text-sm text-muted-foreground">
                    We will use this email for payment and order updates.
                  </p>
                </div>
              </div>
              <Field data-invalid={!!errors.email || undefined}>
                <FieldLabel htmlFor="payment-email">Email</FieldLabel>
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
            </section>

            <section className="space-y-4">
              <div className="flex items-start gap-3">
                <MapPinIcon className="mt-1 size-5 text-primary" />
                <div>
                  <h2 className="font-semibold">Delivery</h2>
                  <p className="text-sm text-muted-foreground">
                    Where should we deliver your order?
                  </p>
                </div>
              </div>

              <Field>
                <FieldLabel htmlFor="payment-country">Country</FieldLabel>
                <select
                  id="payment-country"
                  value={country}
                  onChange={(event) => setCountry(event.target.value)}
                  className="h-11 w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
                >
                  <option>Australia</option>
                </select>
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={!!errors.firstName || undefined}>
                  <FieldLabel htmlFor="payment-first-name">First name</FieldLabel>
                  <Input
                    id="payment-first-name"
                    value={firstName}
                    onChange={(event) => setFirstName(event.target.value)}
                    className="h-11"
                    aria-invalid={!!errors.firstName || undefined}
                  />
                  <FieldError>{errors.firstName}</FieldError>
                </Field>
                <Field data-invalid={!!errors.lastName || undefined}>
                  <FieldLabel htmlFor="payment-last-name">Last name</FieldLabel>
                  <Input
                    id="payment-last-name"
                    value={lastName}
                    onChange={(event) => setLastName(event.target.value)}
                    className="h-11"
                    aria-invalid={!!errors.lastName || undefined}
                  />
                  <FieldError>{errors.lastName}</FieldError>
                </Field>
              </div>

              <Field data-invalid={!!errors.address1 || undefined}>
                <FieldLabel htmlFor="payment-address-1">Address</FieldLabel>
                <Input
                  id="payment-address-1"
                  value={address1}
                  onChange={(event) => setAddress1(event.target.value)}
                  className="h-11"
                  aria-invalid={!!errors.address1 || undefined}
                />
                <FieldError>{errors.address1}</FieldError>
              </Field>
              <Field>
                <FieldLabel htmlFor="payment-address-2">
                  Apartment, suite, etc.
                </FieldLabel>
                <Input
                  id="payment-address-2"
                  value={address2}
                  onChange={(event) => setAddress2(event.target.value)}
                  placeholder="Optional"
                  className="h-11"
                />
              </Field>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Field data-invalid={!!errors.city || undefined}>
                  <FieldLabel htmlFor="payment-city">City</FieldLabel>
                  <Input
                    id="payment-city"
                    value={city}
                    onChange={(event) => setCity(event.target.value)}
                    className="h-11"
                    aria-invalid={!!errors.city || undefined}
                  />
                  <FieldError>{errors.city}</FieldError>
                </Field>
                <Field data-invalid={!!errors.state || undefined}>
                  <FieldLabel htmlFor="payment-state">State / Province</FieldLabel>
                  <Input
                    id="payment-state"
                    value={state}
                    onChange={(event) => setState(event.target.value)}
                    className="h-11"
                    aria-invalid={!!errors.state || undefined}
                  />
                  <FieldError>{errors.state}</FieldError>
                </Field>
                <Field data-invalid={!!errors.postalCode || undefined}>
                  <FieldLabel htmlFor="payment-postal-code">Postal code</FieldLabel>
                  <Input
                    id="payment-postal-code"
                    value={postalCode}
                    onChange={(event) => setPostalCode(event.target.value)}
                    className="h-11"
                    aria-invalid={!!errors.postalCode || undefined}
                  />
                  <FieldError>{errors.postalCode}</FieldError>
                </Field>
              </div>

              <Field data-invalid={!!errors.phone || undefined}>
                <FieldLabel htmlFor="payment-phone">Phone</FieldLabel>
                <Input
                  id="payment-phone"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  className="h-11"
                  aria-invalid={!!errors.phone || undefined}
                />
                <FieldError>{errors.phone}</FieldError>
              </Field>
            </section>

            <section className="space-y-4">
              <div className="flex items-start gap-3">
                <TruckIcon className="mt-1 size-5 text-primary" />
                <div>
                  <h2 className="font-semibold">Shipping method</h2>
                  <p className="text-sm text-muted-foreground">
                    Choose how you would like to receive your order.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {(Object.keys(shippingOptions) as ShippingMethod[]).map((method) => {
                  const option = shippingOptions[method];
                  const selected = shippingMethod === method;

                  return (
                    <button
                      key={method}
                      type="button"
                      onClick={() => {
                        setShippingMethod(method);
                        setConfirmed(false);
                        setIdempotencyKey("");
                      }}
                      className={`flex w-full items-center justify-between gap-4 rounded-lg border p-4 text-left transition-colors ${
                        selected
                          ? "border-primary bg-primary/5 ring-1 ring-primary"
                          : "border-border bg-background hover:border-primary/50"
                      }`}
                      aria-pressed={selected}
                    >
                      <span className="flex items-center gap-3">
                        <span
                          className={`flex size-5 items-center justify-center rounded-full border ${
                            selected
                              ? "border-primary bg-primary"
                              : "border-input bg-background"
                          }`}
                        >
                          <span
                            className={`size-2 rounded-full bg-primary-foreground ${
                              selected ? "block" : "hidden"
                            }`}
                          />
                        </span>
                        <span>
                          <span className="block text-sm font-semibold uppercase">
                            {option.label}
                          </span>
                          <span className="mt-1 block text-xs text-muted-foreground">
                            {option.description}
                          </span>
                        </span>
                      </span>
                      <span className="tabular shrink-0 font-semibold">
                        {option.amount === 0 ? "Free" : formatCurrency(option.amount)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-4">
              <div className="flex items-start gap-3">
                <CreditCardIcon className="mt-1 size-5 text-primary" />
                <div>
                  <h2 className="font-semibold">Payment</h2>
                  <p className="text-sm text-muted-foreground">
                    All transactions are secure and encrypted.
                  </p>
                </div>
              </div>

              {!confirmed ? (
                <Button onClick={startPayment} className="h-12 w-full text-[15px]">
                  Continue to payment
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
              ) : checkoutOrder ? (
                <div className="relative z-20 rounded-lg border border-primary bg-background">
                  <div className="flex items-center gap-3 border-b border-border bg-secondary/50 px-4 py-3">
                    <BadgeCheckIcon className="size-5 text-primary" />
                    <div>
                      <h3 className="font-medium">Card payments</h3>
                      <p className="text-xs text-muted-foreground">
                        Accept credit and debit card payments.
                      </p>
                    </div>
                  </div>
                  <div className="min-w-0 p-3 sm:p-5">
                    <Checkout order={checkoutOrder} />
                  </div>
                </div>
              ) : null}
            </section>
          </FieldGroup>
        </div>
      </section>
    </div>
  );
}
