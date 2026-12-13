package com.ig2.insurance.service;

import com.ig2.insurance.domain.rating.PremiumBreakdown;
import com.ig2.insurance.domain.rating.PremiumRate;
import com.ig2.insurance.exception.DomainException;
import com.ig2.insurance.repository.PremiumRateRepository;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Deterministic premium engine. Rates live in the premium_rate table (Flyway seed),
 * not in a hard-coded if/else ladder as in the 2019 codebase.
 */
@Service
public class PremiumCalculator {

    private static final BigDecimal TWELVE = BigDecimal.valueOf(12);
    private static final BigDecimal FOUR = BigDecimal.valueOf(4);
    private static final BigDecimal TWO = BigDecimal.valueOf(2);

    private final PremiumRateRepository rates;

    public PremiumCalculator(PremiumRateRepository rates) {
        this.rates = rates;
    }

    public PremiumBreakdown calculate(String productCode, int age, int termYears, BigDecimal sumInsured) {
        PremiumRate rate = rates.findRate(productCode, termYears, age)
                .orElseThrow(() -> new DomainException(
                        "NO_RATE_FOR_BAND",
                        "No premium rate for product %s, term %d, age %d".formatted(productCode, termYears, age)
                ));

        BigDecimal annual = sumInsured.multiply(rate.getAnnualRate()).setScale(2, RoundingMode.HALF_UP);
        BigDecimal monthly = annual.divide(TWELVE, 2, RoundingMode.HALF_UP);
        BigDecimal quarterly = annual.divide(FOUR, 2, RoundingMode.HALF_UP);
        BigDecimal semiAnnual = annual.divide(TWO, 2, RoundingMode.HALF_UP);
        BigDecimal total = annual.multiply(BigDecimal.valueOf(termYears)).setScale(2, RoundingMode.HALF_UP);

        return new PremiumBreakdown(
                annual,
                monthly,
                quarterly,
                semiAnnual,
                total,
                rate.getAnnualRate(),
                PremiumBreakdown.CURRENCY
        );
    }
}
