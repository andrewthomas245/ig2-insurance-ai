package com.ig2.insurance;

import com.ig2.insurance.domain.rating.PremiumRate;
import com.ig2.insurance.repository.PremiumRateRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;

import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "spring.datasource.url=jdbc:h2:mem:ig2api;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
                "spring.datasource.driver-class-name=org.h2.Driver",
                "spring.datasource.username=sa",
                "spring.datasource.password=",
                "spring.jpa.hibernate.ddl-auto=create-drop",
                "spring.flyway.enabled=false",
                "app.jwt.secret=test-only-secret-0123456789abcdef0123456789"
        }
)
class ApiIntegrationTest {

    private static final String QUOTE_JSON = """
            {
              "productCode": "ENDOWMENT",
              "sumInsured": 50000000,
              "termYears": 10,
              "paymentFrequency": "ANNUAL",
              "insuredName": "Test User",
              "gender": "MALE",
              "dateOfBirth": "1996-01-01",
              "nrc": "12/ABC(N)123456",
              "occupation": "Engineer",
              "contactPhone": "+959123456789",
              "address": {
                "residenceNo": "1",
                "roadStreet": "Main Road",
                "township": "Hlaing",
                "city": "Yangon"
              },
              "beneficiary": {
                "name": "Test Beneficiary",
                "gender": "FEMALE",
                "relationship": "Spouse"
              }
            }
            """;

    @Value("${local.server.port}")
    private int port;

    @Autowired
    private PremiumRateRepository rates;

    private final HttpClient client = HttpClient.newHttpClient();

    @BeforeEach
    void seedRate() {
        if (rates.findRate("ENDOWMENT", 10, 30).isEmpty()) {
            PremiumRate rate = new PremiumRate();
            rate.setProductCode("ENDOWMENT");
            rate.setTermYears(10);
            rate.setAgeMin(10);
            rate.setAgeMax(80);
            rate.setAnnualRate(new BigDecimal("0.086400"));
            rates.save(rate);
        }
    }

    @Test
    void fullQuoteToClaimFlow() throws Exception {
        String token = register("flow");

        HttpResponse<String> quote = send("POST", "/api/quotes", QUOTE_JSON, token);
        assertThat(quote.statusCode()).isEqualTo(201);
        String quoteId = jsonString(quote.body(), "id");

        HttpResponse<String> policy = send("POST", "/api/quotes/" + quoteId + "/confirm", null, token);
        assertThat(policy.statusCode()).isEqualTo(201);
        assertThat(policy.body()).contains("\"status\":\"PENDING\"");
        String policyId = jsonString(policy.body(), "id");
        String policyNumber = jsonString(policy.body(), "policyNumber");

        HttpResponse<String> payment = send("POST", "/api/policies/" + policyId + "/payments", """
                {"amount":4320000.00,"method":"CARD","reference":"PAY-%s"}
                """.formatted(UUID.randomUUID()), token);
        assertThat(payment.statusCode()).isEqualTo(201);

        HttpResponse<String> active = send("GET", "/api/policies/" + policyId, null, token);
        assertThat(active.statusCode()).isEqualTo(200);
        assertThat(active.body()).contains("\"policyNumber\":\"%s\"".formatted(policyNumber));
        assertThat(active.body()).contains("\"status\":\"ACTIVE\"");
        assertThat(active.body()).contains("4320000");

        HttpResponse<String> claim = send("POST", "/api/policies/" + policyId + "/claims", """
                {"reason":"Hospitalisation after a road accident"}
                """, token);
        assertThat(claim.statusCode()).isEqualTo(201);
        assertThat(claim.body()).contains("\"status\":\"SUBMITTED\"");
    }

    @Test
    void cannotReadAnotherUsersQuote() throws Exception {
        String ownerToken = register("owner");
        HttpResponse<String> quote = send("POST", "/api/quotes", QUOTE_JSON, ownerToken);
        assertThat(quote.statusCode()).isEqualTo(201);
        String quoteId = jsonString(quote.body(), "id");

        String otherToken = register("other");
        HttpResponse<String> attempt = send("GET", "/api/quotes/" + quoteId, null, otherToken);

        assertThat(attempt.statusCode()).isEqualTo(404);
    }

    private String register(String prefix) throws Exception {
        String username = prefix + UUID.randomUUID().toString().substring(0, 8);
        String body = """
                {"username":"%s","email":"%s@example.com","password":"Passw0rd123"}
                """.formatted(username, username);

        HttpResponse<String> response = send("POST", "/api/auth/register", body, null);
        assertThat(response.statusCode()).isEqualTo(201);
        return jsonString(response.body(), "token");
    }

    private HttpResponse<String> send(String method, String path, String body, String token) throws Exception {
        HttpRequest.Builder builder = HttpRequest
                .newBuilder(URI.create("http://localhost:" + port + path))
                .header("Content-Type", "application/json")
                .method(method, body == null
                        ? HttpRequest.BodyPublishers.noBody()
                        : HttpRequest.BodyPublishers.ofString(body));

        if (token != null) {
            builder.header("Authorization", "Bearer " + token);
        }
        return client.send(builder.build(), HttpResponse.BodyHandlers.ofString());
    }

    private static String jsonString(String body, String field) {
        Matcher matcher = Pattern.compile("\"" + field + "\":\"([^\"]+)\"").matcher(body);
        if (!matcher.find()) {
            throw new AssertionError("Field '" + field + "' missing from response: " + body);
        }
        return matcher.group(1);
    }
}
