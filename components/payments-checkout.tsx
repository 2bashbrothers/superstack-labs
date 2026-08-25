"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BadgeCheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CreditCardIcon,
  MailIcon,
  MapPinIcon,
  PackageCheckIcon,
  ShoppingBagIcon,
  TruckIcon,
} from "lucide-react";

import {
  createPaymentOrderForCheckout,
  previewPaymentOrderDiscount,
  type OrderDetails,
} from "@/app/actions/stripe";
import type { TrustedPaymentOrder } from "@/lib/payment-orders";
import { AddressAutocomplete } from "@/components/address-autocomplete";
import { Checkout } from "@/components/checkout";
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

const australianStates = [
  "ACT",
  "NSW",
  "NT",
  "QLD",
  "SA",
  "TAS",
  "VIC",
  "WA",
];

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
  paymentComplete,
}: {
  order: TrustedPaymentOrder;
  orderToken: string;
  paymentComplete?: boolean;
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
  const [discountCode, setDiscountCode] = useState(order.discount?.code ?? "");
  const [appliedDiscount, setAppliedDiscount] = useState(order.discount);
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>(
    order.shipping.method,
  );
  const [activeOrderToken, setActiveOrderToken] = useState(orderToken);
  const [summaryOpen, setSummaryOpen] = useState(true);
  const [detailsSummaryOpen, setDetailsSummaryOpen] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [paymentOrderError, setPaymentOrderError] = useState("");
  const [discountError, setDiscountError] = useState("");
  const [confirmed, setConfirmed] = useState(paymentComplete ?? false);
  const [isCreatingPaymentOrder, startCreatingPaymentOrder] = useTransition();
  const [isApplyingDiscount, startApplyingDiscount] = useTransition();

  const totalQuantity = useMemo(
    () => order.items.reduce((sum, item) => sum + item.quantity, 0),
    [order.items],
  );
  const shipping = shippingOptions[shippingMethod];
  const total =
    order.subtotal - (appliedDiscount?.amount ?? 0) + shipping.amount;

  const checkoutDetails: OrderDetails = {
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
  };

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

    setPaymentOrderError("");
    startCreatingPaymentOrder(async () => {
      try {
        const paymentOrder = await createPaymentOrderForCheckout({
          items: order.items.map((item) => ({
            slug: item.slug,
            quantity: item.quantity,
          })),
          details: checkoutDetails,
          shippingMethod,
          discountCode,
          externalReference: order.externalReference,
        });
        setActiveOrderToken(paymentOrder.token);
        setAppliedDiscount(paymentOrder.order.discount);
        setDiscountCode(paymentOrder.order.discount?.code ?? discountCode);
        setConfirmed(true);
        setDetailsSummaryOpen(false);
      } catch (error) {
        setPaymentOrderError(
          error instanceof Error
            ? error.message
            : "Unable to create payment order.",
        );
      }
    });
  }

  function applyDiscount() {
    setDiscountError("");
    setPaymentOrderError("");

    if (!discountCode.trim()) {
      setAppliedDiscount(undefined);
      return;
    }

    startApplyingDiscount(async () => {
      try {
        const discount = await previewPaymentOrderDiscount({
          items: order.items.map((item) => ({
            slug: item.slug,
            quantity: item.quantity,
          })),
          shippingMethod,
          discountCode,
        });

        setAppliedDiscount(discount);
      } catch (error) {
        setAppliedDiscount(undefined);
        setDiscountError(
          error instanceof Error
            ? error.message
            : "Unable to apply discount code.",
        );
      }
    });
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
            <dt className="text-muted-foreground">{shipping.label}</dt>
            <dd className="tabular font-medium">
              {shipping.amount === 0 ? "Free" : formatCurrency(shipping.amount)}
            </dd>
          </div>
          {appliedDiscount ? (
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted-foreground">{appliedDiscount.label}</dt>
              <dd className="tabular font-medium text-primary">
                -{formatCurrency(appliedDiscount.amount)}
              </dd>
            </div>
          ) : null}
          {order.externalReference ? (
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted-foreground">Reference</dt>
              <dd className="max-w-48 truncate text-right font-medium">
                {order.externalReference}
              </dd>
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-4 border-t border-border pt-4 pb-4">
            <dt className="font-semibold">Total</dt>
            <dd className="tabular text-xl font-semibold">
              {formatCurrency(total)}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );

  if (paymentComplete) {
    const primaryItem = order.items[0];

    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-5 py-12 sm:px-8">
        <div className="mx-auto flex w-full max-w-2xl flex-col items-center text-center">
          <div className="relative flex size-40 items-center justify-center sm:size-48">
            {[
              "left-6 top-9 size-2",
              "left-16 top-2 size-1.5",
              "right-12 top-4 size-2",
              "right-5 top-20 size-1.5",
              "bottom-10 left-10 size-1.5",
              "bottom-5 right-20 size-2",
              "left-1 top-24 size-3",
              "right-0 bottom-14 size-3",
              "right-24 top-0 size-1.5",
              "left-24 bottom-0 size-1",
              "left-4 bottom-20 size-1",
              "right-16 bottom-3 size-1",
            ].map((className) => (
              <span
                key={className}
                className={`absolute rounded-full bg-emerald-500 ${className}`}
                aria-hidden
              />
            ))}
            <div className="absolute inset-8 rounded-full bg-emerald-100 blur-2xl" />
            <div className="relative flex size-24 items-center justify-center rounded-full bg-emerald-500 text-white sm:size-28">
              <PackageCheckIcon className="size-12 sm:size-14" />
            </div>
          </div>

          <h1 className="mt-8 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Thank you for ordering!
          </h1>
          <p className="mt-4 max-w-md text-sm leading-6 text-muted-foreground sm:text-base">
            Your payment has been received. We will email your order and tracking information shortly.
          </p>

          <div className="mt-7 w-full max-w-lg rounded-lg border border-emerald-400 bg-emerald-50/80 px-4 py-3">
            <div className="flex items-center justify-between gap-4 text-left">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-emerald-950">
                  {primaryItem?.compound ?? "Superstack analysis"}
                </p>
                <p className="mt-1 truncate text-xs text-emerald-800/75">
                  {totalQuantity} {totalQuantity === 1 ? "sample" : "samples"} ·{" "}
                  {shipping.label}
                </p>
              </div>
              <p className="tabular shrink-0 text-lg font-semibold text-emerald-950">
                {formatCurrency(total)}
              </p>
            </div>
          </div>

          <div className="mt-8 grid w-full max-w-lg gap-3 sm:grid-cols-2">
            <Button
              variant="outline"
              className="h-12 rounded-md border-emerald-400 bg-background px-5 font-semibold text-emerald-500 hover:bg-emerald-50"
              render={<Link href="https://pepwise.com.au/" />}
            >
              Go Home
            </Button>
            <Button
              className="h-12 rounded-md bg-emerald-500 px-5 font-semibold text-white hover:bg-emerald-600"
              render={<Link href="https://pepwise.com.au/products" />}
            >
              <ShoppingBagIcon data-icon="inline-start" />
              Continue shopping
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-emerald-600 px-5 py-2 sm:px-8 lg:px-12">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <Link
            href="https://pepwise.com.au/"
            className="text-base font-semibold tracking-tight text-white"
          >
            Checkout
          </Link>
          <Button
            className="h-9 px-4 text-white bg-white/05"
            render={<Link href="https://pepwise.com.au/products" />}
          >
            <ArrowLeftIcon data-icon="inline-start" />
            Back to shop
          </Button>
        </div>
      </header>

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(25rem,34rem)] ">
      <aside className="order-1 border-b border-border bg-white px-5 sm:px-8 lg:order-2 lg:border-b-0 lg:border-l lg:px-10 lg:py-12 md:h-[calc(100vh-54px)]">
        {orderSummary}
      </aside>

      <section className="order-2 px-5 py-8 sm:px-8 lg:order-1 lg:px-12 lg:py-12">
        <div className="mx-auto flex max-w-3xl flex-col gap-6">
          <header className="flex flex-col gap-3">
            <p className="label-technical">Secure checkout</p>
            {/* <h1 className="text-3xl font-semibold tracking-tight">Checkout</h1> */}
          </header>

          <FieldGroup className="gap-6 sm:gap-7">
            {!confirmed ? (
              <>
            <section className="space-y-3">
              <div className="space-y-1 text-left border-b border-border pb-3">
                <div className="flex items-center gap-3">
                  <MailIcon className="size-5 text-primary" />
                  <h2 className="font-semibold">Contact</h2>
                </div>
                <p className="text-sm text-muted-foreground">
                  We will use this email for payment and order updates.
                </p>
              </div>
              <Field data-invalid={!!errors.email || undefined}>
                <FieldLabel htmlFor="payment-email">Email</FieldLabel>
                <Input
                  id="payment-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="h-11 bg-white"
                  aria-invalid={!!errors.email || undefined}
                />
                <FieldError>{errors.email}</FieldError>
              </Field>
            </section>

            <section className="space-y-3">
              <div className="space-y-1 text-left border-b border-border pb-4">
                <div className="flex items-center gap-3">
                  <MapPinIcon className="size-5 text-primary" />
                  <h2 className="font-semibold">Delivery</h2>
                </div>
                <p className="text-sm text-muted-foreground">
                  Where should we deliver your order?
                </p>
              </div>

                <div className="space-y-3">
                  <Field>
                    <FieldLabel htmlFor="payment-country" className="text-xs font-semibold sm:text-sm">
                      Country
                    </FieldLabel>
                    <select
                      id="payment-country"
                      value={country}
                      onChange={(event) => setCountry(event.target.value)}
                      className="h-10 w-full rounded-lg border border-input bg-white px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:h-11 md:text-sm"
                    >
                      <option>Australia</option>
                    </select>
                  </Field>

                  <div className="grid grid-cols-2 gap-3">
                    <Field data-invalid={!!errors.firstName || undefined}>
                      <FieldLabel htmlFor="payment-first-name" className="text-xs font-semibold sm:text-sm">
                        First name
                      </FieldLabel>
                      <Input
                        id="payment-first-name"
                        value={firstName}
                        onChange={(event) => setFirstName(event.target.value)}
                        className="h-10 px-2 sm:h-11 sm:px-2.5 bg-white"
                        aria-invalid={!!errors.firstName || undefined}
                      />
                      <FieldError>{errors.firstName}</FieldError>
                    </Field>
                    <Field data-invalid={!!errors.lastName || undefined}>
                      <FieldLabel htmlFor="payment-last-name" className="text-xs font-semibold sm:text-sm">
                        Last name
                      </FieldLabel>
                      <Input
                        id="payment-last-name"
                        value={lastName}
                        onChange={(event) => setLastName(event.target.value)}
                        className="h-10 px-2 sm:h-11 sm:px-2.5 bg-white"
                        aria-invalid={!!errors.lastName || undefined}
                      />
                      <FieldError>{errors.lastName}</FieldError>
                    </Field>
                  </div>

                  <Field data-invalid={!!errors.address1 || undefined}>
                    <FieldLabel htmlFor="payment-address-1" className="text-xs font-semibold sm:text-sm">
                      Address
                    </FieldLabel>
                    <AddressAutocomplete
                      id="payment-address-1"
                      value={address1}
                      onChange={setAddress1}
                      onSelect={(selectedAddress) => {
                        setAddress1(selectedAddress.addressLine1);
                        setAddress2(selectedAddress.addressLine2);
                        setCity(selectedAddress.locality);
                        setState(selectedAddress.province);
                        setPostalCode(selectedAddress.postalCode);
                        setCountry(
                          selectedAddress.country.toUpperCase() === "AUSTRALIA"
                            ? "Australia"
                            : selectedAddress.country,
                        );
                      }}
                      className="h-10 sm:h-11 bg-white"
                      invalid={!!errors.address1}
                      disabled={paymentComplete}
                    />
                    <FieldError>{errors.address1}</FieldError>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="payment-address-2" className="text-xs font-semibold sm:text-sm">
                      Apartment, suite, etc.
                    </FieldLabel>
                    <Input
                      id="payment-address-2"
                      value={address2}
                      onChange={(event) => setAddress2(event.target.value)}
                      placeholder="Apt, suite, etc. (optional)"
                      className="h-10 sm:h-11 bg-white"
                    />
                  </Field>

                  <Field data-invalid={!!errors.city || undefined}>
                    <FieldLabel htmlFor="payment-city" className="text-xs font-semibold sm:text-sm">
                      City
                    </FieldLabel>
                    <Input
                      id="payment-city"
                      value={city}
                      onChange={(event) => setCity(event.target.value)}
                      className="h-10 px-2 sm:h-11 sm:px-2.5 bg-white"
                      aria-invalid={!!errors.city || undefined}
                    />
                    <FieldError>{errors.city}</FieldError>
                  </Field>

                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2 sm:gap-4">
                    
                    <Field data-invalid={!!errors.state || undefined}>
                      <FieldLabel htmlFor="payment-state" className="text-xs font-semibold sm:text-sm">
                        State / Province
                      </FieldLabel>
                      <select
                        id="payment-state"
                        value={state}
                        onChange={(event) => setState(event.target.value)}
                        className="h-10 w-full min-w-0 bg-white rounded-lg border border-input bg-transparent px-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:h-11 sm:px-2.5 md:text-sm"
                        aria-invalid={!!errors.state || undefined}
                      >
                        <option value="">Select</option>
                        {australianStates.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                      <FieldError>{errors.state}</FieldError>
                    </Field>
                    <Field data-invalid={!!errors.postalCode || undefined}>
                      <FieldLabel htmlFor="payment-postal-code" className="text-xs font-semibold sm:text-sm">
                        Postal code
                      </FieldLabel>
                      <Input
                        id="payment-postal-code"
                        value={postalCode}
                        onChange={(event) => setPostalCode(event.target.value)}
                        className="h-10 px-2 bg-white sm:h-11 sm:px-2.5"
                        aria-invalid={!!errors.postalCode || undefined}
                      />
                      <FieldError>{errors.postalCode}</FieldError>
                    </Field>
                  </div>

                  <Field data-invalid={!!errors.phone || undefined}>
                    <FieldLabel htmlFor="payment-phone" className="text-xs font-semibold sm:text-sm">
                      Phone
                    </FieldLabel>
                    <Input
                      id="payment-phone"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      className="h-10 sm:h-11 bg-white"
                      aria-invalid={!!errors.phone || undefined}
                    />
                    <FieldError>{errors.phone}</FieldError>
                  </Field>
                </div>
            </section>

            <section className="space-y-3">
              <div className="space-y-1 text-left border-b border-border pb-3">
                <h2 className="font-semibold">Discount code</h2>
                <p className="text-sm text-muted-foreground">
                  Add a code before continuing to payment.
                </p>
              </div>

              <Field>
                <FieldLabel htmlFor="payment-discount-code" className="text-xs font-semibold sm:text-sm">
                  Code
                </FieldLabel>
                <div className="flex gap-2">
                  <Input
                    id="payment-discount-code"
                    value={discountCode}
                    onChange={(event) => {
                      setDiscountCode(event.target.value);
                      setAppliedDiscount(undefined);
                      setConfirmed(false);
                      setActiveOrderToken(orderToken);
                      setPaymentOrderError("");
                      setDiscountError("");
                    }}
                    placeholder="SUPERSTACK10"
                    className="h-10 uppercase sm:h-11 bg-white"
                    disabled={paymentComplete}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={applyDiscount}
                    disabled={paymentComplete || isApplyingDiscount}
                    className="h-10 shrink-0 px-4 sm:h-11 bg-white"
                  >
                    {isApplyingDiscount ? "Applying" : "Apply"}
                  </Button>
                </div>
                <FieldError>{discountError}</FieldError>
              </Field>
            </section>

            <section className="space-y-4">
              <div className="space-y-1 text-left">
                <div className="flex items-center gap-3">
                  <TruckIcon className="size-5 text-primary" />
                  <h2 className="font-semibold">Shipping method</h2>
                </div>
                <p className="text-sm text-muted-foreground">
                  Choose how you would like to receive your order.
                </p>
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
                        setActiveOrderToken(orderToken);
                        setPaymentOrderError("");
                      }}
                      disabled={paymentComplete}
                      className={`flex w-full items-center justify-between gap-4 bg-white rounded-lg border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-70 ${
                        selected
                          ? "border-emerald-500 bg-primary/5 ring-1 ring-emerald-500"
                          : "border-border bg-white hover:border-primary/50"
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
              </>
            ) : (
              <section className="rounded-lg border border-border bg-white">
                <button
                  type="button"
                  onClick={() => setDetailsSummaryOpen((value) => !value)}
                  className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left"
                  aria-expanded={detailsSummaryOpen}
                >
                  <span className="inline-flex min-w-0 items-center gap-3">
                    {detailsSummaryOpen ? (
                      <ChevronUpIcon className="size-4 shrink-0 text-primary" />
                    ) : (
                      <ChevronDownIcon className="size-4 shrink-0 text-primary" />
                    )}
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">
                        Contact and delivery
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {email} - {shipping.label}
                      </span>
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-semibold text-primary">
                    {detailsSummaryOpen ? "Hide" : "Show"}
                  </span>
                </button>

                {detailsSummaryOpen ? (
                  <div className="grid gap-4 border-t border-border px-4 py-4 text-sm sm:grid-cols-2">
                    <div>
                      <h3 className="font-medium">Contact</h3>
                      <p className="mt-1 text-muted-foreground">{email}</p>
                      <p className="mt-1 text-muted-foreground">{phone}</p>
                    </div>
                    <div>
                      <h3 className="font-medium">Delivery</h3>
                      <p className="mt-1 text-muted-foreground">
                        {firstName} {lastName}
                      </p>
                      <p className="mt-1 text-muted-foreground">
                        {[address1, address2, city, state, postalCode, country]
                          .filter(Boolean)
                          .join(", ")}
                      </p>
                      <p className="mt-1 text-muted-foreground">
                        {shipping.label}
                        {appliedDiscount ? ` - ${appliedDiscount.label}` : ""}
                      </p>
                    </div>
                    <div className="sm:col-span-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setConfirmed(false);
                          setDetailsSummaryOpen(true);
                          setActiveOrderToken(orderToken);
                          setPaymentOrderError("");
                        }}
                        className="h-10 bg-white"
                      >
                        Edit contact and delivery
                      </Button>
                    </div>
                  </div>
                ) : null}
              </section>
            )}

            <section className="space-y-4">
              <div className="space-y-1 text-left">
                <div className="flex items-center gap-3">
                  <CreditCardIcon className="size-5 text-primary" />
                  <h2 className="font-semibold">Payment</h2>
                </div>
                <p className="text-sm text-muted-foreground">
                  All transactions are secure and encrypted.
                </p>
              </div>

              {!confirmed ? (
                <>
                  <Button
                    onClick={startPayment}
                    disabled={isCreatingPaymentOrder}
                    className="h-12 w-full text-[15px] bg-emerald-500 hover:bg-emerald-600"
                  >
                    {isCreatingPaymentOrder
                      ? "Preparing payment"
                      : "Continue to payment"}
                    <ArrowRightIcon data-icon="inline-end" />
                  </Button>
                  {paymentOrderError ? (
                    <p className="text-sm text-destructive">
                      {paymentOrderError}
                    </p>
                  ) : null}
                </>
              ) : (
                <div className="relative z-20 rounded-lg border border-emerald-500 bg-background ring-1 ring-emerald-500">
                  <div className="flex items-center gap-3 border-b border-border bg-secondary/50 px-4 py-3">
                    <BadgeCheckIcon className="size-5 text-primary" />
                    <div>
                      <h3 className="font-medium">Payment details</h3>
                      <p className="text-xs text-muted-foreground">
                        Enter your details using Stripe secure payment fields.
                      </p>
                    </div>
                  </div>
                  <div className="min-w-0 p-3 sm:p-5">
                    <Checkout
                      key={activeOrderToken}
                      amountLabel={`${formatCurrency(total)} AUD`}
                      details={checkoutDetails}
                      orderToken={activeOrderToken}
                      paymentComplete={paymentComplete}
                    />
                  </div>
                </div>
              )}
            </section>
          </FieldGroup>
        </div>
      </section>
      </div>
    </div>
  );
}
