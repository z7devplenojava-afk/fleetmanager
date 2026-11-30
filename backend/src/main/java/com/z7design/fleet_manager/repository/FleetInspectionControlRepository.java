package com.z7design.fleet_manager.repository;

import com.z7design.fleet_manager.model.FleetInspectionControl;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface FleetInspectionControlRepository extends JpaRepository<FleetInspectionControl, UUID> {

    List<FleetInspectionControl> findByCompanyId(UUID companyId);
    Page<FleetInspectionControl> findByCompanyId(UUID companyId, Pageable pageable);

    Optional<FleetInspectionControl> findByIdAndCompanyId(UUID id, UUID companyId);

    Optional<FleetInspectionControl> findFirstByPlateAndCategoryAndCompanyId(String plate, String category, UUID companyId);

    List<FleetInspectionControl> findByPlateAndCompanyId(String plate, UUID companyId);

    @Query("SELECT c FROM FleetInspectionControl c WHERE " +
           "(CAST(:companyId AS uuid) IS NULL OR c.companyId = :companyId) AND " +
           "(:category IS NULL OR c.category = :category) AND " +
           "(:clientName IS NULL OR LOWER(c.clientName) = LOWER(:clientName)) AND " +
           "(:overallStatus IS NULL OR c.overallStatus = :overallStatus) AND " +
           "(:searchTerm IS NULL OR " +
           " LOWER(c.plate) LIKE LOWER(CONCAT('%', :searchTerm, '%')) OR " +
           " LOWER(c.clientName) LIKE LOWER(CONCAT('%', :searchTerm, '%')) OR " +
           " LOWER(c.locationCity) LIKE LOWER(CONCAT('%', :searchTerm, '%')) OR " +
           " LOWER(c.vehicleEquipment) LIKE LOWER(CONCAT('%', :searchTerm, '%')) OR " +
           " LOWER(c.situationNotes) LIKE LOWER(CONCAT('%', :searchTerm, '%')))")
    Page<FleetInspectionControl> findByFilters(
        @Param("companyId") UUID companyId,
        @Param("category") String category,
        @Param("clientName") String clientName,
        @Param("overallStatus") String overallStatus,
        @Param("searchTerm") String searchTerm,
        Pageable pageable
    );

    @Query("SELECT COUNT(c) FROM FleetInspectionControl c WHERE " +
           "(CAST(:companyId AS uuid) IS NULL OR c.companyId = :companyId) AND " +
           "(:category IS NULL OR c.category = :category) AND " +
           "(:overallStatus IS NULL OR c.overallStatus = :overallStatus)")
    long countByStatus(
        @Param("companyId") UUID companyId,
        @Param("category") String category,
        @Param("overallStatus") String overallStatus
    );

    @Query("SELECT COUNT(c) FROM FleetInspectionControl c WHERE " +
           "(CAST(:companyId AS uuid) IS NULL OR c.companyId = :companyId) AND " +
           "(:category IS NULL OR c.category = :category)")
    long countTotal(
        @Param("companyId") UUID companyId,
        @Param("category") String category
    );

    @Query("SELECT DISTINCT c.clientName FROM FleetInspectionControl c WHERE " +
           "(CAST(:companyId AS uuid) IS NULL OR c.companyId = :companyId) AND " +
           "c.clientName IS NOT NULL AND TRIM(c.clientName) != '' " +
           "ORDER BY c.clientName ASC")
    List<String> findDistinctClientNames(@Param("companyId") UUID companyId);

    @Query("SELECT DISTINCT c.category FROM FleetInspectionControl c WHERE " +
           "(CAST(:companyId AS uuid) IS NULL OR c.companyId = :companyId) " +
           "ORDER BY c.category ASC")
    List<String> findDistinctCategories(@Param("companyId") UUID companyId);
}
