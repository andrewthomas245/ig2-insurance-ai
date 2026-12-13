package com.ig2.insurance.config;

import com.ig2.insurance.domain.user.AppUser;
import com.ig2.insurance.domain.user.Role;
import com.ig2.insurance.repository.PremiumRateRepository;
import com.ig2.insurance.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Local-only convenience: H2 has no Flyway migrations, so seed the same
 * premium_rate data and a demo account on first run.
 */
@Component
@Profile("local")
public class LocalDataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(LocalDataSeeder.class);

    private final JdbcTemplate jdbc;
    private final PremiumRateRepository rates;
    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;

    public LocalDataSeeder(JdbcTemplate jdbc,
                           PremiumRateRepository rates,
                           UserRepository users,
                           PasswordEncoder passwordEncoder) {
        this.jdbc = jdbc;
        this.rates = rates;
        this.users = users;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (rates.count() == 0) {
            ResourceDatabasePopulator populator = new ResourceDatabasePopulator(
                    new ClassPathResource("db/migration/V2__seed_premium_rates.sql"));
            populator.execute(jdbc.getDataSource());
            log.info("Seeded {} premium rate bands for local H2", rates.count());
        }

        if (users.count() == 0) {
            AppUser demo = new AppUser();
            demo.setUsername("demo");
            demo.setEmail("demo@example.com");
            demo.setPasswordHash(passwordEncoder.encode("demo1234"));
            demo.setRole(Role.CUSTOMER);
            users.save(demo);
            log.info("Local demo account created: demo / demo1234");
        }
    }
}
