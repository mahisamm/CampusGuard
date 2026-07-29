package com.collegeconnect.backend.repository;

import com.collegeconnect.backend.model.Zone;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ZoneRepository extends JpaRepository<Zone, Long> {

    List<Zone> findByOrganizationIdAndActiveTrueOrderByBuildingAscNameAsc(Long organizationId);

    Optional<Zone> findByIdAndOrganizationId(Long id, Long organizationId);

    Optional<Zone> findFirstByOrganizationIdAndIsDeskTrue(Long organizationId);
}
