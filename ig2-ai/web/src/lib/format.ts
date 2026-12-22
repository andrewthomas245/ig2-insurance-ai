import { ApiError } from "../api/client";

const mmk = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "MMK",
  maximumFractionDigits: 0
});

export function formatMoney(value: number | null | undefined): string {
  return value == null ? "—" : mmk.format(value);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) {
    return "—";
  }
  return new Date(value).toLocaleDateString("en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit"
  });
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const fieldErrors = error.errors ? Object.values(error.errors) : [];
    if (fieldErrors.length > 0) {
      return [...new Set(fieldErrors)].join(" ");
    }
    return error.message;
  }
  return error instanceof Error ? error.message : "Something went wrong";
}

export function titleCase(value: string): string {
  return value
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}
