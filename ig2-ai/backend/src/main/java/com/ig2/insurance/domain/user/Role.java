package com.ig2.insurance.domain.user;

/**
 * CUSTOMER owns quotes, policies, payments and claims.
 * ADMIN lists policies and can activate a pending policy manually (legacy flow).
 */
public enum Role {
    CUSTOMER,
    ADMIN
}
