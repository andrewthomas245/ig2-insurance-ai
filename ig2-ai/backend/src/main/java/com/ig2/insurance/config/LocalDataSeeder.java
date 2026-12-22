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
 * premium_rate data plus customer and admin demo accounts on startup when missing.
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

        ensureRoleColumnStoresAdmin();

        seedUser("demo", "demo@example.com", "demo1234", Role.CUSTOMER,
                "Local demo account created: demo / demo1234");
        seedUser("admin", "admin@example.com", "admin1234", Role.ADMIN,
                "Local admin account created: admin / admin1234");
    }

    /**
     * Older local H2 files were created when {@code Role} only had {@code CUSTOMER}, which
     * Hibernate 7 mapped to an H2 ENUM column. {@code ddl-auto=update} does not widen that
     * enum, so convert it to the varchar(20) shape used by Postgres/Flyway before seeding.
     */
    private void ensureRoleColumnStoresAdmin() {
        Integer enumColumns = jdbc.queryForObject(
                "select count(*) from information_schema.columns "
                        + "where table_name = 'APP_USER' and column_name = 'ROLE' and data_type = 'ENUM'",
                Integer.class);
        if (enumColumns != null && enumColumns > 0) {
            jdbc.execute("alter table app_user alter column role set data type varchar(20)");
            log.info("Migrated local H2 app_user.role column from ENUM to varchar(20)");
        }
    }

    private void seedUser(String username, String email, String password, Role role, String message) {
        if (users.findByUsernameIgnoreCase(username).isPresent()) {
            return;
        }
        AppUser user = new AppUser();
        user.setUsername(username);
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(password));
        user.setRole(role);
        users.save(user);
        log.info(message);
    }
}
