package com.ig2.insurance.service;

import com.ig2.insurance.domain.user.AppUser;
import com.ig2.insurance.exception.UnauthorizedException;
import com.ig2.insurance.repository.UserRepository;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

@Service
public class CurrentUserService {

    private final UserRepository users;

    public CurrentUserService(UserRepository users) {
        this.users = users;
    }

    public AppUser require() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null
                || !authentication.isAuthenticated()
                || authentication instanceof AnonymousAuthenticationToken) {
            throw new UnauthorizedException("Authentication required");
        }
        return users.findByUsernameIgnoreCase(authentication.getName())
                .orElseThrow(() -> new UnauthorizedException("Unknown user"));
    }
}
