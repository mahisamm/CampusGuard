package com.collegeconnect.backend.repository;

import com.collegeconnect.backend.model.MatchSuggestion;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface MatchSuggestionRepository extends JpaRepository<MatchSuggestion, Long> {

    Optional<MatchSuggestion> findByLostItemIdAndFoundItemId(Long lostItemId, Long foundItemId);

    /** Live suggestions touching either side of a user's own reports. */
    @EntityGraph(attributePaths = {"lostItem", "foundItem", "lostItem.reportedBy", "foundItem.reportedBy"})
    @Query("""
            SELECT m FROM MatchSuggestion m
            WHERE m.dismissed = FALSE
              AND (m.lostItem.reportedBy.id = :userId OR m.foundItem.reportedBy.id = :userId)
            ORDER BY m.score DESC, m.createdAt DESC
            """)
    List<MatchSuggestion> findLiveForUser(@Param("userId") Long userId);

    @EntityGraph(attributePaths = {"lostItem", "foundItem"})
    @Query("""
            SELECT m FROM MatchSuggestion m
            WHERE m.dismissed = FALSE AND (m.lostItem.id = :itemId OR m.foundItem.id = :itemId)
            ORDER BY m.score DESC
            """)
    List<MatchSuggestion> findLiveForItem(@Param("itemId") Long itemId);

    void deleteByLostItemIdOrFoundItemId(Long lostItemId, Long foundItemId);
}
