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
                "app.jwt.secret=test-only-secret-0123456789abcdef0123456789",
                "app.admin.username=testadmin",
                "app.admin.email=testadmin@example.com",
                "app.admin.password=AdminPass123"
        }
)
class ApiIntegrationTest {

    private static final String QUOTE_JSON = quoteJson("ANNUAL", """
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

    private static final String MONTHLY_QUOTE_JSON = monthlyQuoteJson("""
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
        return quoteJson("ANNUAL", beneficiaries);
    }

    private static String monthlyQuoteJson(String beneficiaries) {
        return quoteJson("MONTHLY", beneficiaries);
    }

    private static String quoteJson(String paymentFrequency, String beneficiaries) {
        return """
                {
                  "productCode": "ENDOWMENT",
                  "sumInsured": 50000000,
                  "termYears": 10,
                  "paymentFrequency": "%s",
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
                """.formatted(paymentFrequency, beneficiaries);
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

        HttpResponse<String> quote = send("POST", "/api/quotes", MONTHLY_QUOTE_JSON, token);
        assertThat(quote.statusCode()).isEqualTo(201);
        assertThat(quote.body()).contains("\"beneficiaries\":[");
        assertThat(quote.body()).contains("\"name\":\"Test Beneficiary\"", "\"relationship\":\"Spouse\"");
        assertThat(quote.body()).contains("\"name\":\"Second Beneficiary\"", "\"relationship\":\"Child\"");
        assertThat(quote.body()).contains("\"name\":\"Third Beneficiary\"", "\"relationship\":\"Parent\"");
        String quoteId = jsonString(quote.body(), "id");

        // Confirming records the first installment (monthly premium) and keeps the policy PENDING.
        HttpResponse<String> policy = confirm(quoteId, "KBZ", token);
        assertThat(policy.statusCode()).isEqualTo(201);
        assertThat(policy.body()).contains("\"status\":\"PENDING\"", "\"totalPaid\":360000.00");
        assertThat(policy.body()).contains("\"effectiveDate\":null", "\"endDate\":null");
        String policyId = jsonString(policy.body(), "id");
        String policyNumber = jsonString(policy.body(), "policyNumber");

        HttpResponse<String> detail = send("GET", "/api/policies/" + policyId, null, token);
        assertThat(detail.body()).contains("\"amount\":360000.00", "\"method\":\"KBZ\"");
        assertThat(detail.body()).contains("\"reference\":\"FIRST-" + policyNumber + "\"");

        // Paying the balance of the yearly premium activates the policy.
        HttpResponse<String> payment = pay(policyId, "3960000.00", "KBZ", token);
        assertThat(payment.statusCode()).isEqualTo(201);

        HttpResponse<String> active = send("GET", "/api/policies/" + policyId, null, token);
        assertThat(active.statusCode()).isEqualTo(200);
        assertThat(active.body()).contains("\"policyNumber\":\"%s\"".formatted(policyNumber));
        assertThat(active.body()).contains("\"status\":\"ACTIVE\"", "\"totalPaid\":4320000.00");
        assertThat(active.body()).doesNotContain("\"effectiveDate\":null", "\"endDate\":null");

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
    void annualFirstInstallmentActivatesPolicyOnConfirm() throws Exception {
        String token = register("annual");
        HttpResponse<String> created = send("POST", "/api/quotes", QUOTE_JSON, token);
        assertThat(created.statusCode()).isEqualTo(201);
        String quoteId = jsonString(created.body(), "id");

        HttpResponse<String> issued = confirm(quoteId, "AYA", token);
        assertThat(issued.statusCode()).isEqualTo(201);
        assertThat(issued.body()).contains("\"status\":\"ACTIVE\"", "\"totalPaid\":4320000.00");
        assertThat(issued.body()).doesNotContain("\"effectiveDate\":null", "\"endDate\":null");
        String policyId = jsonString(issued.body(), "id");
        String policyNumber = jsonString(issued.body(), "policyNumber");

        HttpResponse<String> detail = send("GET", "/api/policies/" + policyId, null, token);
        assertThat(detail.body()).contains("\"amount\":4320000.00", "\"method\":\"AYA\"");
        assertThat(detail.body()).contains("\"reference\":\"FIRST-" + policyNumber + "\"");

        // The yearly premium is already fully paid, so a Death claim is accepted.
        HttpResponse<String> claim = send("POST", "/api/policies/" + policyId + "/claims", """
                {"reason":"Death"}
                """, token);
        assertThat(claim.statusCode()).isEqualTo(201);
        assertThat(claim.body()).contains("\"status\":\"SUBMITTED\"");
    }

    @Test
    void claimRequiresYearlyPremiumFullyPaid() throws Exception {
        String token = register("yearly");
        HttpResponse<String> created = send("POST", "/api/quotes", MONTHLY_QUOTE_JSON, token);
        String quoteId = jsonString(created.body(), "id");
        HttpResponse<String> issued = confirm(quoteId, "KBZ", token);
        String policyId = jsonString(issued.body(), "id");

        String admin = adminToken();
        HttpResponse<String> active = send("PATCH", "/api/admin/policies/" + policyId + "/status",
                "{\"status\":\"ACTIVE\"}", admin);
        assertThat(active.statusCode()).isEqualTo(200);
        assertThat(active.body()).contains("\"status\":\"ACTIVE\"");

        // Status is ACTIVE but only the first monthly installment has been paid.
        HttpResponse<String> death = send("POST", "/api/policies/" + policyId + "/claims", """
                {"reason":"Death"}
                """, token);
        assertThat(death.statusCode()).isEqualTo(422);
        assertThat(death.body()).contains("ANNUAL_PREMIUM_UNPAID");
        HttpResponse<String> maturity = send("POST", "/api/policies/" + policyId + "/claims", """
                {"reason":"Maturity"}
                """, token);
        assertThat(maturity.statusCode()).isEqualTo(422);
        assertThat(maturity.body()).contains("ANNUAL_PREMIUM_UNPAID");

        // Paying the rest of the yearly premium lifts the legacy gate.
        assertThat(pay(policyId, "3960000.00", "KBZ", token).statusCode()).isEqualTo(201);
        HttpResponse<String> afterYearly = send("GET", "/api/policies/" + policyId, null, token);
        assertThat(afterYearly.body()).contains("\"status\":\"ACTIVE\"", "\"totalPaid\":4320000.00");

        HttpResponse<String> deathAgain = send("POST", "/api/policies/" + policyId + "/claims", """
                {"reason":"Death"}
                """, token);
        assertThat(deathAgain.statusCode()).isEqualTo(201);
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

        HttpResponse<String> policy = confirm(quoteId, "KBZ", token);
        assertThat(policy.statusCode()).isEqualTo(201);

        HttpResponse<String> blocked = send("PUT", "/api/quotes/" + quoteId, edited, token);
        assertThat(blocked.statusCode()).isEqualTo(422);
        assertThat(blocked.body()).contains("QUOTE_HAS_POLICY");
    }

    @Test
    void paymentsFollowLegacyInstallmentAndCapRules() throws Exception {
        String token = register("pay");
        HttpResponse<String> created = send("POST", "/api/quotes", MONTHLY_QUOTE_JSON, token);
        assertThat(created.statusCode()).isEqualTo(201);
        String quoteId = jsonString(created.body(), "id");

        HttpResponse<String> policy = confirm(quoteId, "KBZ", token);
        assertThat(policy.statusCode()).isEqualTo(201);
        String policyId = jsonString(policy.body(), "id");
        assertThat(policy.body()).contains("\"totalPremium\":43200000.00");
        assertThat(policy.body()).contains("\"status\":\"PENDING\"", "\"totalPaid\":360000.00");

        // Partial payments keep the policy PENDING.
        HttpResponse<String> first = pay(policyId, "1000000.00", "KBZ", token);
        assertThat(first.statusCode()).isEqualTo(201);
        HttpResponse<String> afterFirst = send("GET", "/api/policies/" + policyId, null, token);
        assertThat(afterFirst.body()).contains("\"status\":\"PENDING\"");
        assertThat(afterFirst.body()).contains("\"totalPaid\":1360000.00");

        // Reaching the yearly premium activates the policy and sets cover dates.
        HttpResponse<String> second = pay(policyId, "2960000.00", "AYA", token);
        assertThat(second.statusCode()).isEqualTo(201);
        HttpResponse<String> active = send("GET", "/api/policies/" + policyId, null, token);
        assertThat(active.body()).contains("\"status\":\"ACTIVE\"", "\"totalPaid\":4320000.00");
        assertThat(active.body()).doesNotContain("\"effectiveDate\":null", "\"endDate\":null");

        // Further payments are allowed while ACTIVE.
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

    @Test
    void validatesAuthAndProtectedEndpoints() throws Exception {
        HttpResponse<String> weak = send("POST", "/api/auth/register", """
                {"username":"weakuser","email":"weak@example.com","password":"short"}
                """, null);
        assertThat(weak.statusCode()).isEqualTo(400);
        assertThat(weak.body()).contains("VALIDATION_FAILED");

        String username = "auth" + UUID.randomUUID().toString().substring(0, 8);
        String email = username + "@example.com";
        HttpResponse<String> reg = send("POST", "/api/auth/register", """
                {"username":"%s","email":"%s","password":"Passw0rd123"}
                """.formatted(username, email), null);
        assertThat(reg.statusCode()).isEqualTo(201);

        HttpResponse<String> dupUsername = send("POST", "/api/auth/register", """
                {"username":"%s","email":"other-%s","password":"Passw0rd123"}
                """.formatted(username.toUpperCase(), email), null);
        assertThat(dupUsername.statusCode()).isEqualTo(409);
        assertThat(dupUsername.body()).contains("USERNAME_TAKEN");

        HttpResponse<String> dupEmail = send("POST", "/api/auth/register", """
                {"username":"other%s","email":"%s","password":"Passw0rd123"}
                """.formatted(username, email.toUpperCase()), null);
        assertThat(dupEmail.statusCode()).isEqualTo(409);
        assertThat(dupEmail.body()).contains("EMAIL_TAKEN");

        HttpResponse<String> wrongPassword = send("POST", "/api/auth/login", """
                {"username":"%s","password":"WrongPass123"}
                """.formatted(username), null);
        assertThat(wrongPassword.statusCode()).isEqualTo(401);
        assertThat(wrongPassword.body()).contains("UNAUTHORIZED");

        HttpResponse<String> anonymous = send("GET", "/api/quotes", null, null);
        assertThat(anonymous.statusCode()).isEqualTo(401);
        assertThat(anonymous.body()).contains("UNAUTHORIZED");
        assertThat(send("GET", "/api/quotes", null, "not-a-jwt").statusCode()).isEqualTo(401);
    }

    @Test
    void adminManualStatusAndRoleBasedAccess() throws Exception {
        HttpResponse<String> anonymousAdmin = send("GET", "/api/admin/policies", null, null);
        assertThat(anonymousAdmin.statusCode()).isEqualTo(401);
        assertThat(anonymousAdmin.body()).contains("UNAUTHORIZED");
        assertThat(send("GET", "/api/admin/policies", null, "not-a-jwt").statusCode()).isEqualTo(401);

        // Registration always creates CUSTOMER, even if a role is injected in the body.
        String username = "role" + UUID.randomUUID().toString().substring(0, 8);
        String email = username + "@example.com";
        HttpResponse<String> registered = send("POST", "/api/auth/register", """
                {"username":"%s","email":"%s","password":"Passw0rd123","role":"ADMIN"}
                """.formatted(username, email), null);
        assertThat(registered.statusCode()).isEqualTo(201);
        assertThat(registered.body()).contains("\"role\":\"CUSTOMER\"");
        String customer = jsonString(registered.body(), "token");

        HttpResponse<String> forbiddenList = send("GET", "/api/admin/policies", null, customer);
        assertThat(forbiddenList.statusCode()).isEqualTo(403);
        assertThat(forbiddenList.body()).contains("FORBIDDEN");
        HttpResponse<String> forbiddenStatus = send("PATCH",
                "/api/admin/policies/" + UUID.randomUUID() + "/status", "{\"status\":\"ACTIVE\"}", customer);
        assertThat(forbiddenStatus.statusCode()).isEqualTo(403);
        assertThat(forbiddenStatus.body()).contains("FORBIDDEN");

        String admin = adminToken();
        HttpResponse<String> adminMe = send("GET", "/api/auth/me", null, admin);
        assertThat(adminMe.statusCode()).isEqualTo(200);
        assertThat(adminMe.body()).contains("\"role\":\"ADMIN\"");

        // ADMIN cannot use customer-only endpoints.
        HttpResponse<String> adminQuotes = send("GET", "/api/quotes", null, admin);
        assertThat(adminQuotes.statusCode()).isEqualTo(403);
        assertThat(adminQuotes.body()).contains("FORBIDDEN");

        HttpResponse<String> badId = send("PATCH", "/api/admin/policies/not-a-uuid/status",
                "{\"status\":\"ACTIVE\"}", admin);
        assertThat(badId.statusCode()).isEqualTo(400);
        assertThat(badId.body()).contains("MALFORMED_REQUEST");
        HttpResponse<String> unknown = send("PATCH",
                "/api/admin/policies/" + UUID.randomUUID() + "/status", "{\"status\":\"ACTIVE\"}", admin);
        assertThat(unknown.statusCode()).isEqualTo(404);
        assertThat(unknown.body()).contains("NOT_FOUND");

        // The old admin approval flow is removed; manual status change is the only admin action.
        HttpResponse<String> removedApprove = send("POST",
                "/api/admin/policies/" + UUID.randomUUID() + "/approve", null, admin);
        assertThat(removedApprove.statusCode()).isEqualTo(404);
        assertThat(removedApprove.body()).contains("NOT_FOUND");

        HttpResponse<String> created = send("POST", "/api/quotes", MONTHLY_QUOTE_JSON, customer);
        assertThat(created.statusCode()).isEqualTo(201);
        String quoteId = jsonString(created.body(), "id");
        HttpResponse<String> policy = confirm(quoteId, "KBZ", customer);
        assertThat(policy.statusCode()).isEqualTo(201);
        assertThat(policy.body()).contains("\"status\":\"PENDING\"");
        String policyId = jsonString(policy.body(), "id");
        String policyNumber = jsonString(policy.body(), "policyNumber");

        HttpResponse<String> adminList = send("GET", "/api/admin/policies", null, admin);
        assertThat(adminList.statusCode()).isEqualTo(200);
        assertThat(adminList.body()).contains(policyNumber);
        assertThat(adminList.body()).contains("\"ownerUsername\":\"%s\"".formatted(username));
        assertThat(adminList.body()).contains("\"ownerEmail\":\"%s\"".formatted(email));

        HttpResponse<String> status = send("PATCH", "/api/admin/policies/" + policyId + "/status",
                "{\"status\":\"ACTIVE\"}", admin);
        assertThat(status.statusCode()).isEqualTo(200);
        assertThat(status.body()).contains(policyNumber, "\"status\":\"ACTIVE\"");
        assertThat(status.body()).doesNotContain("\"effectiveDate\":null", "\"endDate\":null");

        HttpResponse<String> customerDetail = send("GET", "/api/policies/" + policyId, null, customer);
        assertThat(customerDetail.statusCode()).isEqualTo(200);
        assertThat(customerDetail.body()).contains("\"status\":\"ACTIVE\"");
    }

    @Test
    void adminCanManuallyChangePolicyStatus() throws Exception {
        String customer = register("manual");
        HttpResponse<String> created = send("POST", "/api/quotes", MONTHLY_QUOTE_JSON, customer);
        assertThat(created.statusCode()).isEqualTo(201);
        String quoteId = jsonString(created.body(), "id");
        HttpResponse<String> issued = confirm(quoteId, "KBZ", customer);
        assertThat(issued.statusCode()).isEqualTo(201);
        String policyId = jsonString(issued.body(), "id");
        String path = "/api/admin/policies/" + policyId + "/status";

        // Role boundary and validation for the manual status endpoint.
        HttpResponse<String> forbidden = send("PATCH", path, "{\"status\":\"ACTIVE\"}", customer);
        assertThat(forbidden.statusCode()).isEqualTo(403);
        assertThat(forbidden.body()).contains("FORBIDDEN");
        assertThat(send("PATCH", path, "{\"status\":\"ACTIVE\"}", null).statusCode()).isEqualTo(401);

        String admin = adminToken();
        HttpResponse<String> invalidStatus = send("PATCH", path, "{\"status\":\"BOGUS\"}", admin);
        assertThat(invalidStatus.statusCode()).isEqualTo(400);
        assertThat(invalidStatus.body()).contains("MALFORMED_REQUEST");
        HttpResponse<String> missingStatus = send("PATCH", path, "{}", admin);
        assertThat(missingStatus.statusCode()).isEqualTo(400);
        assertThat(missingStatus.body()).contains("VALIDATION_FAILED");
        HttpResponse<String> badId = send("PATCH", "/api/admin/policies/not-a-uuid/status",
                "{\"status\":\"ACTIVE\"}", admin);
        assertThat(badId.statusCode()).isEqualTo(400);
        assertThat(badId.body()).contains("MALFORMED_REQUEST");
        HttpResponse<String> unknown = send("PATCH",
                "/api/admin/policies/" + UUID.randomUUID() + "/status", "{\"status\":\"ACTIVE\"}", admin);
        assertThat(unknown.statusCode()).isEqualTo(404);
        assertThat(unknown.body()).contains("NOT_FOUND");

        // PENDING -> ACTIVE fills the missing cover dates.
        HttpResponse<String> active = send("PATCH", path, "{\"status\":\"ACTIVE\"}", admin);
        assertThat(active.statusCode()).isEqualTo(200);
        assertThat(active.body()).contains("\"status\":\"ACTIVE\"");
        assertThat(active.body()).doesNotContain("\"effectiveDate\":null", "\"endDate\":null");

        // ACTIVE -> PENDING clears the cover dates; payments still work and claims do not.
        HttpResponse<String> pending = send("PATCH", path, "{\"status\":\"PENDING\"}", admin);
        assertThat(pending.statusCode()).isEqualTo(200);
        assertThat(pending.body()).contains("\"status\":\"PENDING\"", "\"effectiveDate\":null", "\"endDate\":null");
        assertThat(pay(policyId, "100000.00", "KBZ", customer).statusCode()).isEqualTo(201);
        HttpResponse<String> stillPending = send("GET", "/api/policies/" + policyId, null, customer);
        assertThat(stillPending.body()).contains("\"status\":\"PENDING\"", "\"totalPaid\":460000.00");
        HttpResponse<String> pendingClaim = send("POST", "/api/policies/" + policyId + "/claims", """
                {"reason":"Death"}
                """, customer);
        assertThat(pendingClaim.statusCode()).isEqualTo(422);
        assertThat(pendingClaim.body()).contains("POLICY_NOT_ACTIVE");

        // Manual ACTIVE sets dates; manual CLAIMED preserves dated cover and closes the policy.
        assertThat(send("PATCH", path, "{\"status\":\"ACTIVE\"}", admin).statusCode()).isEqualTo(200);
        HttpResponse<String> manuallyClaimed = send("PATCH", path, "{\"status\":\"CLAIMED\"}", admin);
        assertThat(manuallyClaimed.statusCode()).isEqualTo(200);
        assertThat(manuallyClaimed.body()).contains("\"status\":\"CLAIMED\"");
        assertThat(manuallyClaimed.body()).doesNotContain("\"effectiveDate\":null", "\"endDate\":null");
        HttpResponse<String> payClaimed = pay(policyId, "10000.00", "KBZ", customer);
        assertThat(payClaimed.statusCode()).isEqualTo(422);
        assertThat(payClaimed.body()).contains("POLICY_CLAIMED");
        // No claim row was fabricated: a claim attempt fails the ACTIVE gate, not CLAIM_EXISTS.
        HttpResponse<String> claimManuallyClaimed = send("POST", "/api/policies/" + policyId + "/claims", """
                {"reason":"Death"}
                """, customer);
        assertThat(claimManuallyClaimed.statusCode()).isEqualTo(422);
        assertThat(claimManuallyClaimed.body()).contains("POLICY_NOT_ACTIVE");

        // Reopening to ACTIVE still requires the yearly premium before a claim is accepted.
        assertThat(send("PATCH", path, "{\"status\":\"ACTIVE\"}", admin).statusCode()).isEqualTo(200);
        HttpResponse<String> unpaidClaim = send("POST", "/api/policies/" + policyId + "/claims", """
                {"reason":"Death"}
                """, customer);
        assertThat(unpaidClaim.statusCode()).isEqualTo(422);
        assertThat(unpaidClaim.body()).contains("ANNUAL_PREMIUM_UNPAID");
        assertThat(pay(policyId, "3860000.00", "KBZ", customer).statusCode()).isEqualTo(201);

        HttpResponse<String> realClaim = send("POST", "/api/policies/" + policyId + "/claims", """
                {"reason":"Death"}
                """, customer);
        assertThat(realClaim.statusCode()).isEqualTo(201);
        assertThat(send("PATCH", path, "{\"status\":\"ACTIVE\"}", admin).statusCode()).isEqualTo(200);
        HttpResponse<String> duplicateClaim = send("POST", "/api/policies/" + policyId + "/claims", """
                {"reason":"Death"}
                """, customer);
        assertThat(duplicateClaim.statusCode()).isEqualTo(409);
        assertThat(duplicateClaim.body()).contains("CLAIM_EXISTS");

        // Same-status manual change is idempotent.
        HttpResponse<String> idempotent = send("PATCH", path, "{\"status\":\"ACTIVE\"}", admin);
        assertThat(idempotent.statusCode()).isEqualTo(200);
        assertThat(idempotent.body()).contains("\"status\":\"ACTIVE\"");
        HttpResponse<String> detail = send("GET", "/api/policies/" + policyId, null, customer);
        assertThat(detail.body()).contains("\"status\":\"ACTIVE\"");
    }

    private String adminToken() throws Exception {
        HttpResponse<String> response = send("POST", "/api/auth/login", """
                {"username":"testadmin","password":"AdminPass123"}
                """, null);
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.body()).contains("\"role\":\"ADMIN\"");
        return jsonString(response.body(), "token");
    }

    @Test
    void validatesQuotePremiumAndLifecycleRules() throws Exception {
        String token = register("val");

        HttpResponse<String> emptyBeneficiaries = send("POST", "/api/quotes", quoteJson("[]"), token);
        assertThat(emptyBeneficiaries.statusCode()).isEqualTo(400);
        assertThat(emptyBeneficiaries.body()).contains("VALIDATION_FAILED", "beneficiaries");

        HttpResponse<String> tooHighSum = send("POST", "/api/quotes",
                QUOTE_JSON.replace("\"sumInsured\": 50000000", "\"sumInsured\": 50000001"), token);
        assertThat(tooHighSum.statusCode()).isEqualTo(400);
        assertThat(tooHighSum.body()).contains("VALIDATION_FAILED", "sumInsured");

        HttpResponse<String> tooLowSum = send("POST", "/api/quotes",
                QUOTE_JSON.replace("\"sumInsured\": 50000000", "\"sumInsured\": 999999"), token);
        assertThat(tooLowSum.statusCode()).isEqualTo(400);
        assertThat(tooLowSum.body()).contains("VALIDATION_FAILED", "sumInsured");

        HttpResponse<String> futureDob = send("POST", "/api/quotes",
                QUOTE_JSON.replace("\"dateOfBirth\": \"1996-01-01\"", "\"dateOfBirth\": \"2999-01-01\""), token);
        assertThat(futureDob.statusCode()).isEqualTo(400);
        assertThat(futureDob.body()).contains("VALIDATION_FAILED", "dateOfBirth");

        HttpResponse<String> unknownProduct = send("POST", "/api/products/premium", """
                {"productCode":"WHOLE","age":30,"termYears":10,"sumInsured":50000000}
                """, null);
        assertThat(unknownProduct.statusCode()).isEqualTo(422);
        assertThat(unknownProduct.body()).contains("UNKNOWN_PRODUCT");

        HttpResponse<String> premiumTooHigh = send("POST", "/api/products/premium", """
                {"productCode":"ENDOWMENT","age":30,"termYears":10,"sumInsured":50000001}
                """, null);
        assertThat(premiumTooHigh.statusCode()).isEqualTo(400);
        assertThat(premiumTooHigh.body()).contains("VALIDATION_FAILED");

        HttpResponse<String> noBand = send("POST", "/api/products/premium", """
                {"productCode":"ENDOWMENT","age":5,"termYears":10,"sumInsured":50000000}
                """, null);
        assertThat(noBand.statusCode()).isEqualTo(422);
        assertThat(noBand.body()).contains("NO_RATE_FOR_BAND");

        HttpResponse<String> deletable = send("POST", "/api/quotes", QUOTE_JSON, token);
        String deletableId = jsonString(deletable.body(), "id");
        assertThat(send("DELETE", "/api/quotes/" + deletableId, null, token).statusCode()).isEqualTo(204);
        assertThat(send("GET", "/api/quotes/" + deletableId, null, token).statusCode()).isEqualTo(404);

        HttpResponse<String> issued = send("POST", "/api/quotes", QUOTE_JSON, token);
        String issuedId = jsonString(issued.body(), "id");

        // Confirmation requires a valid first-payment method.
        HttpResponse<String> noBody = send("POST", "/api/quotes/" + issuedId + "/confirm", null, token);
        assertThat(noBody.statusCode()).isEqualTo(400);
        assertThat(noBody.body()).contains("MALFORMED_REQUEST");
        HttpResponse<String> noMethod = send("POST", "/api/quotes/" + issuedId + "/confirm", "{}", token);
        assertThat(noMethod.statusCode()).isEqualTo(400);
        assertThat(noMethod.body()).contains("VALIDATION_FAILED");
        HttpResponse<String> badMethod = send("POST", "/api/quotes/" + issuedId + "/confirm",
                "{\"paymentMethod\":\"CARD\"}", token);
        assertThat(badMethod.statusCode()).isEqualTo(400);
        assertThat(badMethod.body()).contains("MALFORMED_REQUEST");

        assertThat(confirm(issuedId, "KBZ", token).statusCode()).isEqualTo(201);

        HttpResponse<String> secondConfirm = confirm(issuedId, "KBZ", token);
        assertThat(secondConfirm.statusCode()).isEqualTo(409);
        assertThat(secondConfirm.body()).contains("POLICY_EXISTS");

        HttpResponse<String> editIssued = send("PUT", "/api/quotes/" + issuedId, QUOTE_JSON, token);
        assertThat(editIssued.statusCode()).isEqualTo(422);
        assertThat(editIssued.body()).contains("QUOTE_HAS_POLICY");

        HttpResponse<String> deleteIssued = send("DELETE", "/api/quotes/" + issuedId, null, token);
        assertThat(deleteIssued.statusCode()).isEqualTo(422);
        assertThat(deleteIssued.body()).contains("QUOTE_HAS_POLICY");
    }

    @Test
    void validatesPaymentsClaimsAndFrameworkErrors() throws Exception {
        String token = register("checks");
        HttpResponse<String> created = send("POST", "/api/quotes", MONTHLY_QUOTE_JSON, token);
        String quoteId = jsonString(created.body(), "id");
        HttpResponse<String> policy = confirm(quoteId, "KBZ", token);
        String policyId = jsonString(policy.body(), "id");

        HttpResponse<String> pendingClaim = send("POST", "/api/policies/" + policyId + "/claims", """
                {"reason":"Death"}
                """, token);
        assertThat(pendingClaim.statusCode()).isEqualTo(422);
        assertThat(pendingClaim.body()).contains("POLICY_NOT_ACTIVE");

        HttpResponse<String> badClaimType = send("POST", "/api/policies/" + policyId + "/claims", """
                {"reason":"Accident"}
                """, token);
        assertThat(badClaimType.statusCode()).isEqualTo(400);
        assertThat(badClaimType.body()).contains("VALIDATION_FAILED");

        HttpResponse<String> tooSmall = pay(policyId, "5000.00", "KBZ", token);
        assertThat(tooSmall.statusCode()).isEqualTo(422);
        assertThat(tooSmall.body()).contains("PAYMENT_BELOW_MINIMUM");

        HttpResponse<String> badMethod = send("POST", "/api/policies/" + policyId + "/payments", """
                {"amount":100000.00,"method":"CARD","reference":"PAY-%s"}
                """.formatted(UUID.randomUUID()), token);
        assertThat(badMethod.statusCode()).isEqualTo(400);
        assertThat(badMethod.body()).contains("MALFORMED_REQUEST");

        String reference = "PAY-DUP-" + UUID.randomUUID();
        String firstPayment = """
                {"amount":100000.00,"method":"KBZ","reference":"%s"}
                """.formatted(reference);
        assertThat(send("POST", "/api/policies/" + policyId + "/payments", firstPayment, token).statusCode())
                .isEqualTo(201);
        HttpResponse<String> duplicateReference = send("POST", "/api/policies/" + policyId + "/payments",
                firstPayment, token);
        assertThat(duplicateReference.statusCode()).isEqualTo(409);
        assertThat(duplicateReference.body()).contains("DUPLICATE_REFERENCE");

        // Leave a 7,000 balance: the final payment below 10,000 must still be payable.
        assertThat(pay(policyId, "42733000.00", "KBZ", token).statusCode()).isEqualTo(201);
        HttpResponse<String> belowMin = pay(policyId, "5000.00", "AYA", token);
        assertThat(belowMin.statusCode()).isEqualTo(422);
        assertThat(belowMin.body()).contains("PAYMENT_BELOW_MINIMUM");
        assertThat(pay(policyId, "7000.00", "CB", token).statusCode()).isEqualTo(201);
        HttpResponse<String> fullyPaid = pay(policyId, "10000.00", "AGD", token);
        assertThat(fullyPaid.statusCode()).isEqualTo(422);
        assertThat(fullyPaid.body()).contains("POLICY_FULLY_PAID");

        HttpResponse<String> badUuid = send("GET", "/api/quotes/not-a-uuid", null, token);
        assertThat(badUuid.statusCode()).isEqualTo(400);
        assertThat(badUuid.body()).contains("MALFORMED_REQUEST");

        HttpResponse<String> unknownPath = send("GET", "/api/does-not-exist", null, token);
        assertThat(unknownPath.statusCode()).isEqualTo(404);
        assertThat(unknownPath.body()).contains("NOT_FOUND");

        HttpResponse<String> wrongMethod = send("PATCH", "/api/quotes", "{}", token);
        assertThat(wrongMethod.statusCode()).isEqualTo(405);
        assertThat(wrongMethod.body()).contains("METHOD_NOT_ALLOWED");

        HttpResponse<String> malformed = send("POST", "/api/quotes", "{not-json", token);
        assertThat(malformed.statusCode()).isEqualTo(400);
        assertThat(malformed.body()).contains("MALFORMED_REQUEST");
    }

    @Test
    void cannotAccessAnotherUsersPolicyOrRecords() throws Exception {
        String ownerToken = register("ownp");
        HttpResponse<String> created = send("POST", "/api/quotes", MONTHLY_QUOTE_JSON, ownerToken);
        String quoteId = jsonString(created.body(), "id");
        HttpResponse<String> policy = confirm(quoteId, "KBZ", ownerToken);
        String policyId = jsonString(policy.body(), "id");

        String otherToken = register("othp");
        assertThat(send("GET", "/api/policies/" + policyId, null, otherToken).statusCode()).isEqualTo(404);
        assertThat(send("GET", "/api/policies/" + policyId + "/payments", null, otherToken).statusCode()).isEqualTo(404);
        assertThat(send("GET", "/api/policies/" + policyId + "/claims", null, otherToken).statusCode()).isEqualTo(404);
        assertThat(pay(policyId, "100000.00", "KBZ", otherToken).statusCode()).isEqualTo(404);
        assertThat(send("POST", "/api/policies/" + policyId + "/claims", """
                {"reason":"Death"}
                """, otherToken).statusCode()).isEqualTo(404);
        assertThat(send("PUT", "/api/quotes/" + quoteId, MONTHLY_QUOTE_JSON, otherToken).statusCode()).isEqualTo(404);
        assertThat(send("DELETE", "/api/quotes/" + quoteId, null, otherToken).statusCode()).isEqualTo(404);
    }

    private HttpResponse<String> confirm(String quoteId, String paymentMethod, String token) throws Exception {
        return send("POST", "/api/quotes/" + quoteId + "/confirm",
                "{\"paymentMethod\":\"" + paymentMethod + "\"}", token);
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
