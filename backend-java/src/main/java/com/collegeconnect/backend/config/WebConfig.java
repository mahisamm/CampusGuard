package com.collegeconnect.backend.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.springframework.boot.autoconfigure.jackson.Jackson2ObjectMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
@EnableScheduling
@EnableAsync
public class WebConfig implements WebMvcConfigurer {

    /** Timestamps go out as ISO-8601 UTC strings, never as epoch arrays. */
    @Bean
    public Jackson2ObjectMapperBuilderCustomizer jsonCustomizer() {
        return builder -> builder
                .modules(new JavaTimeModule())
                .featuresToDisable(
                        com.fasterxml.jackson.databind.SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
    }

    /**
     * Client-side routing support.
     *
     * <p>The SPA owns paths like {@code /feed} and {@code /claim/12}. A hard refresh
     * on one of those hits the server, which has no such mapping — so each shell
     * route is forwarded to {@code index.html} and React resolves it. Without this
     * every refresh outside {@code /} returns 404.
     *
     * <p>Only the known top-level routes are forwarded, so a genuinely wrong URL
     * still 404s instead of silently rendering the app.
     *
     * <p>This list must mirror the {@code Switch} in {@code App.tsx}. An entry with
     * no matching client route is worse than a missing one: the server answers 200
     * and the SPA then renders its own "not found", so the URL looks half-supported
     * to a crawler and to anyone reading this file.
     */
    @Override
    public void addViewControllers(ViewControllerRegistry registry) {
        String[] shellRoutes = {
                "/login", "/register", "/verify",
                "/feed", "/report", "/activity", "/matches",
                "/leaderboard", "/support", "/settings",
                "/admin", "/desk",
                "/item/{id}", "/claim/{id}"
        };
        for (String route : shellRoutes) {
            registry.addViewController(route).setViewName("forward:/index.html");
        }
    }

    @Bean
    public ObjectMapper objectMapper(org.springframework.http.converter.json.Jackson2ObjectMapperBuilder builder) {
        return builder.build();
    }

    /**
     * Stops the JWT filter running twice per request.
     *
     * <p>Boot auto-registers any {@code Filter} bean into the servlet chain, and the
     * security configuration adds this one to its own chain as well — so without
     * this it authenticates, and re-queries the user row, on every request twice.
     */
    @Bean
    public org.springframework.boot.web.servlet.FilterRegistrationBean<
            com.collegeconnect.backend.security.JwtAuthenticationFilter> disableJwtFilterAutoRegistration(
            com.collegeconnect.backend.security.JwtAuthenticationFilter filter) {
        var registration = new org.springframework.boot.web.servlet.FilterRegistrationBean<>(filter);
        registration.setEnabled(false);
        return registration;
    }
}
