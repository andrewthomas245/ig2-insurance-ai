package com.ig2.insurance.service;

import com.ig2.insurance.api.dto.PolicyDtos;
import com.ig2.insurance.domain.claim.Claim;
import com.ig2.insurance.domain.payment.Payment;
import com.ig2.insurance.domain.payment.PaymentMethod;
import com.ig2.insurance.domain.payment.PaymentStatus;
import com.ig2.insurance.domain.policy.Policy;
import com.ig2.insurance.domain.policy.PolicyStatus;
import com.ig2.insurance.domain.quote.Quote;
import com.ig2.insurance.domain.quote.QuoteStatus;
import com.ig2.insurance.domain.user.AppUser;
import com.ig2.insurance.exception.ConflictException;
import com.ig2.insurance.exception.DomainException;
import com.ig2.insurance.exception.NotFoundException;
import com.ig2.insurance.repository.ClaimRepository;
import com.ig2.insurance.repository.PaymentRepository;
import com.ig2.insurance.repository.PolicyRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Year;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class PolicyService {

    private final PolicyRepository policies;
    private final PaymentRepository payments;
    private final ClaimRepository claims;
    private final QuoteService quoteService;
    private final CurrentUserService currentUser;

    public PolicyService(PolicyRepository policies,
                         PaymentRepository payments,
                         ClaimRepository claims,
                         QuoteService quoteService,
                         CurrentUserService currentUser) {
        this.policies = policies;
        this.payments = payments;
        this.claims = claims;
        this.quoteService = quoteService;
        this.currentUser = currentUser;
    }

    @Transactional
    public PolicyDtos.PolicySummary issue(UUID quoteId, PaymentMethod firstPaymentMethod) {
        Quote quote = quoteService.requireOwned(quoteId);
        if (policies.existsByQuoteId(quoteId)) {
            throw new ConflictException("POLICY_EXISTS", "There is a policy already created with this quote");
        }
        if (quote.getStatus() != QuoteStatus.DRAFT) {
            throw new DomainException("QUOTE_NOT_DRAFT", "Only draft quotes can be confirmed");
        }

        Policy policy = new Policy();
        policy.setQuote(quote);
        policy.setPolicyNumber("IG2-%d-%s".formatted(
                Year.now(ZoneOffset.UTC).getValue(),
                UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT)
        ));
        policy.setStatus(PolicyStatus.PENDING);
        policy.setAnnualPremium(quote.getAnnualPremium());
        policies.save(policy);

        // Legacy createPolicy rule: the first installment is recorded with the policy.
        // Paying at least the full yearly premium (an annual plan) activates cover immediately.
        BigDecimal firstPaymentAmount = quote.getInstallmentPremium();
        Payment firstPayment = new Payment();
        firstPayment.setPolicy(policy);
        firstPayment.setAmount(firstPaymentAmount);
        firstPayment.setMethod(firstPaymentMethod);
        firstPayment.setStatus(PaymentStatus.RECORDED);
        firstPayment.setReference("FIRST-" + policy.getPolicyNumber());
        firstPayment.setPaidAt(Instant.now());
        payments.save(firstPayment);

        if (firstPaymentAmount.compareTo(policy.getAnnualPremium()) >= 0) {
            activate(policy);
        }

        quote.setStatus(QuoteStatus.POLICY_ISSUED);
        return toSummary(policy, firstPaymentAmount);
    }

    /**
     * Legacy activation rule: cover starts when total paid reaches the yearly premium.
     * Used at policy creation (annual first installment) and when later payments cross
     * the yearly threshold while the policy is PENDING.
     */
    @Transactional
    public void activate(Policy policy) {
        LocalDate start = LocalDate.now(ZoneOffset.UTC);
        policy.setStatus(PolicyStatus.ACTIVE);
        policy.setEffectiveDate(start);
        policy.setEndDate(start.plusYears(policy.getQuote().getTermYears()));
        policies.save(policy);
    }

    public List<PolicyDtos.PolicySummary> list() {
        AppUser user = currentUser.require();
        return policies.findAllByQuoteUserIdOrderByCreatedAtDesc(user.getId()).stream()
                .map(policy -> toSummary(policy, totalPaid(policy.getId())))
                .toList();
    }

    public PolicyDtos.PolicyDetail get(UUID id) {
        Policy policy = requireOwned(id);
        return toDetail(policy);
    }

    public Policy requireOwned(UUID id) {
        AppUser user = currentUser.require();
        return policies.findByIdAndQuoteUserId(id, user.getId())
                .orElseThrow(() -> new NotFoundException("Policy not found: " + id));
    }

    public List<PolicyDtos.PaymentDto> payments(UUID policyId) {
        requireOwned(policyId);
        return payments.findAllByPolicyIdOrderByPaidAtDesc(policyId).stream()
                .map(PolicyService::toPayment)
                .toList();
    }

    public List<PolicyDtos.ClaimDto> claims(UUID policyId) {
        requireOwned(policyId);
        return claims.findAllByPolicyIdOrderBySubmittedAtDesc(policyId).stream()
                .map(PolicyService::toClaim)
                .toList();
    }

    BigDecimal totalPaid(UUID policyId) {
        BigDecimal paid = payments.sumAmountByPolicyId(policyId);
        return paid == null ? BigDecimal.ZERO : paid;
    }

    private PolicyDtos.PolicyDetail toDetail(Policy policy) {
        Quote quote = policy.getQuote();
        return new PolicyDtos.PolicyDetail(
                policy.getId(),
                policy.getPolicyNumber(),
                policy.getStatus(),
                quote.getInsuredName(),
                quote.getProductCode(),
                policy.getEffectiveDate(),
                policy.getEndDate(),
                policy.getAnnualPremium(),
                quote.getInstallmentPremium(),
                quote.getTotalPremium(),
                totalPaid(policy.getId()),
                quote.getId(),
                quote.getTermYears(),
                quote.getPaymentFrequency(),
                payments.findAllByPolicyIdOrderByPaidAtDesc(policy.getId()).stream()
                        .map(PolicyService::toPayment)
                        .toList(),
                claims.findAllByPolicyIdOrderBySubmittedAtDesc(policy.getId()).stream()
                        .map(PolicyService::toClaim)
                        .toList(),
                policy.getCreatedAt()
        );
    }

    private static PolicyDtos.PolicySummary toSummary(Policy policy, BigDecimal totalPaid) {
        Quote quote = policy.getQuote();
        return new PolicyDtos.PolicySummary(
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
                totalPaid,
                policy.getCreatedAt()
        );
    }

    static PolicyDtos.PaymentDto toPayment(Payment payment) {
        return new PolicyDtos.PaymentDto(
                payment.getId(),
                payment.getAmount(),
                payment.getMethod(),
                payment.getStatus(),
                payment.getReference(),
                payment.getPaidAt()
        );
    }

    static PolicyDtos.ClaimDto toClaim(Claim claim) {
        return new PolicyDtos.ClaimDto(
                claim.getId(),
                claim.getStatus(),
                claim.getReason(),
                claim.getSubmittedAt(),
                claim.getReviewedAt(),
                claim.getApprovedAmount(),
                claim.getDecisionNote()
        );
    }
}
