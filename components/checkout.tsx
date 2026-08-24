"use client";

import { useCallback } from "react";
import {
  EmbeddedCheckout,
  EmbeddedCheckoutProvider,
} from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";

import {
  startCheckoutSession,
  type CheckoutInput,
} from "@/app/actions/stripe";

const stripePromise = loadStripe(
  process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY as string,
);

export function Checkout({ order }: { order: CheckoutInput }) {

  

  const fetchClientSecret = useCallback(
    () => {
      // console.log('JSON ORDER: ', JSON.stringify(order, null, 2));
      return startCheckoutSession(order);
    },
    [order],
  );

  // return (
  //   <div
  //     id="checkout"
  //     className="relative z-20 min-h-[24rem] w-full min-w-0 touch-manipulation overflow-visible [&_iframe]:relative [&_iframe]:z-20 [&_iframe]:block [&_iframe]:w-full [&_iframe]:max-w-full"
  //   >
  //     <EmbeddedCheckoutProvider
  //       stripe={stripePromise}
  //       options={{ fetchClientSecret }}
  //     >
  //       <EmbeddedCheckout />
  //     </EmbeddedCheckoutProvider>
  //   </div>
  // );

  return (
    <div className="w-full">
      <EmbeddedCheckoutProvider
        stripe={stripePromise}
        options={{ fetchClientSecret }}
      >
        <EmbeddedCheckout />
      </EmbeddedCheckoutProvider>
    </div>
  );
}
