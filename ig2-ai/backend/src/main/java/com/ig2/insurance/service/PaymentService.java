package com.ig2.insurance.service;

import com.ig2.insurance.api.dto.PolicyDtos;
import com.ig2.insurance.domain.payment.Payment;
import com.ig2.insurance.domain.payment.PaymentStatus;
import com.ig2.insurance.domain.policy.Policy;
import com.ig2.insurance.domain.policy.PolicyStatus;
import com.ig2.insurance.exception.ConflictException;
import com.ig2.insurance.exception.DomainException;
import com.ig2.insurance.repository.PaymentRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class PaymentService {

    private final PaymentRepository payments;
    private final PolicyService policyService;

    public PaymentService(PaymentRepository payments, PolicyService policyService) {
        this.payments = payments;
        this.policyService = policyService;
    }

    @Transactional
    public PolicyDtos.PaymentDto record(UUID policyId, PolicyDtos.PaymentRequest request) {
        Policy policy = policyService.requireOwned(policyId);

        if (policy.getStatus() == PolicyStatus.CLAIMED
                || policy.getStatus() == PolicyStatus.LAPSED
                || policy.getStatus() == PolicyStatus.EXPIRED) {
            throw new DomainException("POLICY_NOT_PAYABLE", "This policy no longer accepts payments");
        }
        if (payments.existsByReference(request.reference())) {
            throw new ConflictException("DUPLICATE_REFERENCE", "A payment with this reference already exists");
        }

        Payment payment = new Payment();
        payment.setPolicy(policy);
        payment.setAmount(request.amount());
        payment.setMethod(request.method());
        payment.setStatus(PaymentStatus.RECORDED);
        payment.setReference(request.reference());
        payment.setPaidAt(Instant.now());
        payments.save(payment);

        BigDecimal totalPaid = policyService.totalPaid(policyId);
        if (policy.getStatus() == PolicyStatus.PENDING
                && totalPaid.compareTo(policy.getAnnualPremium()) >= 0) {
            LocalDate start = LocalDate.now(ZoneOffset.UTC);
            policy.setStatus(PolicyStatus.ACTIVE);
            policy.setEffectiveDate(start);
            policy.setEndDate(start.plusYears(policy.getQuote().getTermYears()));
        }

        return PolicyService.toPayment(payment);
    }
}
