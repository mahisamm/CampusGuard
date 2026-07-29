package com.collegeconnect.backend.config;

import com.collegeconnect.backend.service.DemoDataSeeder;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class StartupConfig {

    /**
     * Invokes the seeder through its Spring proxy so the {@code @Transactional}
     * boundary actually applies. Calling the logic from inside a lambda here would
     * bypass the proxy, leaving lazy associations unresolvable.
     */
    @Bean
    ApplicationRunner seedDemoData(DemoDataSeeder seeder) {
        return args -> seeder.seedIfEmpty();
    }
}
