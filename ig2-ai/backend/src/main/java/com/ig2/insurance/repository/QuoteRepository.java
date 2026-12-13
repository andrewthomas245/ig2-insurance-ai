package com.ig2.insurance.repository;

import com.ig2.insurance.domain.quote.Quote;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface QuoteRepository extends JpaRepository<Quote, UUID> {

    List<Quote> findAllByUserIdOrderByCreatedAtDesc(UUID userId);

    Optional<Quote> findByIdAndUserId(UUID id, UUID userId);
}
