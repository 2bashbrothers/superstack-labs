import { createPaymentOrderToken } from "@/lib/payment-orders";

export async function POST(request: Request) {
  const configuredApiKey = process.env.PAYMENT_ORDER_API_KEY;

  if (configuredApiKey) {
    const authorization = request.headers.get("authorization");
    if (authorization !== `Bearer ${configuredApiKey}`) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  try {
    const body = await request.json();
    const { token, order } = createPaymentOrderToken(body);
    const checkoutUrl = new URL("/payments", request.url);
    checkoutUrl.searchParams.set("order", token);

    return Response.json({
      checkoutUrl: checkoutUrl.toString(),
      token,
      order,
    });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to create payment order.",
      },
      { status: 400 },
    );
  }
}
