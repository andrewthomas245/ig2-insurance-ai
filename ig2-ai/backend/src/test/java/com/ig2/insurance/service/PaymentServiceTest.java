package com.ig2.insurance.service;

import com.ig2.insurance.api.dto.PolicyDtos;
import com.ig2.insurance.domain.payment.Payment;
import com.ig2.insurance.domain.payment.PaymentMethod;
import com.ig2.insurance.domain.payment.PaymentStatus;
import com.ig2.insurance.domain.policy.Policy;
import com.ig2.insurance.domain.policy.PolicyStatus;
import com.ig2.insurance.domain.quote.PaymentFrequency;
import com.ig2.insurance.domain.quote.Quote;
import com.ig2.insurance.exception.ConflictException;
import com.ig2.insurance.exception.DomainException;
import com.ig2.insurance.repository.PaymentRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PaymentServiceTest {

    @Mock
    private PaymentRepository payments;

    @Mock
    private PolicyService policyService;

    @InjectMocks
    private PaymentService service;

    @Test
    void recordsPaymentAndActivatesPendingPolicyWhenYearlyPremiumIsReachedExactly() {
        Policy policy = policy(PolicyStatus.PENDING);
        UUID policyId = policy.getId();
        when(policyService.requireOwned(policyId)).thenReturn(policy);
        when(policyService.totalPaid(policyId)).thenReturn(new BigDecimal("3960000.00"));

        PolicyDtos.PaymentDto result = service.record(policyId,
                new PolicyDtos.PaymentRequest(new BigDecimal("360000.00"), PaymentMethod.KBZ, "PAY-ACTIVATE"));

        assertThat(result.amount()).isEqualByComparingTo("360000.00");
        assertThat(result.method()).isEqualTo(PaymentMethod.KBZ);
        assertThat(result.status()).isEqualTo(PaymentStatus.RECORDED);
        assertThat(result.reference()).isEqualTo("PAY-ACTIVATE");
        assertThat(result.paidAt()).isNotNull();

        ArgumentCaptor<Payment> captor = ArgumentCaptor.forClass(Payment.class);
        verify(payments).save(captor.capture());
        Payment saved = captor.getValue();
        assertThat(saved.getPolicy()).isSameAs(policy);
        assertThat(saved.getAmount()).isEqualByComparingTo("360000.00");
        assertThat(saved.getMethod()).isEqualTo(PaymentMethod.KBZ);
        assertThat(saved.getStatus()).isEqualTo(PaymentStatus.RECORDED);
        assertThat(saved.getReference()).isEqualTo("PAY-ACTIVATE");
        assertThat(saved.getPaidAt()).isNotNull();

        verify(policyService).activate(policy);
    }

    @Test
    void paymentBelowYearlyPremiumDoesNotActivatePendingPolicy() {
        Policy policy = policy(PolicyStatus.PENDING);
        UUID policyId = policy.getId();
        when(policyService.requireOwned(policyId)).thenReturn(policy);
        when(policyService.totalPaid(policyId)).thenReturn(new BigDecimal("360000.00"));

        service.record(policyId,
                new PolicyDtos.PaymentRequest(new BigDecimal("10000.00"), PaymentMethod.AYA, "PAY-SMALL"));

        verify(payments).save(any(Payment.class));
        verify(policyService, never()).activate(any(Policy.class));
        assertThat(policy.getStatus()).isEqualTo(PolicyStatus.PENDING);
    }

    @Test
    void paymentAfterActivationDoesNotCallActivateAgain() {
        Policy policy = policy(PolicyStatus.ACTIVE);
        UUID policyId = policy.getId();
        when(policyService.requireOwned(policyId)).thenReturn(policy);
        when(policyService.totalPaid(policyId)).thenReturn(new BigDecimal("10000000.00"));

        service.record(policyId,
                new PolicyDtos.PaymentRequest(new BigDecimal("10000.00"), PaymentMethod.CB, "PAY-AFTER-ACTIVE"));

        verify(payments).save(any(Payment.class));
        verify(policyService, never()).activate(any(Policy.class));
    }

    @Test
    void allowsFinalPaymentSmallerThanMinimumWhenItClearsTheRemainingBalance() {
        Policy policy = policy(PolicyStatus.ACTIVE);
        UUID policyId = policy.getId();
        when(policyService.requireOwned(policyId)).thenReturn(policy);
        when(policyService.totalPaid(policyId)).thenReturn(new BigDecimal("43195000.00"));

        PolicyDtos.PaymentDto result = service.record(policyId,
                new PolicyDtos.PaymentRequest(new BigDecimal("5000.00"), PaymentMethod.AGD, "PAY-FINAL"));

        assertThat(result.amount()).isEqualByComparingTo("5000.00");
        verify(payments).save(any(Payment.class));
    }

    @Test
    void rejectsPaymentBelowMinimumWhenMoreThanTheRemainingMinimumIsOutstanding() {
        Policy policy = policy(PolicyStatus.ACTIVE);
        UUID policyId = policy.getId();
        when(policyService.requireOwned(policyId)).thenReturn(policy);
        when(policyService.totalPaid(policyId)).thenReturn(new BigDecimal("10000000.00"));

        assertThatThrownBy(() -> service.record(policyId,
                new PolicyDtos.PaymentRequest(new BigDecimal("9999.99"), PaymentMethod.KBZ, "PAY-TOO-SMALL")))
                .isInstanceOf(DomainException.class)
                .satisfies(error -> assertThat(((DomainException) error).code())
                        .isEqualTo("PAYMENT_BELOW_MINIMUM"));

        verify(payments, never()).save(any(Payment.class));
    }

    @Test
    void rejectsPaymentExceedingTheRemainingBalance() {
        Policy policy = policy(PolicyStatus.ACTIVE);
        UUID policyId = policy.getId();
        when(policyService.requireOwned(policyId)).thenReturn(policy);
        when(policyService.totalPaid(policyId)).thenReturn(new BigDecimal("43200000.00").subtract(new BigDecimal("10000.00")));

        assertThatThrownBy(() -> service.record(policyId,
                new PolicyDtos.PaymentRequest(new BigDecimal("20000.00"), PaymentMethod.KBZ, "PAY-OVER")))
                .isInstanceOf(DomainException.class)
                .satisfies(error -> assertThat(((DomainException) error).code())
                        .isEqualTo("PAYMENT_EXCEEDS_BALANCE"));

        verify(payments, never()).save(any(Payment.class));
    }

    @Test
    void rejectsAnyPaymentWhenTotalPremiumIsAlreadyPaid() {
        Policy policy = policy(PolicyStatus.ACTIVE);
        UUID policyId = policy.getId();
        when(policyService.requireOwned(policyId)).thenReturn(policy);
        when(policyService.totalPaid(policyId)).thenReturn(new BigDecimal("43200000.00"));

        assertThatThrownBy(() -> service.record(policyId,
                new PolicyDtos.PaymentRequest(new BigDecimal("10000.00"), PaymentMethod.KBZ, "PAY-EXTRA")))
                .isInstanceOf(DomainException.class)
                .satisfies(error -> assertThat(((DomainException) error).code())
                        .isEqualTo("POLICY_FULLY_PAID"));

        verify(payments, never()).save(any(Payment.class));
    }

    @Test
    void rejectsAnyPaymentOnClaimedPolicy() {
        Policy policy = policy(PolicyStatus.CLAIMED);
        UUID policyId = policy.getId();
        when(policyService.requireOwned(policyId)).thenReturn(policy);

        assertThatThrownBy(() -> service.record(policyId,
                new PolicyDtos.PaymentRequest(new BigDecimal("10000.00"), PaymentMethod.KBZ, "PAY-CLAIMED")))
                .isInstanceOf(DomainException.class)
                .satisfies(error -> assertThat(((DomainException) error).code()).isEqualTo("POLICY_CLAIMED"));

        verify(payments, never()).save(any(Payment.class));
    }

    @Test
    void rejectsDuplicatePaymentReference() {
        Policy policy = policy(PolicyStatus.ACTIVE);
        UUID policyId = policy.getId();
        when(policyService.requireOwned(policyId)).thenReturn(policy);
        when(policyService.totalPaid(policyId)).thenReturn(new BigDecimal("360000.00"));
        when(payments.existsByReference("PAY-DUP")).thenReturn(true);

        assertThatThrownBy(() -> service.record(policyId,
                new PolicyDtos.PaymentRequest(new BigDecimal("10000.00"), PaymentMethod.KBZ, "PAY-DUP")))
                .isInstanceOf(ConflictException.class)
                .satisfies(error -> assertThat(((ConflictException) error).code())
                        .isEqualTo("DUPLICATE_REFERENCE"));

        verify(payments, never()).save(any(Payment.class));
    }

    private static Policy policy(PolicyStatus status) {
        Quote quote = new Quote();
        quote.setTermYears(10);
        quote.setPaymentFrequency(PaymentFrequency.MONTHLY);
        quote.setInstallmentPremium(new BigDecimal("360000.00"));
        quote.setTotalPremium(new BigDecimal("43200000.00"));

        Policy policy = new Policy();
        policy.setId(UUID.randomUUID());
        policy.setQuote(quote);
        policy.setPolicyNumber("IG2-2026-TEST");
        policy.setStatus(status);
        policy.setAnnualPremium(new BigDecimal("4320000.00"));
        return policy;
    }
}
