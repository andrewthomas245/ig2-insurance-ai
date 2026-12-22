package com.ig2.insurance.api.dto;

import com.ig2.insurance.domain.payment.PaymentMethod;
import com.ig2.insurance.domain.policy.PolicyStatus;
import com.ig2.insurance.domain.quote.Gender;
import com.ig2.insurance.domain.quote.PaymentFrequency;
import com.ig2.insurance.domain.quote.QuoteStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class QuoteDtos {

    /** Relationship options offered by the SPA dropdown (mirrors the 2019 form). */
    public static final String RELATIONSHIP_PATTERN =
            "Spouse|Child|Parent|Grandparent|Sibling|Cousin|Pibling|Nibling|Friend";

    private QuoteDtos() {
    }

    public record AddressDto(
            @NotBlank @Size(max = 30) String residenceNo,
            @NotBlank @Size(max = 120) String roadStreet,
            @NotBlank @Size(max = 80) String township,
            @NotBlank @Size(max = 80) String city
    ) {
    }

    public record BeneficiaryDto(
            @NotBlank @Size(max = 120) String name,
            Gender gender,
            @Size(max = 40) String nrc,
            @NotBlank
            @Pattern(regexp = RELATIONSHIP_PATTERN,
                    message = "relationship must be one of: Spouse, Child, Parent, Grandparent, Sibling, Cousin, Pibling, Nibling, Friend")
            String relationship,
            @Size(max = 30) String phone,
            @Size(max = 200) String address
    ) {
    }

    public record CreateRequest(
            @NotBlank @Size(max = 40) String productCode,
            @NotNull @DecimalMin("1000000") @DecimalMax("50000000")
            @Digits(integer = 12, fraction = 2) BigDecimal sumInsured,
            @NotNull @Min(1) @Max(30) Integer termYears,
            @NotNull PaymentFrequency paymentFrequency,
            @NotBlank @Size(max = 120) String insuredName,
            @NotNull Gender gender,
            @Size(max = 120) String fatherName,
            @NotNull @Past LocalDate dateOfBirth,
            @NotBlank @Size(max = 40) String nrc,
            @NotBlank @Size(max = 80) String occupation,
            @NotBlank @Size(max = 30) String contactPhone,
            @NotNull @Valid AddressDto address,
            @NotNull @Size(min = 1, max = 3) @Valid List<BeneficiaryDto> beneficiaries
    ) {
    }

    public record Summary(
            UUID id,
            String insuredName,
            String productCode,
            BigDecimal sumInsured,
            int termYears,
            PaymentFrequency paymentFrequency,
            BigDecimal annualPremium,
            QuoteStatus status,
            List<BeneficiaryDto> beneficiaries,
            Instant createdAt
    ) {
    }

    public record PolicyRef(
            UUID id,
            String policyNumber,
            PolicyStatus status
    ) {
    }

    /** Confirming a quote records the first installment, so a payment method is required. */
    public record ConfirmRequest(
            @NotNull PaymentMethod paymentMethod
    ) {
    }

    public record Detail(
            UUID id,
            String productCode,
            String insuredName,
            Gender gender,
            String fatherName,
            LocalDate dateOfBirth,
            int ageAtEntry,
            String nrc,
            String occupation,
            String contactPhone,
            AddressDto address,
            List<BeneficiaryDto> beneficiaries,
            BigDecimal sumInsured,
            int termYears,
            PaymentFrequency paymentFrequency,
            BigDecimal annualRate,
            BigDecimal annualPremium,
            BigDecimal installmentPremium,
            BigDecimal totalPremium,
            QuoteStatus status,
            Instant createdAt,
            PolicyRef policy
    ) {
    }
}
