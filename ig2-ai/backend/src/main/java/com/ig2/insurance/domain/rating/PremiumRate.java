package com.ig2.insurance.domain.rating;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;

@Entity
@Table(
        name = "premium_rate",
        uniqueConstraints = @UniqueConstraint(
                name = "ux_premium_rate_band",
                columnNames = {"product_code", "term_years", "age_min", "age_max"}
        )
)
@Getter
@Setter
@NoArgsConstructor
public class PremiumRate {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "product_code", nullable = false, length = 40)
    private String productCode;

    @Column(name = "term_years", nullable = false)
    private int termYears;

    @Column(name = "age_min", nullable = false)
    private int ageMin;

    @Column(name = "age_max", nullable = false)
    private int ageMax;

    @Column(name = "annual_rate", nullable = false, precision = 10, scale = 6)
    private BigDecimal annualRate;
}
