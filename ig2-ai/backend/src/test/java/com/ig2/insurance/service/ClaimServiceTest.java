package com.ig2.insurance.service;

import com.ig2.insurance.api.dto.PolicyDtos;
import com.ig2.insurance.domain.claim.Claim;
import com.ig2.insurance.domain.claim.ClaimStatus;
import com.ig2.insurance.domain.policy.Policy;
import com.ig2.insurance.domain.policy.PolicyStatus;
import com.ig2.insurance.domain.quote.PaymentFrequency;
import com.ig2.insurance.domain.quote.Quote;
import com.ig2.insurance.exception.ConflictException;
import com.ig2.insurance.exception.DomainException;
import com.ig2.insurance.repository.ClaimRepository;
import com.ig2.insurance.repository.PolicyRepository;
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
class ClaimServiceTest {

    @Mock
    private ClaimRepository claims;

    @Mock
    private PolicyRepository policies;

    @Mock
    private PolicyService policyService;

    @InjectMocks
    private ClaimService service;

    @Test
    void rejectsClaimOnPendingPolicy() {
        Policy policy = policy(PolicyStatus.PENDING);
        UUID policyId = policy.getId();
        when(policyService.requireOwned(policyId)).thenReturn(policy);
        when(claims.existsByPolicyId(policyId)).thenReturn(false);

        assertThatThrownBy(() -> service.submit(policyId, new PolicyDtos.ClaimRequest("Death")))
                .isInstanceOf(DomainException.class)
                .satisfies(error -> assertThat(((DomainException) error).code())
                        .isEqualTo("POLICY_NOT_ACTIVE"));

        verify(claims, never()).save(any(Claim.class));
        verify(policies, never()).save(any(Policy.class));
    }

    @Test
    void rejectsDuplicateClaimBeforeCheckingStatus() {
        Policy policy = policy(PolicyStatus.ACTIVE);
        UUID policyId = policy.getId();
        when(policyService.requireOwned(policyId)).thenReturn(policy);
        when(claims.existsByPolicyId(policyId)).thenReturn(true);

        assertThatThrownBy(() -> service.submit(policyId, new PolicyDtos.ClaimRequest("Death")))
                .isInstanceOf(ConflictException.class)
                .satisfies(error -> assertThat(((ConflictException) error).code())
                        .isEqualTo("CLAIM_EXISTS"));

        verify(policyService, never()).totalPaid(any(UUID.class));
        verify(claims, never()).save(any(Claim.class));
    }

    @Test
    void requiresYearlyPremiumPaidForAllClaimTypes() {
        Policy policy = policy(PolicyStatus.ACTIVE);
        UUID policyId = policy.getId();
        when(policyService.requireOwned(policyId)).thenReturn(policy);
        when(claims.existsByPolicyId(policyId)).thenReturn(false);
        when(policyService.totalPaid(policyId)).thenReturn(new BigDecimal("360000.00"));

        assertThatThrownBy(() -> service.submit(policyId, new PolicyDtos.ClaimRequest("Death")))
                .isInstanceOf(DomainException.class)
                .satisfies(error -> assertThat(((DomainException) error).code())
                        .isEqualTo("ANNUAL_PREMIUM_UNPAID"));

        verify(claims, never()).save(any(Claim.class));
        verify(policies, never()).save(any(Policy.class));
    }

    @Test
    void maturityClaimRequiresTotalPremiumPaidInFull() {
        Policy policy = policy(PolicyStatus.ACTIVE);
        UUID policyId = policy.getId();
        when(policyService.requireOwned(policyId)).thenReturn(policy);
        when(claims.existsByPolicyId(policyId)).thenReturn(false);
        when(policyService.totalPaid(policyId)).thenReturn(new BigDecimal("4320000.00"));

        assertThatThrownBy(() -> service.submit(policyId, new PolicyDtos.ClaimRequest("Maturity")))
                .isInstanceOf(DomainException.class)
                .satisfies(error -> assertThat(((DomainException) error).code())
                        .isEqualTo("CLAIM_NOT_ELIGIBLE"));

        verify(claims, never()).save(any(Claim.class));
        verify(policies, never()).save(any(Policy.class));
    }

    @Test
    void deathClaimIsAcceptedOnceYearlyPremiumIsPaidEvenIfTotalIsOutstanding() {
        Policy policy = policy(PolicyStatus.ACTIVE);
        UUID policyId = policy.getId();
        when(policyService.requireOwned(policyId)).thenReturn(policy);
        when(claims.existsByPolicyId(policyId)).thenReturn(false);
        when(policyService.totalPaid(policyId)).thenReturn(new BigDecimal("4320000.00"));

        PolicyDtos.ClaimDto result = service.submit(policyId, new PolicyDtos.ClaimRequest("Death"));

        assertThat(result.status()).isEqualTo(ClaimStatus.SUBMITTED);
        assertThat(result.reason()).isEqualTo("Death");
        assertThat(result.submittedAt()).isNotNull();

        ArgumentCaptor<Claim> captor = ArgumentCaptor.forClass(Claim.class);
        verify(claims).save(captor.capture());
        Claim saved = captor.getValue();
        assertThat(saved.getPolicy()).isSameAs(policy);
        assertThat(saved.getStatus()).isEqualTo(ClaimStatus.SUBMITTED);
        assertThat(saved.getReason()).isEqualTo("Death");
        assertThat(saved.getSubmittedAt()).isNotNull();

        assertThat(policy.getStatus()).isEqualTo(PolicyStatus.CLAIMED);
        verify(policies).save(policy);
    }

    @Test
    void maturityClaimIsAcceptedWhenTotalPremiumIsPaidInFull() {
        Policy policy = policy(PolicyStatus.ACTIVE);
        UUID policyId = policy.getId();
        when(policyService.requireOwned(policyId)).thenReturn(policy);
        when(claims.existsByPolicyId(policyId)).thenReturn(false);
        when(policyService.totalPaid(policyId)).thenReturn(new BigDecimal("43200000.00"));

        PolicyDtos.ClaimDto result = service.submit(policyId, new PolicyDtos.ClaimRequest("Maturity"));

        assertThat(result.reason()).isEqualTo("Maturity");
        assertThat(policy.getStatus()).isEqualTo(PolicyStatus.CLAIMED);
        verify(claims).save(any(Claim.class));
        verify(policies).save(policy);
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
