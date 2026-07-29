package com.collegeconnect.backend.repository;

import com.collegeconnect.backend.model.AuditEvent;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AuditEventRepository extends JpaRepository<AuditEvent, Long> {

    Page<AuditEvent> findByOrganizationIdOrderByCreatedAtDesc(Long organizationId, Pageable pageable);

    /** Evidence trail for one claim, oldest first, as an adjudicator would read it. */
    List<AuditEvent> findByEntityTypeAndEntityIdOrderByCreatedAtAsc(String entityType, Long entityId);
}
