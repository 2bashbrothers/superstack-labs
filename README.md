This is a Next.js headless Shopify storefront with a custom payment-order checkout flow.

## Getting Started

First, run the development server:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Stripe Payment Element

The public checkout identifier is the signed payment-order token returned by:

```bash
POST /api/payment-orders
```

The payment page continues to open as:

```text
/payments?order={paymentOrderToken}
```

The backend verifies the token, creates or reuses a Stripe PaymentIntent using the server-side payment-order amount, and returns only the PaymentIntent client secret to the browser.

Required environment variables:

```env
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
PAYMENT_ORDER_SIGNING_SECRET=
SHOPIFY_SHOP_DOMAIN=
SHOPIFY_ADMIN_ACCESS_TOKEN=
SHOPIFY_ADMIN_API_VERSION=
EXPERIAN_AUTH_TOKEN=
```

For local webhook testing:

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

Copy the generated `whsec_...` value into `STRIPE_WEBHOOK_SECRET`.

## Discounts

Discount codes are validated server-side before the payment-order token is
signed. The current built-in code is:

```text
SUPERSTACK10
```

It applies 10% off the order subtotal. The discount is stored in the signed
payment order, copied to Stripe PaymentIntent metadata, and included on the
Shopify order payload.

For true one-time or once-per-customer discounts, use durable storage with a
unique claim boundary, for example:

```text
discount_claims(discount_code, normalized_email_hash)
UNIQUE(discount_code, normalized_email_hash)
```

Reserve the claim before creating the PaymentIntent, mark it redeemed from the
`payment_intent.succeeded` webhook, and release or expire abandoned pending
claims. The current implementation also performs a best-effort Stripe metadata
search for previously succeeded PaymentIntents with the same discount code and
hashed email.

## Address Lookup

Australian address autocomplete is proxied through:

```text
GET /api/address/search?query=310%20Hay%20Street
GET /api/address/format?formatUrl={experianFormatUrl}
```

Set `EXPERIAN_AUTH_TOKEN` to the Experian `auth-token` value. The browser never
receives this token.
