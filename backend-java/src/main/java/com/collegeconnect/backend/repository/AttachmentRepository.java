package com.collegeconnect.backend.repository;

import com.collegeconnect.backend.model.Attachment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface AttachmentRepository extends JpaRepository<Attachment, Long> {

    /** Tenant-scoped fetch: an attachment id from another campus must not resolve. */
    Optional<Attachment> findByIdAndOrganizationId(Long id, Long organizationId);

    /** Identical bytes uploaded twice reuse one row. */
    Optional<Attachment> findFirstByOrganizationIdAndSha256(Long organizationId, String sha256);
}
