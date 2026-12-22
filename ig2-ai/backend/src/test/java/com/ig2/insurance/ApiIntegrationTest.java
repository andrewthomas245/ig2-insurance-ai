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

    private static final String QUOTE_JSON = quoteJson("""
            [
              {
                "name": "Test Beneficiary",
                "gender": "FEMALE",
                "nrc": "12/XYZ(N)123456",
                "relationship": "Spouse",
                "phone": "+959111111111",
                "address": "Yangon"
              },
              {
                "name": "Second Beneficiary",
                "relationship": "Child"
              },
              {
                "name": "Third Beneficiary",
                "gender": "MALE",
                "relationship": "Parent"
              }
            ]
            """);

    private static String quoteJson(String beneficiaries) {
        return """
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
                  "beneficiaries": %s
                }
                """.formatted(beneficiaries);
    }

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
        assertThat(quote.body()).contains("\"beneficiaries\":[");
        assertThat(quote.body()).contains("\"name\":\"Test Beneficiary\"", "\"relationship\":\"Spouse\"");
        assertThat(quote.body()).contains("\"name\":\"Second Beneficiary\"", "\"relationship\":\"Child\"");
        assertThat(quote.body()).contains("\"name\":\"Third Beneficiary\"", "\"relationship\":\"Parent\"");
        String quoteId = jsonString(quote.body(), "id");

        HttpResponse<String> policy = send("POST", "/api/quotes/" + quoteId + "/confirm", null, token);
        assertThat(policy.statusCode()).isEqualTo(201);
        assertThat(policy.body()).contains("\"status\":\"PENDING\"");
        String policyId = jsonString(policy.body(), "id");
        String policyNumber = jsonString(policy.body(), "policyNumber");

        HttpResponse<String> payment = send("POST", "/api/policies/" + policyId + "/payments", """
                {"amount":4320000.00,"method":"KBZ","reference":"PAY-%s"}
                """.formatted(UUID.randomUUID()), token);
        assertThat(payment.statusCode()).isEqualTo(201);

        HttpResponse<String> active = send("GET", "/api/policies/" + policyId, null, token);
        assertThat(active.statusCode()).isEqualTo(200);
        assertThat(active.body()).contains("\"policyNumber\":\"%s\"".formatted(policyNumber));
        assertThat(active.body()).contains("\"status\":\"ACTIVE\"");
        assertThat(active.body()).contains("4320000");

        HttpResponse<String> claim = send("POST", "/api/policies/" + policyId + "/claims", """
                {"reason":"Death"}
                """, token);
        assertThat(claim.statusCode()).isEqualTo(201);
        assertThat(claim.body()).contains("\"status\":\"SUBMITTED\"");

        HttpResponse<String> claimed = send("GET", "/api/policies/" + policyId, null, token);
        assertThat(claimed.body()).contains("\"status\":\"CLAIMED\"");

        HttpResponse<String> duplicateClaim = send("POST", "/api/policies/" + policyId + "/claims", """
                {"reason":"Death"}
                """, token);
        assertThat(duplicateClaim.statusCode()).isEqualTo(409);
        assertThat(duplicateClaim.body()).contains("CLAIM_EXISTS");

        HttpResponse<String> payAfterClaim = send("POST", "/api/policies/" + policyId + "/payments", """
                {"amount":10000.00,"method":"KBZ","reference":"PAY-%s"}
                """.formatted(UUID.randomUUID()), token);
        assertThat(payAfterClaim.statusCode()).isEqualTo(422);
        assertThat(payAfterClaim.body()).contains("POLICY_CLAIMED");
    }

    @Test
    void canEditDraftQuoteUntilPolicyIssued() throws Exception {
        String token = register("edit");

        HttpResponse<String> created = send("POST", "/api/quotes", QUOTE_JSON, token);
        assertThat(created.statusCode()).isEqualTo(201);
        String quoteId = jsonString(created.body(), "id");

        String edited = quoteJson("""
                [{"name": "Replaced Beneficiary", "relationship": "Friend"}]
                """)
                .replace("\"insuredName\": \"Test User\"", "\"insuredName\": \"Edited User\"")
                .replace("\"sumInsured\": 50000000", "\"sumInsured\": 30000000");

        HttpResponse<String> updated = send("PUT", "/api/quotes/" + quoteId, edited, token);
        assertThat(updated.statusCode()).isEqualTo(200);
        assertThat(updated.body()).contains("\"insuredName\":\"Edited User\"");
        assertThat(updated.body()).contains("\"name\":\"Replaced Beneficiary\"");
        assertThat(updated.body()).doesNotContain("Second Beneficiary");
        assertThat(updated.body()).contains("\"annualPremium\":2592000.00");

        HttpResponse<String> policy = send("POST", "/api/quotes/" + quoteId + "/confirm", null, token);
        assertThat(policy.statusCode()).isEqualTo(201);

        HttpResponse<String> blocked = send("PUT", "/api/quotes/" + quoteId, edited, token);
        assertThat(blocked.statusCode()).isEqualTo(422);
        assertThat(blocked.body()).contains("QUOTE_HAS_POLICY");
    }

    @Test
    void paymentsFollowLegacyInstallmentAndCapRules() throws Exception {
        String token = register("pay");
        HttpResponse<String> created = send("POST", "/api/quotes", QUOTE_JSON, token);
        assertThat(created.statusCode()).isEqualTo(201);
        String quoteId = jsonString(created.body(), "id");

        HttpResponse<String> policy = send("POST", "/api/quotes/" + quoteId + "/confirm", null, token);
        assertThat(policy.statusCode()).isEqualTo(201);
        String policyId = jsonString(policy.body(), "id");
        assertThat(policy.body()).contains("\"totalPremium\":43200000.00");

        // Partial payments keep the policy PENDING.
        HttpResponse<String> first = pay(policyId, "1000000.00", "KBZ", token);
        assertThat(first.statusCode()).isEqualTo(201);
        HttpResponse<String> afterFirst = send("GET", "/api/policies/" + policyId, null, token);
        assertThat(afterFirst.body()).contains("\"status\":\"PENDING\"");
        assertThat(afterFirst.body()).contains("\"totalPaid\":1000000.00");

        // Reaching a full annual premium activates it for one term.
        HttpResponse<String> second = pay(policyId, "3320000.00", "AYA", token);
        assertThat(second.statusCode()).isEqualTo(201);
        HttpResponse<String> active = send("GET", "/api/policies/" + policyId, null, token);
        assertThat(active.body()).contains("\"status\":\"ACTIVE\"");
        assertThat(active.body()).contains("\"totalPaid\":4320000.00");

        HttpResponse<String> third = pay(policyId, "10000.00", "CB", token);
        assertThat(third.statusCode()).isEqualTo(201);

        // Cannot pay more than the amount left to pay (43,200,000 - 4,330,000 = 38,870,000).
        HttpResponse<String> tooMuch = pay(policyId, "38880000.00", "AGD", token);
        assertThat(tooMuch.statusCode()).isEqualTo(422);
        assertThat(tooMuch.body()).contains("PAYMENT_EXCEEDS_BALANCE");

        // Maturity claim is refused until the total premium has been paid.
        HttpResponse<String> earlyMaturity = send("POST", "/api/policies/" + policyId + "/claims", """
                {"reason":"Maturity"}
                """, token);
        assertThat(earlyMaturity.statusCode()).isEqualTo(422);
        assertThat(earlyMaturity.body()).contains("CLAIM_NOT_ELIGIBLE");

        HttpResponse<String> finalPayment = pay(policyId, "38870000.00", "AGD", token);
        assertThat(finalPayment.statusCode()).isEqualTo(201);

        HttpResponse<String> fullyPaid = pay(policyId, "10000.00", "KBZ", token);
        assertThat(fullyPaid.statusCode()).isEqualTo(422);
        assertThat(fullyPaid.body()).contains("POLICY_FULLY_PAID");

        HttpResponse<String> maturity = send("POST", "/api/policies/" + policyId + "/claims", """
                {"reason":"Maturity"}
                """, token);
        assertThat(maturity.statusCode()).isEqualTo(201);
        assertThat(maturity.body()).contains("\"reason\":\"Maturity\"");
    }

    @Test
    void rejectsMoreThanThreeBeneficiaries() throws Exception {
        String token = register("limit");
        String four = """
                [
                  {"name": "B1", "relationship": "Spouse"},
                  {"name": "B2", "relationship": "Child"},
                  {"name": "B3", "relationship": "Parent"},
                  {"name": "B4", "relationship": "Friend"}
                ]
                """;

        HttpResponse<String> response = send("POST", "/api/quotes", quoteJson(four), token);

        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(response.body()).contains("VALIDATION_FAILED");
    }

    @Test
    void rejectsRelationshipOutsideDropdownOptions() throws Exception {
        String token = register("rel");
        String invalid = """
                [{"name": "Only Beneficiary", "relationship": "Neighbour"}]
                """;

        HttpResponse<String> response = send("POST", "/api/quotes", quoteJson(invalid), token);

        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(response.body()).contains("VALIDATION_FAILED");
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

    private HttpResponse<String> pay(String policyId, String amount, String method, String token) throws Exception {
        String body = """
                {"amount":%s,"method":"%s","reference":"PAY-%s"}
                """.formatted(amount, method, UUID.randomUUID());
        return send("POST", "/api/policies/" + policyId + "/payments", body, token);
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
