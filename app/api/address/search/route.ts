import { searchAustralianAddresses } from "@/lib/experian-address";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = url.searchParams.get("query") ?? "";

  try {
    const results = await searchAustralianAddresses(query);
    return Response.json({ results });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Address lookup is unavailable.",
      },
      { status: 500 },
    );
  }
}
