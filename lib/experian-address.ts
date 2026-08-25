import "server-only";

export type AddressSuggestion = {
  suggestion: string;
  formatUrl: string;
};

export type FormattedAddress = {
  addressLine1: string;
  addressLine2: string;
  locality: string;
  province: string;
  postalCode: string;
  country: string;
};

type ExperianSearchResponse = {
  results?: Array<{
    suggestion?: string;
    format?: string;
  }>;
};

type ExperianFormatResponse = {
  address?: Array<Record<string, string>>;
  components?: Array<Record<string, string>>;
};

const experianBaseUrl = "https://api.edq.com/capture/address/v2";

function authToken() {
  const token = process.env.EXPERIAN_AUTH_TOKEN;
  if (!token) {
    throw new Error("EXPERIAN_AUTH_TOKEN is not configured.");
  }

  return token;
}

function headers() {
  return {
    "auth-token": authToken(),
    Accept: "application/json",
  };
}

function flatten(records?: Array<Record<string, string>>) {
  return Object.assign({}, ...(records ?? [])) as Record<string, string>;
}

export async function searchAustralianAddresses(query: string) {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];

  const url = new URL(`${experianBaseUrl}/search`);
  url.searchParams.set("query", trimmed);
  url.searchParams.set("country", "AUS");

  const response = await fetch(url, {
    headers: headers(),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Address lookup is unavailable.");
  }

  const data = (await response.json()) as ExperianSearchResponse;
  return (data.results ?? [])
    .filter((result) => result.suggestion && result.format)
    .map((result) => ({
      suggestion: result.suggestion as string,
      formatUrl: result.format as string,
    }))
    .slice(0, 8);
}

export async function formatAustralianAddress(formatUrl: string) {
  const url = new URL(formatUrl);
  if (url.origin !== "https://api.edq.com") {
    throw new Error("Invalid address format URL.");
  }

  const response = await fetch(url, {
    headers: headers(),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Unable to format selected address.");
  }

  const data = (await response.json()) as ExperianFormatResponse;
  const address = flatten(data.address);
  const components = flatten(data.components);

  return {
    addressLine1: address.addressLine1 ?? "",
    addressLine2: address.addressLine2 ?? "",
    locality: address.locality ?? components.locality1 ?? "",
    province:
      components.provinceCode1 ?? address.province ?? components.province1 ?? "",
    postalCode: address.postalCode ?? components.postalCode1 ?? "",
    country: address.country ?? components.country1 ?? "AUSTRALIA",
  } satisfies FormattedAddress;
}
