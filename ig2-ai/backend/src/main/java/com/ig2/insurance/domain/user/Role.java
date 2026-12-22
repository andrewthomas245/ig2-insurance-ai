package com.ig2.insurance.domain.user;

/**
 * CUSTOMER owns quotes, policies, payments and claims.
 * ADMIN reviews pending policies in the admin portal and approves them.
 */
public enum Role {
    CUSTOMER,
    ADMIN
}
