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
     * Approval is the only status transition into ACTIVE; payments never activate.
     */
    @Transactional
    public PolicyDtos.AdminPolicySummary approve(UUID policyId) {
        Policy policy = policies.findById(policyId)
                .orElseThrow(() -> new NotFoundException("Policy not found: " + policyId));
        if (policy.getStatus() != PolicyStatus.PENDING) {
            throw new DomainException("POLICY_NOT_PENDING", "Only pending policies can be approved");
        }

        LocalDate start = LocalDate.now(ZoneOffset.UTC);
        policy.setStatus(PolicyStatus.ACTIVE);
        policy.setEffectiveDate(start);
        policy.setEndDate(start.plusYears(policy.getQuote().getTermYears()));
        policies.save(policy);
        return toAdminSummary(policy);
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
