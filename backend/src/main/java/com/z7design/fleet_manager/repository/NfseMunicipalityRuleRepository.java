package com.z7design.fleet_manager.repository;

import com.z7design.fleet_manager.model.NfseMunicipalityRule;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface NfseMunicipalityRuleRepository extends JpaRepository<NfseMunicipalityRule, String> {
    List<NfseMunicipalityRule> findAllByOrderByMunicipalityNameAsc();
    List<NfseMunicipalityRule> findByMunicipalityNameContainingIgnoreCaseOrIbgeCodeContainingOrderByMunicipalityNameAsc(
            String municipalityName, String ibgeCode);
}
