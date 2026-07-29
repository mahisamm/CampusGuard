package com.collegeconnect.backend.repository;

import com.collegeconnect.backend.model.Organization;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface OrganizationRepository extends JpaRepository<Organization, Long> {

    /** Exact-match domain lookup — the sole gate for tenancy assignment. */
    Optional<Organization> findByEmailDomainIgnoreCaseAndActiveTrue(String emailDomain);

    Optional<Organization> findBySlug(String slug);

    boolean existsByEmailDomainIgnoreCase(String emailDomain);
}
