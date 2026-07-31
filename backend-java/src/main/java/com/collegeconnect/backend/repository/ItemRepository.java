package com.collegeconnect.backend.repository;

import com.collegeconnect.backend.model.Item;
import com.collegeconnect.backend.model.ItemStatus;
import com.collegeconnect.backend.model.ItemType;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface ItemRepository extends JpaRepository<Item, Long> {

    /**
     * Feed query. Filtering and paging happen in SQL; the entity graph pulls the
     * to-one associations the DTO needs in the same round trip.
     *
     * <p>Null parameters disable their clause, which keeps one indexed query serving
     * every filter combination instead of loading the table and filtering in Java.
     */
    @EntityGraph(attributePaths = {"reportedBy", "zone", "attachment", "organization"})
    @Query("""
            SELECT i FROM Item i
            WHERE i.organization.id = :orgId
              AND (:type IS NULL OR i.type = :type)
              AND (:category IS NULL OR i.category = :category)
              AND (:zoneId IS NULL OR i.zone.id = :zoneId)
              AND (:includeResolved = TRUE OR i.status NOT IN
                   (com.collegeconnect.backend.model.ItemStatus.RETURNED,
                    com.collegeconnect.backend.model.ItemStatus.ARCHIVED))
              AND (:q IS NULL OR LOWER(i.searchText) LIKE CONCAT('%', :q, '%'))
            """)
    Page<Item> search(@Param("orgId") Long orgId,
                      @Param("type") ItemType type,
                      @Param("category") String category,
                      @Param("zoneId") Long zoneId,
                      @Param("q") String q,
                      @Param("includeResolved") boolean includeResolved,
                      Pageable pageable);

    @EntityGraph(attributePaths = {"reportedBy", "zone", "attachment", "organization"})
    Optional<Item> findWithDetailsById(Long id);

    /**
     * Row-locks the item for the duration of the caller's transaction.
     *
     * <p>Used only where two requests could otherwise both read {@code ACTIVE},
     * both decide the item is claimable, and both write a conflicting outcome —
     * see {@code ClaimService.accept}. The second transaction blocks here until
     * the first commits, then re-reads the status it actually left behind.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT i FROM Item i WHERE i.id = :id")
    Optional<Item> findByIdForUpdate(@Param("id") Long id);

    @EntityGraph(attributePaths = {"reportedBy", "zone", "attachment", "organization"})
    List<Item> findByReportedByIdOrderByCreatedAtDesc(Long userId);

    /** Candidate pool for the match engine: open counterparts within the same org. */
    @EntityGraph(attributePaths = {"zone", "organization", "reportedBy"})
    @Query("""
            SELECT i FROM Item i
            WHERE i.organization.id = :orgId
              AND i.type = :type
              AND i.status IN (com.collegeconnect.backend.model.ItemStatus.ACTIVE,
                               com.collegeconnect.backend.model.ItemStatus.AGING,
                               com.collegeconnect.backend.model.ItemStatus.UNCLAIMED)
              AND i.id <> :excludeId
            """)
    List<Item> findMatchCandidates(@Param("orgId") Long orgId,
                                   @Param("type") ItemType type,
                                   @Param("excludeId") Long excludeId);

    long countByOrganizationId(Long organizationId);

    long countByOrganizationIdAndType(Long organizationId, ItemType type);

    long countByOrganizationIdAndStatus(Long organizationId, ItemStatus status);

    /** Drives the nightly retention sweep, scoped to one organisation at a time. */
    List<Item> findByOrganizationIdAndStatusInAndCreatedAtBefore(
            Long organizationId, List<ItemStatus> statuses, Instant cutoff);

    /** Trend chart: every item reported in a window, regardless of status. */
    List<Item> findByOrganizationIdAndCreatedAtGreaterThanEqual(Long organizationId, Instant since);

    @Query("""
            SELECT COALESCE(z.building, 'Unspecified'), COUNT(i)
            FROM Item i LEFT JOIN i.zone z
            WHERE i.organization.id = :orgId
            GROUP BY z.building
            ORDER BY COUNT(i) DESC
            """)
    List<Object[]> countByBuilding(@Param("orgId") Long orgId);

    @Query("""
            SELECT i.category, COUNT(i)
            FROM Item i
            WHERE i.organization.id = :orgId
            GROUP BY i.category
            ORDER BY COUNT(i) DESC
            """)
    List<Object[]> countByCategory(@Param("orgId") Long orgId);

    @Query("""
            SELECT i FROM Item i
            WHERE i.organization.id = :orgId
              AND i.status = com.collegeconnect.backend.model.ItemStatus.RETURNED
              AND i.resolvedAt IS NOT NULL
            """)
    List<Item> findResolvedForCycleTime(@Param("orgId") Long orgId);

    boolean existsByOrganizationIdAndTagCode(Long organizationId, String tagCode);
}
