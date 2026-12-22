package com.ig2.insurance.service;

import com.ig2.insurance.api.dto.ProductDtos;
import com.ig2.insurance.api.dto.QuoteDtos;
import com.ig2.insurance.domain.policy.Policy;
import com.ig2.insurance.domain.quote.Address;
import com.ig2.insurance.domain.quote.Beneficiary;
import com.ig2.insurance.domain.quote.PaymentFrequency;
import com.ig2.insurance.domain.quote.Quote;
import com.ig2.insurance.domain.quote.QuoteStatus;
import com.ig2.insurance.domain.rating.PremiumBreakdown;
import com.ig2.insurance.domain.user.AppUser;
import com.ig2.insurance.exception.DomainException;
import com.ig2.insurance.exception.NotFoundException;
import com.ig2.insurance.repository.PolicyRepository;
import com.ig2.insurance.repository.QuoteRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class QuoteService {

    private final QuoteRepository quotes;
    private final PolicyRepository policies;
    private final PremiumCalculator calculator;
    private final ProductCatalog catalog;
    private final CurrentUserService currentUser;

    public QuoteService(QuoteRepository quotes,
                        PolicyRepository policies,
                        PremiumCalculator calculator,
                        ProductCatalog catalog,
                        CurrentUserService currentUser) {
        this.quotes = quotes;
        this.policies = policies;
        this.calculator = calculator;
        this.catalog = catalog;
        this.currentUser = currentUser;
    }

    public PremiumBreakdown calculate(ProductDtos.PremiumRequest request) {
        String productCode = catalog.get(request.productCode()).code();
        return calculator.calculate(productCode, request.age(), request.termYears(), request.sumInsured());
    }

    @Transactional
    public QuoteDtos.Detail create(QuoteDtos.CreateRequest request) {
        AppUser user = currentUser.require();
        Quote quote = new Quote();
        quote.setUser(user);
        apply(quote, request);
        quotes.save(quote);
        return toDetail(quote, Optional.empty());
    }

    /**
     * Edit a quote while no policy has been issued for it (legacy: edit allowed until
     * "Buy Policy"). Premium and beneficiaries are recalculated/replaced and the quote
     * stays in DRAFT.
     */
    @Transactional
    public QuoteDtos.Detail update(UUID id, QuoteDtos.CreateRequest request) {
        Quote quote = requireOwned(id);
        if (policies.existsByQuoteId(id)) {
            throw new DomainException("QUOTE_HAS_POLICY", "This quote can't be edited because a policy already exists for it");
        }
        if (quote.getStatus() != QuoteStatus.DRAFT) {
            throw new DomainException("QUOTE_NOT_DRAFT", "Only draft quotes can be edited");
        }
        apply(quote, request);
        quotes.save(quote);
        return toDetail(quote, Optional.empty());
    }

    private void apply(Quote quote, QuoteDtos.CreateRequest request) {
        String productCode = catalog.get(request.productCode()).code();
        int age = Period.between(request.dateOfBirth(), LocalDate.now(ZoneOffset.UTC)).getYears();
        PremiumBreakdown premium = calculator.calculate(productCode, age, request.termYears(), request.sumInsured());

        quote.setProductCode(productCode);
        quote.setInsuredName(request.insuredName());
        quote.setGender(request.gender());
        quote.setFatherName(request.fatherName());
        quote.setDateOfBirth(request.dateOfBirth());
        quote.setAgeAtEntry(age);
        quote.setNrc(request.nrc());
        quote.setOccupation(request.occupation());
        quote.setContactPhone(request.contactPhone());
        quote.setAddress(new Address(
                request.address().residenceNo(),
                request.address().roadStreet(),
                request.address().township(),
                request.address().city()
        ));
        List<Beneficiary> beneficiaries = request.beneficiaries().stream()
                .map(QuoteService::toBeneficiary)
                .toList();
        quote.setBeneficiaries(new ArrayList<>(beneficiaries));
        quote.setSumInsured(request.sumInsured());
        quote.setTermYears(request.termYears());
        quote.setPaymentFrequency(request.paymentFrequency());
        quote.setAnnualRate(premium.annualRate());
        quote.setAnnualPremium(premium.annualPremium());
        quote.setInstallmentPremium(installment(premium, request.paymentFrequency()));
        quote.setTotalPremium(premium.totalPremium());
        quote.setStatus(QuoteStatus.DRAFT);
    }

    public List<QuoteDtos.Summary> list() {
        AppUser user = currentUser.require();
        return quotes.findAllByUserIdOrderByCreatedAtDesc(user.getId()).stream()
                .map(QuoteService::toSummary)
                .toList();
    }

    public QuoteDtos.Detail get(UUID id) {
        Quote quote = requireOwned(id);
        return toDetail(quote, policies.findByQuoteId(id));
    }

    @Transactional
    public void delete(UUID id) {
        Quote quote = requireOwned(id);
        if (policies.existsByQuoteId(id)) {
            throw new DomainException("QUOTE_HAS_POLICY",
                    "This quote can't be deleted as there is a policy already created with this quote");
        }
        if (quote.getStatus() != QuoteStatus.DRAFT) {
            throw new DomainException("QUOTE_NOT_DRAFT", "Only draft quotes can be deleted");
        }
        quote.setDeletedAt(Instant.now());
        quotes.save(quote);
    }

    public Quote requireOwned(UUID id) {
        AppUser user = currentUser.require();
        return quotes.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new NotFoundException("Quote not found: " + id));
    }

    private static BigDecimal installment(PremiumBreakdown premium, PaymentFrequency frequency) {
        return switch (frequency) {
            case MONTHLY -> premium.monthlyPremium();
            case QUARTERLY -> premium.quarterlyPremium();
            case SEMI_ANNUAL -> premium.semiAnnualPremium();
            case ANNUAL -> premium.annualPremium();
        };
    }

    private static QuoteDtos.Summary toSummary(Quote quote) {
        return new QuoteDtos.Summary(
                quote.getId(),
                quote.getInsuredName(),
                quote.getProductCode(),
                quote.getSumInsured(),
                quote.getTermYears(),
                quote.getPaymentFrequency(),
                quote.getAnnualPremium(),
                quote.getStatus(),
                toBeneficiaryDtos(quote.getBeneficiaries()),
                quote.getCreatedAt()
        );
    }

    private static QuoteDtos.Detail toDetail(Quote quote, Optional<Policy> policy) {
        Address address = quote.getAddress();

        return new QuoteDtos.Detail(
                quote.getId(),
                quote.getProductCode(),
                quote.getInsuredName(),
                quote.getGender(),
                quote.getFatherName(),
                quote.getDateOfBirth(),
                quote.getAgeAtEntry(),
                quote.getNrc(),
                quote.getOccupation(),
                quote.getContactPhone(),
                new QuoteDtos.AddressDto(
                        address.getResidenceNo(),
                        address.getRoadStreet(),
                        address.getTownship(),
                        address.getCity()
                ),
                toBeneficiaryDtos(quote.getBeneficiaries()),
                quote.getSumInsured(),
                quote.getTermYears(),
                quote.getPaymentFrequency(),
                quote.getAnnualRate(),
                quote.getAnnualPremium(),
                quote.getInstallmentPremium(),
                quote.getTotalPremium(),
                quote.getStatus(),
                quote.getCreatedAt(),
                policy.map(p -> new QuoteDtos.PolicyRef(p.getId(), p.getPolicyNumber(), p.getStatus())).orElse(null)
        );
    }

    private static Beneficiary toBeneficiary(QuoteDtos.BeneficiaryDto dto) {
        return new Beneficiary(
                dto.name(),
                dto.gender(),
                dto.nrc(),
                dto.relationship(),
                dto.phone(),
                dto.address()
        );
    }

    private static List<QuoteDtos.BeneficiaryDto> toBeneficiaryDtos(List<Beneficiary> beneficiaries) {
        return beneficiaries.stream()
                .map(beneficiary -> new QuoteDtos.BeneficiaryDto(
                        beneficiary.getName(),
                        beneficiary.getGender(),
                        beneficiary.getNrc(),
                        beneficiary.getRelationship(),
                        beneficiary.getPhone(),
                        beneficiary.getAddress()
                ))
                .toList();
    }
}
