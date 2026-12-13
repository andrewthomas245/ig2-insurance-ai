package com.ig2.insurance.domain.rating;

import java.math.BigDecimal;

public record PremiumBreakdown(
        BigDecimal annualPremium,
        BigDecimal monthlyPremium,
        BigDecimal quarterlyPremium,
        BigDecimal semiAnnualPremium,
        BigDecimal totalPremium,
        BigDecimal annualRate,
        String currency
) {
    public static final String CURRENCY = "MMK";
}
