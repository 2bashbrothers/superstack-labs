"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type FormEvent,
} from "react";
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { AlertCircleIcon, CheckCircle2Icon, Loader2Icon } from "lucide-react";

import {
  getPaymentOrderPaymentState,
  preparePaymentOrderPayment,
  type OrderDetails,
} from "@/app/actions/stripe";
import { Button } from "@/components/ui/button";

const stripePromise = loadStripe(
  process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY as string,
);

function PaymentElementForm({
  amountLabel,
  orderToken,
}: {
  amountLabel: string;
  orderToken: string;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!stripe || !elements || isSubmitting) return;

    setIsSubmitting(true);
    setMessage("");

    const returnUrl = new URL(window.location.href);
    returnUrl.searchParams.set("order", orderToken);
    returnUrl.searchParams.set("payment", "complete");

    const { error } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: returnUrl.toString(),
      },
      redirect: "if_required",
    });

    if (error) {
      setMessage(error.message ?? "Payment could not be confirmed.");
      setIsSubmitting(false);
      return;
    }

    await getPaymentOrderPaymentState(orderToken);
    window.location.assign(returnUrl.toString());
  }

  return (
    <form onSubmit={submitPayment} className="space-y-5">
      <PaymentElement />
      {message ? (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
          <p>{message}</p>
        </div>
      ) : null}
      <Button
        type="submit"
        disabled={!stripe || !elements || isSubmitting}
        className="h-12 w-full font-semibold bg-emerald-600 text-[15px] text-white hover:bg-emerald-600"
      >
        {isSubmitting ? (
          <>
            <Loader2Icon className="animate-spin" data-icon="inline-start" />
            Processing
          </>
        ) : (
          `Pay ${amountLabel}`
        )}
      </Button>
    </form>
  );
}

export function Checkout({
  amountLabel,
  details,
  orderToken,
  paymentComplete,
}: {
  amountLabel: string;
  details: OrderDetails;
  orderToken: string;
  paymentComplete?: boolean;
}) {
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const preparedRef = useRef(false);

  const options = useMemo(
    () =>
      clientSecret
        ? {
            clientSecret,
            appearance: {
              theme: "stripe" as const,
              variables: {
                borderRadius: "8px",
                colorPrimary: "hsl(130, 100%, 18%)",
                fontFamily:
                  "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
              },
            },
          }
        : undefined,
    [clientSecret],
  );

  const preparePayment = useCallback(({ clearError = true } = {}) => {
    if (clearError) {
      setError("");
    }
    startTransition(async () => {
      try {
        const result = paymentComplete
          ? await getPaymentOrderPaymentState(orderToken)
          : await preparePaymentOrderPayment({ orderToken, details });

        setStatus(result.status);
        setClientSecret(result.clientSecret);
      } catch (caught) {
        setError(
          caught instanceof Error
            ? caught.message
            : "Unable to prepare payment.",
        );
      }
    });
  }, [details, orderToken, paymentComplete]);

  useEffect(() => {
    if (paymentComplete || clientSecret || preparedRef.current) return;

    preparedRef.current = true;
    preparePayment({ clearError: false });
  }, [clientSecret, paymentComplete, preparePayment]);

  if (paymentComplete) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-lg border border-primary/30 bg-primary/5 p-4 text-sm">
          <CheckCircle2Icon className="mt-0.5 size-5 shrink-0 text-primary" />
          <div>
            <h3 className="font-medium">Payment confirmed</h3>
            <p className="mt-1 text-muted-foreground">
              We are finalising your order. This page uses your payment order
              token to check the latest status.
            </p>
          </div>
        </div>
        <Button
          type="button"
          onClick={() => preparePayment()}
          disabled={isPending}
          className="h-11 w-full"
        >
          {isPending ? "Checking status" : "Check order status"}
        </Button>
        {status ? (
          <p className="text-sm text-muted-foreground">
            Current payment status:{" "}
            <span className="font-medium text-foreground">{status}</span>
          </p>
        ) : null}
      </div>
    );
  }

  if (!clientSecret) {
    return (
      <div className="space-y-4">
        {isPending || !error ? (
          <div className="flex items-center justify-center gap-2 rounded-lg border border-border bg-secondary/40 p-4 text-sm text-muted-foreground">
            <Loader2Icon className="size-4 animate-spin" />
            Preparing secure payment fields
          </div>
        ) : null}
        {status === "succeeded" ? (
          <p className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm text-primary">
            This payment order has already been paid.
          </p>
        ) : null}
        {error ? (
          <>
            <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
              <p>{error}</p>
            </div>
            <Button
              type="button"
              onClick={() => preparePayment()}
              disabled={isPending}
              className="h-11 w-full"
            >
              Retry payment fields
            </Button>
          </>
        ) : null}
      </div>
    );
  }

  return (
    <div className="w-full">
      {options ? (
        <Elements stripe={stripePromise} options={options}>
          <PaymentElementForm amountLabel={amountLabel} orderToken={orderToken} />
        </Elements>
      ) : null}
    </div>
  );
}
