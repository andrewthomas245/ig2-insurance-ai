package com.ig2.insurance.service;

import com.ig2.insurance.api.dto.PolicyDtos;
import com.ig2.insurance.domain.policy.Policy;
import com.ig2.insurance.domain.policy.PolicyStatus;
import com.ig2.insurance.domain.quote.PaymentFrequency;
import com.ig2.insurance.domain.quote.Quote;
import com.ig2.insurance.domain.user.AppUser;
import com.ig2.insurance.exception.DomainException;
import com.ig2.insurance.exception.NotFoundException;
import com.ig2.insurance.repository.PolicyRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AdminPolicyServiceTest {

    @Mock
    private PolicyRepository policies;

    @Mock
    private PolicyService policyService;

    @InjectMocks
    private AdminPolicyService service;

    @Test
    void listsPendingPoliciesFirstThenNewestFirstWithinEachGroup() {
        Policy pendingOld = policy(PolicyStatus.PENDING, "IG2-PENDING-OLD", Instant.parse("2026-01-01T00:00:00Z"));
        Policy pendingNew = policy(PolicyStatus.PENDING, "IG2-PENDING-NEW", Instant.parse("2026-03-01T00:00:00Z"));
        Policy activeNew = policy(PolicyStatus.ACTIVE, "IG2-ACTIVE-NEW", Instant.parse("2026-04-01T00:00:00Z"));
        Policy claimedOld = policy(PolicyStatus.CLAIMED, "IG2-CLAIMED-OLD", Instant.parse("2026-02-01T00:00:00Z"));
        when(policies.findAllByOrderByCreatedAtDesc())
                .thenReturn(List.of(claimedOld, pendingOld, activeNew, pendingNew));
        when(policyService.totalPaid(any(UUID.class))).thenReturn(new BigDecimal("360000.00"));

        List<PolicyDtos.AdminPolicySummary> result = service.listPolicies();

        assertThat(result)
                .extracting(PolicyDtos.AdminPolicySummary::policyNumber)
                .containsExactly("IG2-PENDING-NEW", "IG2-PENDING-OLD", "IG2-ACTIVE-NEW", "IG2-CLAIMED-OLD");
        assertThat(result).allSatisfy(summary -> {
            assertThat(summary.ownerUsername()).isEqualTo("customer");
            assertThat(summary.ownerEmail()).isEqualTo("customer@example.com");
            assertThat(summary.totalPaid()).isEqualByComparingTo("360000.00");
        });
    }

    @Test
    void activatingPendingPolicySetsCoverDatesForTheQuoteTerm() {
        Policy pending = policy(PolicyStatus.PENDING, "IG2-PENDING", Instant.parse("2026-01-01T00:00:00Z"));
        when(policies.findById(pending.getId())).thenReturn(Optional.of(pending));
        when(policies.save(pending)).thenReturn(pending);
        when(policyService.totalPaid(pending.getId())).thenReturn(new BigDecimal("360000.00"));

        PolicyDtos.AdminPolicySummary activated =
                service.updateStatus(pending.getId(), PolicyStatus.ACTIVE);

        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        assertThat(activated.status()).isEqualTo(PolicyStatus.ACTIVE);
        assertThat(pending.getStatus()).isEqualTo(PolicyStatus.ACTIVE);
        assertThat(pending.getEffectiveDate()).isEqualTo(today);
        assertThat(pending.getEndDate()).isEqualTo(today.plusYears(10));
        verify(policies).save(pending);
    }

    @Test
    void activatingAlreadyActivePolicyIsIdempotentAndKeepsExistingDates() {
        Policy active = policy(PolicyStatus.ACTIVE, "IG2-ACTIVE", Instant.parse("2026-01-01T00:00:00Z"));
        LocalDate effective = LocalDate.of(2025, 6, 15);
        LocalDate end = LocalDate.of(2035, 6, 15);
        active.setEffectiveDate(effective);
        active.setEndDate(end);
        when(policies.findById(active.getId())).thenReturn(Optional.of(active));
        when(policies.save(active)).thenReturn(active);
        when(policyService.totalPaid(active.getId())).thenReturn(BigDecimal.ZERO);

        PolicyDtos.AdminPolicySummary result = service.updateStatus(active.getId(), PolicyStatus.ACTIVE);

        assertThat(result.status()).isEqualTo(PolicyStatus.ACTIVE);
        assertThat(active.getEffectiveDate()).isEqualTo(effective);
        assertThat(active.getEndDate()).isEqualTo(end);
    }

    @Test
    void activatingPolicyWithEffectiveDateButMissingEndDateFillsOnlyTheEndDate() {
        Policy pending = policy(PolicyStatus.PENDING, "IG2-PARTIAL", Instant.parse("2026-01-01T00:00:00Z"));
        LocalDate effective = LocalDate.of(2026, 2, 1);
        pending.setEffectiveDate(effective);
        when(policies.findById(pending.getId())).thenReturn(Optional.of(pending));
        when(policies.save(pending)).thenReturn(pending);
        when(policyService.totalPaid(pending.getId())).thenReturn(BigDecimal.ZERO);

        service.updateStatus(pending.getId(), PolicyStatus.ACTIVE);

        assertThat(pending.getEffectiveDate()).isEqualTo(effective);
        assertThat(pending.getEndDate()).isEqualTo(effective.plusYears(10));
    }

    @Test
    void rejectsTargetsOtherThanActiveWithoutLoadingThePolicy() {
        UUID id = UUID.randomUUID();

        assertThatThrownBy(() -> service.updateStatus(id, PolicyStatus.PENDING))
                .isInstanceOf(DomainException.class)
                .satisfies(error -> assertThat(((DomainException) error).code())
                        .isEqualTo("STATUS_CHANGE_NOT_ALLOWED"));
        assertThatThrownBy(() -> service.updateStatus(id, PolicyStatus.CLAIMED))
                .isInstanceOf(DomainException.class)
                .satisfies(error -> assertThat(((DomainException) error).code())
                        .isEqualTo("STATUS_CHANGE_NOT_ALLOWED"));

        verify(policies, never()).findById(any(UUID.class));
        verify(policies, never()).save(any(Policy.class));
    }

    @Test
    void cannotReactivateAClaimedPolicy() {
        Policy claimed = policy(PolicyStatus.CLAIMED, "IG2-CLAIMED", Instant.parse("2026-01-01T00:00:00Z"));
        when(policies.findById(claimed.getId())).thenReturn(Optional.of(claimed));

        assertThatThrownBy(() -> service.updateStatus(claimed.getId(), PolicyStatus.ACTIVE))
                .isInstanceOf(DomainException.class)
                .satisfies(error -> assertThat(((DomainException) error).code()).isEqualTo("POLICY_CLAIMED"));

        assertThat(claimed.getStatus()).isEqualTo(PolicyStatus.CLAIMED);
        verify(policies, never()).save(any(Policy.class));
    }

    @Test
    void unknownPolicyReturnsNotFound() {
        UUID id = UUID.randomUUID();
        when(policies.findById(id)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.updateStatus(id, PolicyStatus.ACTIVE))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining(id.toString());
    }

    private static Policy policy(PolicyStatus status, String policyNumber, Instant createdAt) {
        AppUser owner = new AppUser();
        owner.setUsername("customer");
        owner.setEmail("customer@example.com");

        Quote quote = new Quote();
        quote.setUser(owner);
        quote.setInsuredName("Test Insured");
        quote.setProductCode("ENDOWMENT");
        quote.setTermYears(10);
        quote.setPaymentFrequency(PaymentFrequency.MONTHLY);
        quote.setInstallmentPremium(new BigDecimal("360000.00"));
        quote.setTotalPremium(new BigDecimal("43200000.00"));

        Policy policy = new Policy();
        policy.setId(UUID.randomUUID());
        policy.setQuote(quote);
        policy.setPolicyNumber(policyNumber);
        policy.setStatus(status);
        policy.setAnnualPremium(new BigDecimal("4320000.00"));
        policy.setCreatedAt(createdAt);
        return policy;
    }
}
