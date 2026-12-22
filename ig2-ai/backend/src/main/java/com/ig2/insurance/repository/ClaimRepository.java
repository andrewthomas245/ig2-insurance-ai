package com.ig2.insurance.repository;

import com.ig2.insurance.domain.claim.Claim;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ClaimRepository extends JpaRepository<Claim, UUID> {

    List<Claim> findAllByPolicyIdOrderBySubmittedAtDesc(UUID policyId);

    boolean existsByPolicyId(UUID policyId);
}
