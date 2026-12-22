export type Gender = "MALE" | "FEMALE" | "OTHER";
export type PaymentFrequency = "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "ANNUAL";
export type QuoteStatus = "DRAFT" | "POLICY_ISSUED";
export type PolicyStatus = "PENDING" | "ACTIVE" | "CLAIMED";
export type PaymentMethod = "KBZ" | "AYA" | "CB" | "AGD";
export type PaymentStatus = "RECORDED" | "REVERSED";
export type ClaimStatus = "SUBMITTED" | "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "PAID";

export type Role = "CUSTOMER" | "ADMIN";

export interface User {
  id: string;
  username: string;
  email: string;
  role: Role;
}

export interface AuthResponse {
  token: string;
  tokenType: string;
  expiresAt: string;
  user: User;
}

export interface ProductInfo {
  code: string;
  name: string;
  description: string;
  terms: number[];
  paymentFrequencies: PaymentFrequency[];
  minAge: number;
  maxAge: number;
  currency: string;
}

export interface PremiumBreakdown {
  annualPremium: number;
  monthlyPremium: number;
  quarterlyPremium: number;
  semiAnnualPremium: number;
  totalPremium: number;
  annualRate: number;
  currency: string;
}

export interface Beneficiary {
  name: string;
  gender: Gender | null;
  nrc: string | null;
  relationship: string;
  phone: string | null;
  address: string | null;
}

export interface QuoteSummary {
  id: string;
  insuredName: string;
  productCode: string;
  sumInsured: number;
  termYears: number;
  paymentFrequency: PaymentFrequency;
  annualPremium: number;
  status: QuoteStatus;
  beneficiaries: Beneficiary[];
  createdAt: string;
}

export interface PolicyRef {
  id: string;
  policyNumber: string;
  status: PolicyStatus;
}

export interface QuoteDetail {
  id: string;
  productCode: string;
  insuredName: string;
  gender: Gender;
  fatherName: string | null;
  dateOfBirth: string;
  ageAtEntry: number;
  nrc: string;
  occupation: string;
  contactPhone: string;
  address: {
    residenceNo: string;
    roadStreet: string;
    township: string;
    city: string;
  };
  beneficiaries: Beneficiary[];
  sumInsured: number;
  termYears: number;
  paymentFrequency: PaymentFrequency;
  annualRate: number;
  annualPremium: number;
  installmentPremium: number;
  totalPremium: number;
  status: QuoteStatus;
  createdAt: string;
  policy: PolicyRef | null;
}

export interface PolicySummary {
  id: string;
  policyNumber: string;
  status: PolicyStatus;
  insuredName: string;
  productCode: string;
  effectiveDate: string | null;
  endDate: string | null;
  termYears: number;
  paymentFrequency: PaymentFrequency;
  annualPremium: number;
  installmentPremium: number;
  totalPremium: number;
  totalPaid: number;
  createdAt: string;
}

export interface PaymentDto {
  id: string;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  reference: string;
  paidAt: string;
}

export interface ClaimDto {
  id: string;
  status: ClaimStatus;
  reason: string;
  submittedAt: string;
  reviewedAt: string | null;
  approvedAmount: number | null;
  decisionNote: string | null;
}

export interface PolicyDetail extends PolicySummary {
  quoteId: string;
  payments: PaymentDto[];
  claims: ClaimDto[];
}

export interface AdminPolicySummary extends PolicySummary {
  quoteId: string;
  ownerUsername: string;
  ownerEmail: string;
}

export interface CreateQuoteInput {
  productCode: string;
  sumInsured: number;
  termYears: number;
  paymentFrequency: PaymentFrequency;
  insuredName: string;
  gender: Gender;
  fatherName?: string;
  dateOfBirth: string;
  nrc: string;
  occupation: string;
  contactPhone: string;
  address: {
    residenceNo: string;
    roadStreet: string;
    township: string;
    city: string;
  };
  beneficiaries: {
    name: string;
    gender?: Gender;
    nrc?: string;
    relationship: string;
    phone?: string;
    address?: string;
  }[];
}
