package com.ig2.insurance.service;

import com.ig2.insurance.api.dto.ProductDtos;
import com.ig2.insurance.domain.quote.PaymentFrequency;
import com.ig2.insurance.domain.rating.PremiumBreakdown;
import com.ig2.insurance.exception.DomainException;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class ProductCatalog {

    public static final String ENDOWMENT = "ENDOWMENT";

    public ProductDtos.ProductInfo endowment() {
        return new ProductDtos.ProductInfo(
                ENDOWMENT,
                "Short-Term Endowment Life",
                "Endowment life cover with 5, 7 or 10 year terms and monthly, quarterly, semi-annual or annual premiums.",
                List.of(5, 7, 10),
                List.of(PaymentFrequency.values()),
                10,
                60,
                PremiumBreakdown.CURRENCY
        );
    }

    public ProductDtos.ProductInfo get(String productCode) {
        if (!ENDOWMENT.equalsIgnoreCase(productCode)) {
            throw new DomainException("UNKNOWN_PRODUCT", "Unknown product: " + productCode);
        }
        return endowment();
    }
}
