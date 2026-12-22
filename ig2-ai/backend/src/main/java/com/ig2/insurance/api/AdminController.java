package com.ig2.insurance.api;

import com.ig2.insurance.api.dto.PolicyDtos;
import com.ig2.insurance.service.AdminPolicyService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private final AdminPolicyService adminPolicyService;

    public AdminController(AdminPolicyService adminPolicyService) {
        this.adminPolicyService = adminPolicyService;
    }

    @GetMapping("/policies")
    public List<PolicyDtos.AdminPolicySummary> policies() {
        return adminPolicyService.listPolicies();
    }

    @PostMapping("/policies/{id}/approve")
    public PolicyDtos.AdminPolicySummary approve(@PathVariable UUID id) {
        return adminPolicyService.approve(id);
    }

    @PatchMapping("/policies/{id}/status")
    public PolicyDtos.AdminPolicySummary updateStatus(@PathVariable UUID id,
                                                      @Valid @RequestBody PolicyDtos.UpdatePolicyStatusRequest request) {
        return adminPolicyService.updateStatus(id, request.status());
    }
}
