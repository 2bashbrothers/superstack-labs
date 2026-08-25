import { formatAustralianAddress } from "@/lib/experian-address";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const formatUrl = url.searchParams.get("formatUrl");
    if (!formatUrl) {
      return Response.json(
        { error: "formatUrl is required." },
        { status: 400 },
      );
    }

    const address = await formatAustralianAddress(formatUrl);
    return Response.json({ address });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to format selected address.",
      },
      { status: 500 },
    );
  }
}
