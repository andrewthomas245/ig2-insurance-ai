package com.ig2.insurance.repository;

import com.ig2.insurance.domain.payment.Payment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public interface PaymentRepository extends JpaRepository<Payment, UUID> {

    List<Payment> findAllByPolicyIdOrderByPaidAtDesc(UUID policyId);

    boolean existsByReference(String reference);

    @Query("select sum(p.amount) from Payment p where p.policy.id = :policyId")
    BigDecimal sumAmountByPolicyId(@Param("policyId") UUID policyId);
}
