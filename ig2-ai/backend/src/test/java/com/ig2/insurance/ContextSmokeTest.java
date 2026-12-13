package com.ig2.insurance;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

/**
 * Verifies bean wiring (security, JWT, OpenAPI, repositories) without Docker.
 * The real Postgres schema is validated by ApplicationSmokeTest in CI.
 */
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:ig2;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.flyway.enabled=false",
        "app.jwt.secret=test-only-secret-0123456789abcdef0123456789"
})
class ContextSmokeTest {

    @Test
    void contextLoads() {
    }
}
