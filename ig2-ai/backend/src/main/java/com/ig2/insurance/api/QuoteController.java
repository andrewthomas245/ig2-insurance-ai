package com.ig2.insurance.api;

import com.ig2.insurance.api.dto.PolicyDtos;
import com.ig2.insurance.api.dto.QuoteDtos;
import com.ig2.insurance.service.PolicyService;
import com.ig2.insurance.service.QuoteService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/quotes")
public class QuoteController {

    private final QuoteService quoteService;
    private final PolicyService policyService;

    public QuoteController(QuoteService quoteService, PolicyService policyService) {
        this.quoteService = quoteService;
        this.policyService = policyService;
    }

    @GetMapping
    public List<QuoteDtos.Summary> list() {
        return quoteService.list();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public QuoteDtos.Detail create(@Valid @RequestBody QuoteDtos.CreateRequest request) {
        return quoteService.create(request);
    }

    @GetMapping("/{id}")
    public QuoteDtos.Detail get(@PathVariable UUID id) {
        return quoteService.get(id);
    }

    @PutMapping("/{id}")
    public QuoteDtos.Detail update(@PathVariable UUID id,
                                   @Valid @RequestBody QuoteDtos.CreateRequest request) {
        return quoteService.update(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) {
        quoteService.delete(id);
    }

    @PostMapping("/{id}/confirm")
    @ResponseStatus(HttpStatus.CREATED)
    public PolicyDtos.PolicySummary confirm(@PathVariable UUID id,
                                             @Valid @RequestBody QuoteDtos.ConfirmRequest request) {
        return policyService.issue(id, request.paymentMethod());
    }
}
