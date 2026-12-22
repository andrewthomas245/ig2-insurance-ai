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
     * Admin activation: the only admin mutation is moving a policy to ACTIVE,
     * mirroring the legacy flow where cover activation is the only staff action.
     * PENDING (or already ACTIVE) policies become ACTIVE with cover dates filled when
     * missing; CLAIMED policies cannot be reopened.
     */
    @Transactional
    public PolicyDtos.AdminPolicySummary updateStatus(UUID policyId, PolicyStatus target) {
        if (target != PolicyStatus.ACTIVE) {
            throw new DomainException("STATUS_CHANGE_NOT_ALLOWED", "Admin can only set a policy to ACTIVE");
        }
        Policy policy = requirePolicy(policyId);
        if (policy.getStatus() == PolicyStatus.CLAIMED) {
            throw new DomainException("POLICY_CLAIMED", "A claimed policy cannot be activated");
        }

        policy.setStatus(PolicyStatus.ACTIVE);
        if (policy.getEffectiveDate() == null) {
            LocalDate start = LocalDate.now(ZoneOffset.UTC);
            policy.setEffectiveDate(start);
            policy.setEndDate(start.plusYears(policy.getQuote().getTermYears()));
        } else if (policy.getEndDate() == null) {
            policy.setEndDate(policy.getEffectiveDate().plusYears(policy.getQuote().getTermYears()));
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
