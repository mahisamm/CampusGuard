package com.collegeconnect.backend.repository;

import com.collegeconnect.backend.model.ClaimMessage;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ClaimMessageRepository extends JpaRepository<ClaimMessage, Long> {

    @EntityGraph(attributePaths = "sender")
    List<ClaimMessage> findByClaimIdOrderByCreatedAtAsc(Long claimId);

    void deleteByClaimId(Long claimId);
}
