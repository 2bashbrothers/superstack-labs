import "server-only";

import { createHash } from "node:crypto";

export type DiscountRule = {
  code: string;
  label: string;
  type: "percent" | "fixed";
  value: number;
  active: boolean;
  oncePerEmail?: boolean;
  minimumSubtotal?: number;
};

export type AppliedDiscount = {
  code: string;
  label: string;
  amount: number;
};

const discountRules: DiscountRule[] = [
  {
    code: "SUPERSTACK10",
    label: "Superstack 10% off",
    type: "percent",
    value: 10,
    active: true,
    oncePerEmail: true,
  },
];

export function normalizeDiscountCode(value?: string | null) {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
}

export function getDiscountRule(code?: string | null) {
  const normalized = normalizeDiscountCode(code);
  if (!normalized) return undefined;

  return discountRules.find((rule) => rule.code === normalized && rule.active);
}

export function emailClaimHash(email?: string | null) {
  const normalized = String(email ?? "").trim().toLowerCase();
  if (!normalized) return "";

  return createHash("sha256").update(normalized).digest("hex");
}

export function applyDiscount({
  code,
  subtotal,
}: {
  code?: string | null;
  subtotal: number;
}): AppliedDiscount | undefined {
  const rule = getDiscountRule(code);
  if (!rule) {
    if (normalizeDiscountCode(code)) {
      throw new Error("Enter a valid discount code.");
    }
    return undefined;
  }

  if (rule.minimumSubtotal && subtotal < rule.minimumSubtotal) {
    throw new Error(
      `${rule.code} requires a minimum subtotal of $${rule.minimumSubtotal}.`,
    );
  }

  const amount =
    rule.type === "percent"
      ? Math.floor((subtotal * rule.value) / 100)
      : Math.min(rule.value, subtotal);

  if (amount <= 0) return undefined;

  return {
    code: rule.code,
    label: rule.label,
    amount,
  };
}
