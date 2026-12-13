package com.ig2.insurance.repository;

import com.ig2.insurance.domain.rating.PremiumRate;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface PremiumRateRepository extends JpaRepository<PremiumRate, Long> {

    @Query("""
            select r from PremiumRate r
             where r.productCode = :productCode
               and r.termYears = :termYears
               and :age between r.ageMin and r.ageMax
            """)
    Optional<PremiumRate> findRate(
            @Param("productCode") String productCode,
            @Param("termYears") int termYears,
            @Param("age") int age
    );
}
