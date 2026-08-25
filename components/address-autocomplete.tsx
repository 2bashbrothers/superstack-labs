"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2Icon, MapPinIcon } from "lucide-react";

import { Input } from "@/components/ui/input";

type AddressSuggestion = {
  suggestion: string;
  formatUrl: string;
};

export type SelectedAddress = {
  addressLine1: string;
  addressLine2: string;
  locality: string;
  province: string;
  postalCode: string;
  country: string;
};

export function AddressAutocomplete({
  id,
  value,
  onChange,
  onSelect,
  className,
  disabled,
  invalid,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onSelect: (address: SelectedAddress) => void;
  className?: string;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const skipSearchRef = useRef(false);

  useEffect(() => {
    if (disabled || skipSearchRef.current) {
      skipSearchRef.current = false;
      return;
    }

    const query = value.trim();
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      if (query.length < 3) {
        setSuggestions([]);
        setOpen(false);
        return;
      }

      setLoading(true);
      setError("");

      try {
        const response = await fetch(
          `/api/address/search?query=${encodeURIComponent(query)}`,
          { signal: controller.signal },
        );
        const data = (await response.json()) as {
          results?: AddressSuggestion[];
          error?: string;
        };

        if (query !== value.trim() || query.length < 3) {
          setSuggestions([]);
          setOpen(false);
          return;
        }

        if (!response.ok) {
          throw new Error(data.error ?? "Address lookup is unavailable.");
        }

        setSuggestions(data.results ?? []);
        setOpen((data.results ?? []).length > 0);
      } catch (caught) {
        if (controller.signal.aborted) return;
        setSuggestions([]);
        setOpen(false);
        setError(
          caught instanceof Error
            ? caught.message
            : "Address lookup is unavailable.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 250);

    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [disabled, value]);

  async function selectSuggestion(suggestion: AddressSuggestion) {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/address/format?formatUrl=${encodeURIComponent(
          suggestion.formatUrl,
        )}`,
      );
      const data = (await response.json()) as {
        address?: SelectedAddress;
        error?: string;
      };

      if (!response.ok || !data.address) {
        throw new Error(data.error ?? "Unable to format selected address.");
      }

      skipSearchRef.current = true;
      onChange(data.address.addressLine1);
      onSelect(data.address);
      setSuggestions([]);
      setOpen(false);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Unable to format selected address.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative">
      <Input
        id={id}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setError("");
        }}
        onFocus={() => setOpen(suggestions.length > 0)}
        className={className}
        aria-invalid={invalid || undefined}
        aria-autocomplete="list"
        aria-expanded={open}
        autoComplete="street-address"
        disabled={disabled}
      />
      {loading ? (
        <Loader2Icon className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
      ) : null}

      {open ? (
        <div className="absolute z-50 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-border bg-background shadow-lg">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion.formatUrl}
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => selectSuggestion(suggestion)}
              className="flex w-full items-start gap-2 px-3 py-2.5 text-left text-sm transition-colors hover:bg-secondary"
            >
              <MapPinIcon className="mt-0.5 size-4 shrink-0 text-primary" />
              <span>{suggestion.suggestion}</span>
            </button>
          ))}
        </div>
      ) : null}
      {error ? (
        <p className="mt-1 text-xs text-destructive">{error}</p>
      ) : null}
    </div>
  );
}
