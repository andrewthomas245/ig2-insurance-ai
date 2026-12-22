package com.ig2.insurance.api.dto;

import com.ig2.insurance.domain.claim.ClaimStatus;
import com.ig2.insurance.domain.payment.PaymentMethod;
import com.ig2.insurance.domain.payment.PaymentStatus;
import com.ig2.insurance.domain.policy.PolicyStatus;
import com.ig2.insurance.domain.quote.PaymentFrequency;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class PolicyDtos {

    /** Claim types from the archived claim form; Maturity requires the total premium paid. */
    public static final String CLAIM_TYPE_PATTERN = "Maturity|Permanently Disabled|Death";

    private PolicyDtos() {
    }

    public record PolicySummary(
            UUID id,
            String policyNumber,
            PolicyStatus status,
            String insuredName,
            String productCode,
            LocalDate effectiveDate,
            LocalDate endDate,
            int termYears,
            PaymentFrequency paymentFrequency,
            BigDecimal annualPremium,
            BigDecimal installmentPremium,
            BigDecimal totalPremium,
            BigDecimal totalPaid,
            Instant createdAt
    ) {
    }

    public record PolicyDetail(
            UUID id,
            String policyNumber,
            PolicyStatus status,
            String insuredName,
            String productCode,
            LocalDate effectiveDate,
            LocalDate endDate,
            BigDecimal annualPremium,
            BigDecimal installmentPremium,
            BigDecimal totalPremium,
            BigDecimal totalPaid,
            UUID quoteId,
            int termYears,
            PaymentFrequency paymentFrequency,
            List<PaymentDto> payments,
            List<ClaimDto> claims,
            Instant createdAt
    ) {
    }

    public record PaymentRequest(
            @NotNull @DecimalMin("0.01") @Digits(integer = 12, fraction = 2) BigDecimal amount,
            @NotNull PaymentMethod method,
            @NotBlank @Size(max = 80) String reference
    ) {
    }

    public record PaymentDto(
            UUID id,
            BigDecimal amount,
            PaymentMethod method,
            PaymentStatus status,
            String reference,
            Instant paidAt
    ) {
    }

    public record ClaimRequest(
            @NotBlank
            @Pattern(regexp = CLAIM_TYPE_PATTERN,
                    message = "claim type must be one of: Maturity, Permanently Disabled, Death")
            String reason
    ) {
    }

    public record ClaimDto(
            UUID id,
            ClaimStatus status,
            String reason,
            Instant submittedAt,
            Instant reviewedAt,
            BigDecimal approvedAmount,
            String decisionNote
    ) {
    }

    /** Admin portal manual status override; mirrors editing the legacy policy status column. */
    public record UpdatePolicyStatusRequest(
            @NotNull PolicyStatus status
    ) {
    }

    /** Admin portal view: policy summary plus customer ownership details. */
    public record AdminPolicySummary(
            UUID id,
            String policyNumber,
            PolicyStatus status,
            String insuredName,
            String productCode,
            LocalDate effectiveDate,
            LocalDate endDate,
            int termYears,
            PaymentFrequency paymentFrequency,
            BigDecimal annualPremium,
            BigDecimal installmentPremium,
            BigDecimal totalPremium,
            BigDecimal totalPaid,
            UUID quoteId,
            String ownerUsername,
            String ownerEmail,
            Instant createdAt
    ) {
    }
}
