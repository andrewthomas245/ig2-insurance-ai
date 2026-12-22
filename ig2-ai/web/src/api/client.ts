import type {
  AdminPolicySummary,
  AuthResponse,
  ClaimDto,
  CreateQuoteInput,
  PaymentDto,
  PaymentMethod,
  PolicyDetail,
  PolicyStatus,
  PolicySummary,
  PremiumBreakdown,
  ProductInfo,
  QuoteDetail,
  QuoteSummary,
  User
} from "./types";

const BASE_URL = import.meta.env.VITE_API_BASE ?? "";
const TOKEN_KEY = "ig2.token";

let token: string | null = localStorage.getItem(TOKEN_KEY);

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
    readonly errors?: Record<string, string>
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function setToken(value: string | null): void {
  token = value;
  if (value) {
    localStorage.setItem(TOKEN_KEY, value);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function hasToken(): boolean {
  return token !== null;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${BASE_URL}${path}`, { ...init, headers });
  if (response.status === 204) {
    return undefined as T;
  }

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const problem = (body ?? {}) as {
      detail?: string;
      code?: string;
      errors?: Record<string, string>;
    };
    throw new ApiError(
      response.status,
      problem.code,
      problem.detail ?? response.statusText,
      problem.errors
    );
  }
  return body as T;
}

export const api = {
  register: (input: { username: string; email: string; password: string }) =>
    request<AuthResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(input)
    }),

  login: (input: { username: string; password: string }) =>
    request<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(input)
    }),

  me: () => request<User>("/api/auth/me"),

  product: () => request<ProductInfo>("/api/products"),

  premium: (input: {
    productCode: string;
    age: number;
    termYears: number;
    sumInsured: number;
  }) =>
    request<PremiumBreakdown>("/api/products/premium", {
      method: "POST",
      body: JSON.stringify(input)
    }),

  quotes: () => request<QuoteSummary[]>("/api/quotes"),

  quote: (id: string) => request<QuoteDetail>(`/api/quotes/${id}`),

  createQuote: (input: CreateQuoteInput) =>
    request<QuoteDetail>("/api/quotes", {
      method: "POST",
      body: JSON.stringify(input)
    }),

  updateQuote: (id: string, input: CreateQuoteInput) =>
    request<QuoteDetail>(`/api/quotes/${id}`, {
      method: "PUT",
      body: JSON.stringify(input)
    }),

  deleteQuote: (id: string) =>
    request<void>(`/api/quotes/${id}`, { method: "DELETE" }),

  confirmQuote: (id: string) =>
    request<PolicySummary>(`/api/quotes/${id}/confirm`, { method: "POST" }),

  policies: () => request<PolicySummary[]>("/api/policies"),

  policy: (id: string) => request<PolicyDetail>(`/api/policies/${id}`),

  pay: (id: string, input: { amount: number; method: PaymentMethod; reference: string }) =>
    request<PaymentDto>(`/api/policies/${id}/payments`, {
      method: "POST",
      body: JSON.stringify(input)
    }),

  claim: (id: string, input: { reason: string }) =>
    request<ClaimDto>(`/api/policies/${id}/claims`, {
      method: "POST",
      body: JSON.stringify(input)
    }),

  adminPolicies: () => request<AdminPolicySummary[]>("/api/admin/policies"),

  approvePolicy: (id: string) =>
    request<AdminPolicySummary>(`/api/admin/policies/${id}/approve`, { method: "POST" }),

  updatePolicyStatus: (id: string, status: PolicyStatus) =>
    request<AdminPolicySummary>(`/api/admin/policies/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status })
    })
};
