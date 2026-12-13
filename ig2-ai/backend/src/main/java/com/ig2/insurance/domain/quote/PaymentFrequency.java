package com.ig2.insurance.domain.quote;

public enum PaymentFrequency {
    MONTHLY(12),
    QUARTERLY(4),
    SEMI_ANNUAL(2),
    ANNUAL(1);

    private final int paymentsPerYear;

    PaymentFrequency(int paymentsPerYear) {
        this.paymentsPerYear = paymentsPerYear;
    }

    public int paymentsPerYear() {
        return paymentsPerYear;
    }
}
