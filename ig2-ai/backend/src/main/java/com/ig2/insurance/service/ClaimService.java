package com.ig2.insurance.service;

import com.ig2.insurance.api.dto.PolicyDtos;
import com.ig2.insurance.domain.claim.Claim;
import com.ig2.insurance.domain.claim.ClaimStatus;
import com.ig2.insurance.domain.policy.Policy;
import com.ig2.insurance.domain.policy.PolicyStatus;
import com.ig2.insurance.exception.ConflictException;
import com.ig2.insurance.exception.DomainException;
import com.ig2.insurance.repository.ClaimRepository;
import com.ig2.insurance.repository.PolicyRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class ClaimService {

    private final ClaimRepository claims;
    private final PolicyRepository policies;
    private final PolicyService policyService;

    public ClaimService(ClaimRepository claims, PolicyRepository policies, PolicyService policyService) {
        this.claims = claims;
        this.policies = policies;
        this.policyService = policyService;
    }

    @Transactional
    public PolicyDtos.ClaimDto submit(UUID policyId, PolicyDtos.ClaimRequest request) {
        Policy policy = policyService.requireOwned(policyId);

        // Legacy rule: one claim per policy, and a claimed policy is closed for further claims/payments.
        if (claims.existsByPolicyId(policyId)) {
            throw new ConflictException("CLAIM_EXISTS", "This policy is already claimed");
        }
        if (policy.getStatus() != PolicyStatus.ACTIVE) {
            throw new DomainException("POLICY_NOT_ACTIVE", "Only active policies can be claimed");
        }

        BigDecimal totalPaid = policyService.totalPaid(policyId);
        // Legacy claim rule: the yearly premium must be fully paid for every claim type.
        if (totalPaid.compareTo(policy.getAnnualPremium()) < 0) {
            throw new DomainException("ANNUAL_PREMIUM_UNPAID",
                    "Your policy's yearly premium has not been fully paid");
        }

        BigDecimal totalPremium = policy.getQuote().getTotalPremium();
        boolean fullyPaid = totalPaid.compareTo(totalPremium) >= 0;
        if ("Maturity".equals(request.reason()) && !fullyPaid) {
            throw new DomainException("CLAIM_NOT_ELIGIBLE",
                    "Maturity claims require the total premium to be paid in full");
        }

        Claim claim = new Claim();
        claim.setPolicy(policy);
        claim.setStatus(ClaimStatus.SUBMITTED);
        claim.setReason(request.reason());
        claim.setSubmittedAt(Instant.now());
        claims.save(claim);

        policy.setStatus(PolicyStatus.CLAIMED);
        policies.save(policy);

        return PolicyService.toClaim(claim);
    }
}
