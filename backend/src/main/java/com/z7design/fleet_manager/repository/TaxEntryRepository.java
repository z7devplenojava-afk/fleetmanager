package com.z7design.fleet_manager.repository;

import com.z7design.fleet_manager.model.TaxEntry;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface TaxEntryRepository extends JpaRepository<TaxEntry, UUID> {
    List<TaxEntry> findByCompanyIdAndCompetenceOrderByCreatedAtDesc(UUID companyId, String competence);
    List<TaxEntry> findByCompanyIdOrderByCompetenceDescCreatedAtDesc(UUID companyId);
    boolean existsByCompanyIdAndSourceDocumentTypeAndSourceDocumentIdAndTaxType(
            UUID companyId, String sourceDocumentType, UUID sourceDocumentId, String taxType);
}
