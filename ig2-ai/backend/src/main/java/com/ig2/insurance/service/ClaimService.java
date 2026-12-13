package com.ig2.insurance.service;

import com.ig2.insurance.api.dto.PolicyDtos;
import com.ig2.insurance.domain.claim.Claim;
import com.ig2.insurance.domain.claim.ClaimStatus;
import com.ig2.insurance.domain.policy.Policy;
import com.ig2.insurance.domain.policy.PolicyStatus;
import com.ig2.insurance.exception.DomainException;
import com.ig2.insurance.repository.ClaimRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class ClaimService {

    private final ClaimRepository claims;
    private final PolicyService policyService;

    public ClaimService(ClaimRepository claims, PolicyService policyService) {
        this.claims = claims;
        this.policyService = policyService;
    }

    @Transactional
    public PolicyDtos.ClaimDto submit(UUID policyId, PolicyDtos.ClaimRequest request) {
        Policy policy = policyService.requireOwned(policyId);
        if (policy.getStatus() != PolicyStatus.ACTIVE) {
            throw new DomainException("POLICY_NOT_ACTIVE", "Only active policies can be claimed");
        }

        Claim claim = new Claim();
        claim.setPolicy(policy);
        claim.setStatus(ClaimStatus.SUBMITTED);
        claim.setReason(request.reason().trim());
        claim.setSubmittedAt(Instant.now());
        claims.save(claim);

        return PolicyService.toClaim(claim);
    }
}
