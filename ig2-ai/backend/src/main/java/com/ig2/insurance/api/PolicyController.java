package com.ig2.insurance.api;

import com.ig2.insurance.api.dto.PolicyDtos;
import com.ig2.insurance.service.ClaimService;
import com.ig2.insurance.service.PaymentService;
import com.ig2.insurance.service.PolicyService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/policies")
public class PolicyController {

    private final PolicyService policyService;
    private final PaymentService paymentService;
    private final ClaimService claimService;

    public PolicyController(PolicyService policyService,
                            PaymentService paymentService,
                            ClaimService claimService) {
        this.policyService = policyService;
        this.paymentService = paymentService;
        this.claimService = claimService;
    }

    @GetMapping
    public List<PolicyDtos.PolicySummary> list() {
        return policyService.list();
    }

    @GetMapping("/{id}")
    public PolicyDtos.PolicyDetail get(@PathVariable UUID id) {
        return policyService.get(id);
    }

    @GetMapping("/{id}/payments")
    public List<PolicyDtos.PaymentDto> payments(@PathVariable UUID id) {
        return policyService.payments(id);
    }

    @PostMapping("/{id}/payments")
    @ResponseStatus(HttpStatus.CREATED)
    public PolicyDtos.PaymentDto pay(@PathVariable UUID id,
                                     @Valid @RequestBody PolicyDtos.PaymentRequest request) {
        return paymentService.record(id, request);
    }

    @GetMapping("/{id}/claims")
    public List<PolicyDtos.ClaimDto> claims(@PathVariable UUID id) {
        return policyService.claims(id);
    }

    @PostMapping("/{id}/claims")
    @ResponseStatus(HttpStatus.CREATED)
    public PolicyDtos.ClaimDto submitClaim(@PathVariable UUID id,
                                           @Valid @RequestBody PolicyDtos.ClaimRequest request) {
        return claimService.submit(id, request);
    }
}
