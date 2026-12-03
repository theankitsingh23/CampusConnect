
package com.campusconnect.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;

import com.campusconnect.entity.Role;
import com.campusconnect.entity.User;
import com.campusconnect.repository.UserRepository;

@Configuration
public class DataSeeder {

    private static final Logger logger =
            LoggerFactory.getLogger(DataSeeder.class);

    @Value("${app.coordinator.email:}")
    private String coordinatorEmail;

    @Value("${app.coordinator.password:}")
    private String coordinatorPassword;

    @Bean
    public CommandLineRunner seedCoordinator(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder) {

        return args -> {

            String email = coordinatorEmail.trim().toLowerCase();

            if (email.isBlank() || coordinatorPassword.isBlank()) {
                logger.warn(
                        "Coordinator seeding skipped: credentials not configured."
                );
                return;
            }

            if (coordinatorPassword.length() < 8) {
                throw new IllegalStateException(
                        "Coordinator password must contain at least 8 characters."
                );
            }

            if (userRepository.existsByEmail(email)) {
                logger.info(
                        "Coordinator account already exists. Seeding skipped."
                );
                return;
            }

            User coordinator = new User();

            coordinator.setName("Placement Coordinator");
            coordinator.setEmail(email);
            coordinator.setPasswordHash(
                    passwordEncoder.encode(coordinatorPassword)
            );
            coordinator.setRole(Role.COORDINATOR);

            userRepository.save(coordinator);

            logger.info("Initial coordinator account created successfully.");
        };
    }
}
