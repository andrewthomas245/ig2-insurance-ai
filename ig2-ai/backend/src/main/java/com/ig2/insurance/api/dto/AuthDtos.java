package com.ig2.insurance.api.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

public final class AuthDtos {

    private AuthDtos() {
    }

    public record RegisterRequest(
            @NotBlank
            @Pattern(regexp = "^[A-Za-z0-9_]{3,30}$",
                    message = "username must be 3-30 characters: letters, numbers or underscore")
            String username,

            @NotBlank
            @Email
            @Size(max = 255)
            String email,

            @NotBlank
            @Size(min = 8, max = 72)
            @Pattern(regexp = "^(?=.*[A-Za-z])(?=.*\\d).+$",
                    message = "password must contain at least one letter and one number")
            String password
    ) {
    }

    public record LoginRequest(
            @NotBlank String username,
            @NotBlank String password
    ) {
    }

    public record UserResponse(
            UUID id,
            String username,
            String email,
            String role
    ) {
    }

    public record AuthResponse(
            String token,
            String tokenType,
            Instant expiresAt,
            UserResponse user
    ) {
    }
}
