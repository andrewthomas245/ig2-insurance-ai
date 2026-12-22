import type { ReactNode } from "react";
import type { QuoteDetail } from "../api/types";
import { formatDate, formatMoney, titleCase } from "../lib/format";

function displayValue(value: string | null | undefined): string {
  return value && value.trim().length > 0 ? value : "—";
}

export default function DetailPanel({
  title,
  children
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="detail-panel">
      <h2 className="detail-panel-head">{title}</h2>
      <div className="detail-panel-body">{children}</div>
    </section>
  );
}

export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="detail-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function PersonalInformation({ quote }: { quote: QuoteDetail }) {
  return (
    <DetailPanel title="Personal Information">
      <dl className="detail-list">
        <DetailRow label="Name of insured">{quote.insuredName}</DetailRow>
        <DetailRow label="Gender">{titleCase(quote.gender)}</DetailRow>
        <DetailRow label="Father's name">{displayValue(quote.fatherName)}</DetailRow>
        <DetailRow label="Date of birth">{formatDate(quote.dateOfBirth)}</DetailRow>
        <DetailRow label="Age at entry">{quote.ageAtEntry}</DetailRow>
        <DetailRow label="NRC">{displayValue(quote.nrc)}</DetailRow>
        <DetailRow label="Occupation">{displayValue(quote.occupation)}</DetailRow>
        <DetailRow label="Phone">{displayValue(quote.contactPhone)}</DetailRow>
      </dl>
    </DetailPanel>
  );
}

export function AddressInformation({ quote }: { quote: QuoteDetail }) {
  return (
    <DetailPanel title="Address Information">
      <dl className="detail-list">
        <DetailRow label="Residence no.">{displayValue(quote.address.residenceNo)}</DetailRow>
        <DetailRow label="Road or street">{displayValue(quote.address.roadStreet)}</DetailRow>
        <DetailRow label="Township">{displayValue(quote.address.township)}</DetailRow>
        <DetailRow label="City">{displayValue(quote.address.city)}</DetailRow>
      </dl>
    </DetailPanel>
  );
}

export function BeneficiaryInformation({ quote }: { quote: QuoteDetail }) {
  return (
    <DetailPanel title="Beneficiary Information">
      <div className="beneficiary-details">
        {quote.beneficiaries.map((beneficiary, index) => (
          <div className="beneficiary-detail" key={index}>
            {quote.beneficiaries.length > 1 && (
              <h3 className="detail-subtitle">Beneficiary {index + 1}</h3>
            )}
            <dl className="detail-list">
              <DetailRow label="Beneficiary's name">{beneficiary.name}</DetailRow>
              <DetailRow label="Gender">
                {beneficiary.gender ? titleCase(beneficiary.gender) : "—"}
              </DetailRow>
              <DetailRow label="NRC">{displayValue(beneficiary.nrc)}</DetailRow>
              <DetailRow label="Relationship with insured">{beneficiary.relationship}</DetailRow>
              <DetailRow label="Phone">{displayValue(beneficiary.phone)}</DetailRow>
              <DetailRow label="Address">{displayValue(beneficiary.address)}</DetailRow>
            </dl>
          </div>
        ))}
      </div>
    </DetailPanel>
  );
}

export function PaymentInformation({ quote }: { quote: QuoteDetail }) {
  return (
    <DetailPanel title="Payment Information">
      <dl className="detail-list">
        <DetailRow label="Sum insured">{formatMoney(quote.sumInsured)}</DetailRow>
        <DetailRow label="Policy term">{quote.termYears} years</DetailRow>
        <DetailRow label="Payment frequency">{titleCase(quote.paymentFrequency)}</DetailRow>
        <DetailRow label="Installment premium">{formatMoney(quote.installmentPremium)}</DetailRow>
        <DetailRow label="Yearly premium">{formatMoney(quote.annualPremium)}</DetailRow>
        <DetailRow label="Total pay amount">{formatMoney(quote.totalPremium)}</DetailRow>
      </dl>
    </DetailPanel>
  );
}
