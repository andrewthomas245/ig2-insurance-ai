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

    /** Legacy minimum installment; the last payment may equal a smaller remaining balance. */
    private static final BigDecimal MINIMUM_PAYMENT = new BigDecimal("10000");

    private final PaymentRepository payments;
    private final PolicyService policyService;

    public PaymentService(PaymentRepository payments, PolicyService policyService) {
        this.payments = payments;
        this.policyService = policyService;
    }

    @Transactional
    public PolicyDtos.PaymentDto record(UUID policyId, PolicyDtos.PaymentRequest request) {
        Policy policy = policyService.requireOwned(policyId);

        if (policy.getStatus() == PolicyStatus.CLAIMED) {
            throw new DomainException("POLICY_CLAIMED", "This policy is already claimed; no further premiums are accepted");
        }

        BigDecimal totalPremium = policy.getQuote().getTotalPremium();
        BigDecimal alreadyPaid = policyService.totalPaid(policyId);
        if (alreadyPaid.compareTo(totalPremium) >= 0) {
            throw new DomainException("POLICY_FULLY_PAID", "You have already paid the premium in full");
        }

        BigDecimal remaining = totalPremium.subtract(alreadyPaid);
        BigDecimal minimumPayment = remaining.min(MINIMUM_PAYMENT);
        if (request.amount().compareTo(minimumPayment) < 0) {
            throw new DomainException("PAYMENT_BELOW_MINIMUM",
                    "Payment amount must be at least " + minimumPayment);
        }
        if (request.amount().compareTo(remaining) > 0) {
            throw new DomainException("PAYMENT_EXCEEDS_BALANCE",
                    "Payment amount exceeds the amount left to pay: " + remaining);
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

        BigDecimal totalPaid = alreadyPaid.add(request.amount());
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
