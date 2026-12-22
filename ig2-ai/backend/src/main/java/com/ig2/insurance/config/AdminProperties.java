package com.ig2.insurance.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Optional bootstrap admin for non-local environments. Leave username/password
 * blank to disable. Local development seeds admin/admin1234 in LocalDataSeeder.
 */
@ConfigurationProperties(prefix = "app.admin")
public record AdminProperties(String username, String email, String password) {
}
