package com.ig2.insurance.domain.user;

/**
 * CUSTOMER owns quotes, policies, payments and claims.
 * ADMIN reviews pending policies and can approve or manually override policy status.
 */
public enum Role {
    CUSTOMER,
    ADMIN
}
