package com.ig2.insurance.api;

import com.ig2.insurance.api.dto.ProductDtos;
import com.ig2.insurance.domain.rating.PremiumBreakdown;
import com.ig2.insurance.service.ProductCatalog;
import com.ig2.insurance.service.QuoteService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/products")
public class ProductController {

    private final ProductCatalog catalog;
    private final QuoteService quoteService;

    public ProductController(ProductCatalog catalog, QuoteService quoteService) {
        this.catalog = catalog;
        this.quoteService = quoteService;
    }

    @GetMapping
    public ProductDtos.ProductInfo product() {
        return catalog.endowment();
    }

    @PostMapping("/premium")
    public PremiumBreakdown premium(@Valid @RequestBody ProductDtos.PremiumRequest request) {
        return quoteService.calculate(request);
    }
}
