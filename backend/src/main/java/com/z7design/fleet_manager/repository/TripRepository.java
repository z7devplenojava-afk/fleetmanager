package com.z7design.fleet_manager.repository;

import com.z7design.fleet_manager.model.Trip;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface TripRepository extends JpaRepository<Trip, UUID> {

    List<Trip> findByTripDateOrderByPlannedDepartureTimeAsc(LocalDate tripDate);

    List<Trip> findByTripDateAndRouteIdOrderByPlannedDepartureTimeAsc(LocalDate tripDate, UUID routeId);

    List<Trip> findByEscalaId(UUID escalaId);

    List<Trip> findByVehicleIdOrderByTripDateDescStartTimeDesc(UUID vehicleId);

    boolean existsByEscalaIdAndStatusIn(UUID escalaId, Collection<Trip.TripStatus> statuses);

    @Query("SELECT t FROM Trip t WHERE (t.route.companyId = :companyId OR t.vehicle.companyId = :companyId)")
    List<Trip> findByCompanyId(@Param("companyId") UUID companyId);

    @Query("SELECT t FROM Trip t WHERE t.tripDate = :tripDate AND (t.route.companyId = :companyId OR t.vehicle.companyId = :companyId) ORDER BY t.plannedDepartureTime ASC")
    List<Trip> findByTripDateAndCompanyIdOrderByPlannedDepartureTimeAsc(@Param("tripDate") LocalDate tripDate, @Param("companyId") UUID companyId);

    @Query("SELECT t FROM Trip t WHERE t.tripDate = :tripDate AND t.route.id = :routeId AND (t.route.companyId = :companyId OR t.vehicle.companyId = :companyId) ORDER BY t.plannedDepartureTime ASC")
    List<Trip> findByTripDateAndRouteIdAndCompanyIdOrderByPlannedDepartureTimeAsc(@Param("tripDate") LocalDate tripDate, @Param("routeId") UUID routeId, @Param("companyId") UUID companyId);
}
