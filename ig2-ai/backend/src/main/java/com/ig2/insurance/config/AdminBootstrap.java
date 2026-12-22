package com.ig2.insurance.config;

import com.ig2.insurance.domain.user.AppUser;
import com.ig2.insurance.domain.user.Role;
import com.ig2.insurance.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.util.Locale;

/**
 * Creates the first ADMIN account from APP_ADMIN_* configuration when configured.
 * Disabled when username or password is blank, so local demo seeding stays separate
 * and production never gets a default admin password from source.
 */
@Component
public class AdminBootstrap implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminBootstrap.class);

    private final AdminProperties properties;
    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;

    public AdminBootstrap(AdminProperties properties,
                          UserRepository users,
                          PasswordEncoder passwordEncoder) {
        this.properties = properties;
        this.users = users;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!StringUtils.hasText(properties.username()) || !StringUtils.hasText(properties.password())) {
            return;
        }

        String username = properties.username().trim();
        if (users.findByUsernameIgnoreCase(username).isPresent()) {
            return;
        }

        String email = StringUtils.hasText(properties.email())
                ? properties.email().trim().toLowerCase(Locale.ROOT)
                : username.toLowerCase(Locale.ROOT) + "@example.com";
        if (users.existsByEmailIgnoreCase(email)) {
            log.warn("Admin bootstrap skipped: email {} is already registered", email);
            return;
        }

        AppUser admin = new AppUser();
        admin.setUsername(username);
        admin.setEmail(email);
        admin.setPasswordHash(passwordEncoder.encode(properties.password()));
        admin.setRole(Role.ADMIN);
        users.save(admin);
        log.info("Bootstrap admin account '{}' created", username);
    }
}
