package com.ig2.insurance.repository;

import com.ig2.insurance.domain.policy.Policy;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PolicyRepository extends JpaRepository<Policy, UUID> {

    List<Policy> findAllByQuoteUserIdOrderByCreatedAtDesc(UUID userId);

    List<Policy> findAllByOrderByCreatedAtDesc();

    Optional<Policy> findByIdAndQuoteUserId(UUID id, UUID userId);

    Optional<Policy> findByQuoteId(UUID quoteId);

    boolean existsByQuoteId(UUID quoteId);
}
