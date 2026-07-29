package com.collegeconnect.backend.repository;

import com.collegeconnect.backend.model.Role;
import com.collegeconnect.backend.model.User;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    @EntityGraph(attributePaths = "organization")
    Optional<User> findByEmailIgnoreCase(String email);

    /** Used by the auth filter on every request; org is always needed downstream. */
    @EntityGraph(attributePaths = "organization")
    Optional<User> findWithOrganizationById(Long id);

    boolean existsByEmailIgnoreCase(String email);

    long countByOrganizationId(Long organizationId);

    List<User> findByOrganizationIdAndRole(Long organizationId, Role role);

    @EntityGraph(attributePaths = "organization")
    org.springframework.data.domain.Page<User> findByOrganizationIdOrderByCreatedAtDesc(
            Long organizationId, Pageable pageable);

    @EntityGraph(attributePaths = "organization")
    java.util.Optional<User> findByIdAndOrganizationId(Long id, Long organizationId);

    @Query("""
            SELECT u FROM User u
            WHERE u.organization.id = :orgId AND u.trustScore > 0 AND u.suspended = false
            ORDER BY u.trustScore DESC, u.name ASC
            """)
    List<User> findLeaderboard(@Param("orgId") Long orgId, Pageable pageable);

    @Query("""
            SELECT COALESCE(u.department, 'Unassigned'), SUM(u.trustScore)
            FROM User u
            WHERE u.organization.id = :orgId AND u.trustScore > 0
            GROUP BY u.department
            ORDER BY SUM(u.trustScore) DESC
            """)
    List<Object[]> sumTrustByDepartment(@Param("orgId") Long orgId);
}
