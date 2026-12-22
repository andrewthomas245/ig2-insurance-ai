package com.ig2.insurance.api.dto;

import com.ig2.insurance.domain.quote.PaymentFrequency;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.util.List;

public final class ProductDtos {

    private ProductDtos() {
    }

    public record ProductInfo(
            String code,
            String name,
            String description,
            List<Integer> terms,
            List<PaymentFrequency> paymentFrequencies,
            int minAge,
            int maxAge,
            String currency
    ) {
    }

    public record PremiumRequest(
            @NotBlank String productCode,
            @NotNull @Min(0) @Max(100) Integer age,
            @NotNull @Min(1) @Max(30) Integer termYears,
            @NotNull @DecimalMin("1000000") @DecimalMax("50000000")
            @Digits(integer = 12, fraction = 2) BigDecimal sumInsured
    ) {
    }
}
