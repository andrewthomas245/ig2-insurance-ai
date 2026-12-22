package com.ig2.insurance.domain.quote;

import com.ig2.insurance.domain.BaseEntity;
import com.ig2.insurance.domain.user.AppUser;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.SQLRestriction;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "quote")
@SQLRestriction("deleted_at is null")
@Getter
@Setter
@NoArgsConstructor
public class Quote extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private AppUser user;

    @Column(name = "product_code", nullable = false, length = 40)
    private String productCode;

    @Column(name = "insured_name", nullable = false, length = 120)
    private String insuredName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Gender gender;

    @Column(name = "father_name", length = 120)
    private String fatherName;

    @Column(name = "date_of_birth", nullable = false)
    private LocalDate dateOfBirth;

    @Column(name = "age_at_entry", nullable = false)
    private int ageAtEntry;

    @Column(nullable = false, length = 40)
    private String nrc;

    @Column(nullable = false, length = 80)
    private String occupation;

    @Column(name = "contact_phone", nullable = false, length = 30)
    private String contactPhone;

    @Embedded
    private Address address;

    @ElementCollection
    @CollectionTable(name = "quote_beneficiary", joinColumns = @JoinColumn(name = "quote_id"))
    @OrderColumn(name = "sort_order")
    private List<Beneficiary> beneficiaries = new ArrayList<>();

    @Column(name = "sum_insured", nullable = false, precision = 14, scale = 2)
    private BigDecimal sumInsured;

    @Column(name = "term_years", nullable = false)
    private int termYears;

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_frequency", nullable = false, length = 20)
    private PaymentFrequency paymentFrequency;

    @Column(name = "annual_rate", nullable = false, precision = 10, scale = 6)
    private BigDecimal annualRate;

    @Column(name = "annual_premium", nullable = false, precision = 14, scale = 2)
    private BigDecimal annualPremium;

    @Column(name = "installment_premium", nullable = false, precision = 14, scale = 2)
    private BigDecimal installmentPremium;

    @Column(name = "total_premium", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalPremium;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private QuoteStatus status = QuoteStatus.DRAFT;

    @Column(name = "deleted_at")
    private Instant deletedAt;
}
