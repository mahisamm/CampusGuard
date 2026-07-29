package com.collegeconnect.backend.repository;

import com.collegeconnect.backend.model.TrustLedger;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TrustLedgerRepository extends JpaRepository<TrustLedger, Long> {

    List<TrustLedger> findByUserIdOrderByCreatedAtDesc(Long userId, Pageable pageable);

    boolean existsByUserIdAndRefTypeAndRefIdAndReason(Long userId, String refType, Long refId, String reason);
}
