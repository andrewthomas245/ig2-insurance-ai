package com.ig2.insurance.service;

import com.ig2.insurance.config.JwtProperties;
import com.ig2.insurance.domain.user.AppUser;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;

@Service
public class JwtService {

    private final JwtEncoder encoder;
    private final JwtProperties properties;

    public JwtService(JwtEncoder encoder, JwtProperties properties) {
        this.encoder = encoder;
        this.properties = properties;
    }

    public Token issue(AppUser user) {
        Instant now = Instant.now();
        Duration ttl = properties.ttl() == null ? Duration.ofHours(12) : properties.ttl();
        Instant expiresAt = now.plus(ttl);

        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("ig2-insurance-ai")
                .subject(user.getUsername())
                .claim("uid", user.getId().toString())
                .claim("role", user.getRole().name())
                .issuedAt(now)
                .expiresAt(expiresAt)
                .build();

        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).keyId("ig2-hs256").build();
        Jwt jwt = encoder.encode(JwtEncoderParameters.from(header, claims));
        return new Token(jwt.getTokenValue(), expiresAt);
    }

    public record Token(String value, Instant expiresAt) {
    }
}
