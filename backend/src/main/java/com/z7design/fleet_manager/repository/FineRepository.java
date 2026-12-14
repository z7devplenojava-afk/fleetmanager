package com.z7design.fleet_manager.repository;

import com.z7design.fleet_manager.model.Fine;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Repository
public interface FineRepository extends JpaRepository<Fine, UUID> {
    
    List<Fine> findByVehicleId(UUID vehicleId);
    
    List<Fine> findByStatus(Fine.FineStatus status);
    
    List<Fine> findByVehicleIdAndStatus(UUID vehicleId, Fine.FineStatus status);

    List<Fine> findByDriverId(UUID driverId);
    
    @Query("SELECT f FROM Fine f WHERE f.vehicle.plate = :plate")
    List<Fine> findByVehiclePlate(@Param("plate") String plate);
    
    @Query("SELECT SUM(f.amount) FROM Fine f WHERE f.vehicle.id = :vehicleId AND f.status = 'PENDING'")
    Double getTotalPendingAmountByVehicleId(@Param("vehicleId") UUID vehicleId);
    
    List<Fine> findByDueDateBeforeAndStatus(LocalDate date, Fine.FineStatus status);
    
    /** Multas PENDING vencendo até a data limite que ainda precisam de algum alerta (próxima do vencimento ou vencida). */
    @Query("SELECT f FROM Fine f WHERE f.status = :status AND f.dueDate IS NOT NULL AND f.dueDate <= :limitDate "
            + "AND ((f.dueReminderSent IS NULL OR f.dueReminderSent = false) "
            + "OR (f.overdueReminderSent IS NULL OR f.overdueReminderSent = false))")
    List<Fine> findPendingFinesNeedingDueReminder(@Param("status") Fine.FineStatus status,
                                                  @Param("limitDate") LocalDate limitDate);
    
    @Query("SELECT f FROM Fine f LEFT JOIN FETCH f.vehicle LEFT JOIN FETCH f.driver")
    List<Fine> findAllWithRelations();

    @Query("SELECT f FROM Fine f LEFT JOIN FETCH f.vehicle LEFT JOIN FETCH f.driver WHERE f.vehicle.companyId = :companyId")
    List<Fine> findByVehicleCompanyId(@Param("companyId") UUID companyId);

    @Query("SELECT f FROM Fine f LEFT JOIN FETCH f.vehicle LEFT JOIN FETCH f.driver WHERE f.vehicle.companyId = :companyId AND f.status = :status")
    List<Fine> findByVehicleCompanyIdAndStatus(@Param("companyId") UUID companyId, @Param("status") Fine.FineStatus status);

    @Query("SELECT f FROM Fine f LEFT JOIN FETCH f.vehicle LEFT JOIN FETCH f.driver WHERE f.vehicle.id = :vehicleId AND f.vehicle.companyId = :companyId")
    List<Fine> findByVehicleIdAndCompanyId(@Param("vehicleId") UUID vehicleId, @Param("companyId") UUID companyId);

    @Query("SELECT f FROM Fine f LEFT JOIN FETCH f.vehicle LEFT JOIN FETCH f.driver WHERE f.vehicle.id = :vehicleId AND f.status = :status AND f.vehicle.companyId = :companyId")
    List<Fine> findByVehicleIdAndStatusAndCompanyId(@Param("vehicleId") UUID vehicleId, @Param("status") Fine.FineStatus status, @Param("companyId") UUID companyId);

    @Query("SELECT f FROM Fine f LEFT JOIN FETCH f.vehicle LEFT JOIN FETCH f.driver WHERE f.driver.id = :driverId AND f.vehicle.companyId = :companyId")
    List<Fine> findByDriverIdAndCompanyId(@Param("driverId") UUID driverId, @Param("companyId") UUID companyId);
} 
