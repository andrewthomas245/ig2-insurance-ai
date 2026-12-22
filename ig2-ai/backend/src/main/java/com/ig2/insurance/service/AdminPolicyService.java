package com.ig2.insurance.service;

import com.ig2.insurance.api.dto.PolicyDtos;
import com.ig2.insurance.domain.policy.Policy;
import com.ig2.insurance.domain.policy.PolicyStatus;
import com.ig2.insurance.domain.quote.Quote;
import com.ig2.insurance.domain.user.AppUser;
import com.ig2.insurance.exception.DomainException;
import com.ig2.insurance.exception.NotFoundException;
import com.ig2.insurance.repository.PolicyRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/**
 * Admin-portal operations. Access is restricted to ADMIN by SecurityConfig
 * (/api/admin/**) and method security on AdminController.
 */
@Service
@Transactional(readOnly = true)
public class AdminPolicyService {

    private final PolicyRepository policies;
    private final PolicyService policyService;

    public AdminPolicyService(PolicyRepository policies, PolicyService policyService) {
        this.policies = policies;
        this.policyService = policyService;
    }

    /** All policies, pending first, then newest first. */
    public List<PolicyDtos.AdminPolicySummary> listPolicies() {
        return policies.findAllByOrderByCreatedAtDesc().stream()
                .sorted(Comparator
                        .comparing((Policy policy) -> policy.getStatus() != PolicyStatus.PENDING)
                        .thenComparing(Policy::getCreatedAt, Comparator.reverseOrder()))
                .map(this::toAdminSummary)
                .toList();
    }

    /**
     * Approve a pending policy: PENDING -> ACTIVE and start the cover period.
     * This is the strict one-click approval path; dates are set on approval.
     */
    @Transactional
    public PolicyDtos.AdminPolicySummary approve(UUID policyId) {
        Policy policy = requirePolicy(policyId);
        if (policy.getStatus() != PolicyStatus.PENDING) {
            throw new DomainException("POLICY_NOT_PENDING", "Only pending policies can be approved");
        }
        return applyStatus(policy, PolicyStatus.ACTIVE);
    }

    /**
     * Manual admin override, replacing the archived app's direct policystatus column edit.
     * Any transition is allowed; only the status and the relevant cover dates are changed:
     * PENDING clears dates, ACTIVE fills missing dates, CLAIMED preserves existing dates and
     * does not fabricate a claim record. Payments/claims then follow the current status.
     */
    @Transactional
    public PolicyDtos.AdminPolicySummary updateStatus(UUID policyId, PolicyStatus target) {
        Objects.requireNonNull(target, "status is required");
        Policy policy = requirePolicy(policyId);
        return applyStatus(policy, target);
    }

    private PolicyDtos.AdminPolicySummary applyStatus(Policy policy, PolicyStatus target) {
        switch (target) {
            case PENDING -> {
                policy.setStatus(PolicyStatus.PENDING);
                policy.setEffectiveDate(null);
                policy.setEndDate(null);
            }
            case ACTIVE -> {
                policy.setStatus(PolicyStatus.ACTIVE);
                if (policy.getEffectiveDate() == null) {
                    LocalDate start = LocalDate.now(ZoneOffset.UTC);
                    policy.setEffectiveDate(start);
                    policy.setEndDate(start.plusYears(policy.getQuote().getTermYears()));
                } else if (policy.getEndDate() == null) {
                    policy.setEndDate(policy.getEffectiveDate().plusYears(policy.getQuote().getTermYears()));
                }
            }
            case CLAIMED -> policy.setStatus(PolicyStatus.CLAIMED);
        }
        policies.save(policy);
        return toAdminSummary(policy);
    }

    private Policy requirePolicy(UUID policyId) {
        return policies.findById(policyId)
                .orElseThrow(() -> new NotFoundException("Policy not found: " + policyId));
    }

    private PolicyDtos.AdminPolicySummary toAdminSummary(Policy policy) {
        Quote quote = policy.getQuote();
        AppUser owner = quote.getUser();
        return new PolicyDtos.AdminPolicySummary(
                policy.getId(),
                policy.getPolicyNumber(),
                policy.getStatus(),
                quote.getInsuredName(),
                quote.getProductCode(),
                policy.getEffectiveDate(),
                policy.getEndDate(),
                quote.getTermYears(),
                quote.getPaymentFrequency(),
                policy.getAnnualPremium(),
                quote.getInstallmentPremium(),
                quote.getTotalPremium(),
                policyService.totalPaid(policy.getId()),
                quote.getId(),
                owner.getUsername(),
                owner.getEmail(),
                policy.getCreatedAt()
        );
    }
}
