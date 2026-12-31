package com.z7design.fleet_manager.repository;

import com.z7design.fleet_manager.model.CompanyFiscalProfile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface CompanyFiscalProfileRepository extends JpaRepository<CompanyFiscalProfile, UUID> {
    Optional<CompanyFiscalProfile> findByCompanyId(UUID companyId);
}
