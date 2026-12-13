package com.ig2.insurance.service;

import com.ig2.insurance.domain.rating.PremiumBreakdown;
import com.ig2.insurance.domain.rating.PremiumRate;
import com.ig2.insurance.exception.DomainException;
import com.ig2.insurance.repository.PremiumRateRepository;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class PremiumCalculatorTest {

    private final PremiumRateRepository rates = mock(PremiumRateRepository.class);
    private final PremiumCalculator calculator = new PremiumCalculator(rates);

    @Test
    void computesTenYearEndowmentBreakdown() {
        when(rates.findRate("ENDOWMENT", 10, 30)).thenReturn(Optional.of(rate("0.086400")));

        PremiumBreakdown breakdown = calculator.calculate("ENDOWMENT", 30, 10, new BigDecimal("50000000"));

        assertThat(breakdown.annualPremium()).isEqualByComparingTo("4320000.00");
        assertThat(breakdown.monthlyPremium()).isEqualByComparingTo("360000.00");
        assertThat(breakdown.quarterlyPremium()).isEqualByComparingTo("1080000.00");
        assertThat(breakdown.semiAnnualPremium()).isEqualByComparingTo("2160000.00");
        assertThat(breakdown.totalPremium()).isEqualByComparingTo("43200000.00");
        assertThat(breakdown.annualRate()).isEqualByComparingTo("0.086400");
        assertThat(breakdown.currency()).isEqualTo("MMK");
    }

    @Test
    void rejectsBandsWithoutARate() {
        when(rates.findRate("ENDOWMENT", 5, 65)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> calculator.calculate("ENDOWMENT", 65, 5, new BigDecimal("10000000")))
                .isInstanceOf(DomainException.class)
                .hasMessageContaining("No premium rate")
                .extracting("code").isEqualTo("NO_RATE_FOR_BAND");
    }

    @Test
    void roundsHalfUpToTwoDecimals() {
        when(rates.findRate("ENDOWMENT", 7, 33)).thenReturn(Optional.of(rate("0.132000")));

        PremiumBreakdown breakdown = calculator.calculate(
                "ENDOWMENT", 33, 7, new BigDecimal("1234567.89"));

        // 1,234,567.89 * 0.132 = 162,962.96148
        assertThat(breakdown.annualPremium()).isEqualByComparingTo("162962.96");
    }

    private static PremiumRate rate(String annualRate) {
        PremiumRate rate = new PremiumRate();
        rate.setAnnualRate(new BigDecimal(annualRate));
        return rate;
    }
}
