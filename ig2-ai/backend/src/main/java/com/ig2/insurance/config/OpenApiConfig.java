package com.ig2.insurance.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    OpenAPI insuranceOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("IG2 Insurance API")
                        .version("0.1.0")
                        .description("""
                                Short-term endowment insurance API, rebuilt from the 2019 JSF monolith.
                                Premiums are computed deterministically from the premium_rate table; AI tools
                                must call the calculator rather than do arithmetic themselves.
                                """))
                .components(new Components().addSecuritySchemes("bearerAuth",
                        new SecurityScheme()
                                .type(SecurityScheme.Type.HTTP)
                                .scheme("bearer")
                                .bearerFormat("JWT")))
                .addSecurityItem(new SecurityRequirement().addList("bearerAuth"));
    }
}
