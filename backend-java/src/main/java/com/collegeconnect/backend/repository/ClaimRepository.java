package com.collegeconnect.backend.repository;

import com.collegeconnect.backend.model.Claim;
import com.collegeconnect.backend.model.ClaimStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ClaimRepository extends JpaRepository<Claim, Long> {

    @EntityGraph(attributePaths = {"item", "item.reportedBy", "claimer", "organization"})
    Optional<Claim> findWithDetailsById(Long id);

    /** Every claim the user is party to, as claimant or as the reporter of the item. */
    @EntityGraph(attributePaths = {"item", "item.reportedBy", "claimer"})
    @Query("""
            SELECT c FROM Claim c
            WHERE c.claimer.id = :userId OR c.item.reportedBy.id = :userId
            ORDER BY c.createdAt DESC
            """)
    List<Claim> findAllForUser(@Param("userId") Long userId);

    @EntityGraph(attributePaths = {"item", "item.reportedBy", "claimer"})
    Page<Claim> findByOrganizationIdOrderByCreatedAtDesc(Long organizationId, Pageable pageable);

    /**
     * Counts every item's claims in one query. Callers build a map from the result
     * rather than issuing a count per row.
     */
    @Query("SELECT c.item.id, COUNT(c) FROM Claim c WHERE c.item.id IN :itemIds GROUP BY c.item.id")
    List<Object[]> countByItemIds(@Param("itemIds") List<Long> itemIds);

    long countByItemId(Long itemId);

    boolean existsByItemIdAndClaimerIdAndStatusIn(Long itemId, Long claimerId, List<ClaimStatus> statuses);

    List<Claim> findByItemId(Long itemId);

    long countByOrganizationIdAndStatus(Long organizationId, ClaimStatus status);

    long countByOrganizationIdAndFlaggedTrue(Long organizationId);

    @EntityGraph(attributePaths = {"item", "item.reportedBy", "claimer"})
    List<Claim> findByOrganizationIdAndStatus(Long organizationId, ClaimStatus status);

    @EntityGraph(attributePaths = {"item", "item.reportedBy", "claimer"})
    Page<Claim> findByOrganizationIdAndStatus(Long organizationId, ClaimStatus status, Pageable pageable);
}
