package com.ig2.insurance.service;

import com.ig2.insurance.api.dto.AuthDtos;
import com.ig2.insurance.domain.user.AppUser;
import com.ig2.insurance.domain.user.Role;
import com.ig2.insurance.exception.ConflictException;
import com.ig2.insurance.exception.UnauthorizedException;
import com.ig2.insurance.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;

@Service
public class AuthService {

    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final CurrentUserService currentUser;

    public AuthService(UserRepository users,
                       PasswordEncoder passwordEncoder,
                       JwtService jwtService,
                       CurrentUserService currentUser) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.currentUser = currentUser;
    }

    @Transactional
    public AuthDtos.AuthResponse register(AuthDtos.RegisterRequest request) {
        if (users.existsByUsernameIgnoreCase(request.username())) {
            throw new ConflictException("USERNAME_TAKEN", "That username is already taken");
        }
        if (users.existsByEmailIgnoreCase(request.email())) {
            throw new ConflictException("EMAIL_TAKEN", "That email is already registered");
        }

        AppUser user = new AppUser();
        user.setUsername(request.username());
        user.setEmail(request.email().toLowerCase(Locale.ROOT));
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setRole(Role.CUSTOMER);
        users.save(user);

        return issue(user);
    }

    @Transactional(readOnly = true)
    public AuthDtos.AuthResponse login(AuthDtos.LoginRequest request) {
        AppUser user = users.findByUsernameIgnoreCase(request.username())
                .orElseThrow(() -> new UnauthorizedException("Invalid username or password"));

        if (!user.isEnabled() || !passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new UnauthorizedException("Invalid username or password");
        }
        return issue(user);
    }

    @Transactional(readOnly = true)
    public AuthDtos.UserResponse me() {
        return toResponse(currentUser.require());
    }

    private AuthDtos.AuthResponse issue(AppUser user) {
        JwtService.Token token = jwtService.issue(user);
        return new AuthDtos.AuthResponse(token.value(), "Bearer", token.expiresAt(), toResponse(user));
    }

    private static AuthDtos.UserResponse toResponse(AppUser user) {
        return new AuthDtos.UserResponse(user.getId(), user.getUsername(), user.getEmail(), user.getRole().name());
    }
}
