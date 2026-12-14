package com.z7design.fleet_manager.repository;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import com.z7design.fleet_manager.model.Vacation;
import com.z7design.fleet_manager.model.enums.VacationStatus;

@Repository
public interface VacationRepository extends JpaRepository<Vacation, UUID> {
    @Query("SELECT v FROM Vacation v LEFT JOIN FETCH v.employee LEFT JOIN FETCH v.approvedBy LEFT JOIN FETCH v.periodoAquisitivo WHERE v.employee.id = :employeeId")
    List<Vacation> findByEmployeeId(@org.springframework.data.repository.query.Param("employeeId") UUID employeeId);
    List<Vacation> findByEmployeeIdAndStatus(UUID employeeId, VacationStatus status);
    List<Vacation> findByStartDateBetween(LocalDate startDate, LocalDate endDate);
    List<Vacation> findByStatus(VacationStatus status);
    long countByStatus(VacationStatus status);
    
    @Query("SELECT v FROM Vacation v LEFT JOIN FETCH v.employee LEFT JOIN FETCH v.approvedBy")
    List<Vacation> findAllWithEmployee();
    
    @Query("SELECT v FROM Vacation v LEFT JOIN FETCH v.employee LEFT JOIN FETCH v.approvedBy WHERE v.status = :status")
    List<Vacation> findByStatusWithEmployee(VacationStatus status);

    /**
     * Fase 2: idempotencia do processamento de ferias coletivas - ja existe
     * solicitacao gerada para este colaborador nesta coletiva?
     */
    boolean existsByFeriasColetivasIdAndEmployeeId(UUID feriasColetivasId, UUID employeeId);

    /** Fase 2: todas as solicitacoes geradas por uma coletiva. */
    List<Vacation> findByFeriasColetivasId(UUID feriasColetivasId);

    @Query("SELECT v FROM Vacation v LEFT JOIN FETCH v.employee LEFT JOIN FETCH v.approvedBy WHERE v.employee.companyId = :companyId")
    List<Vacation> findAllWithEmployeeByCompanyId(@org.springframework.data.repository.query.Param("companyId") UUID companyId);

    @Query("SELECT v FROM Vacation v LEFT JOIN FETCH v.employee LEFT JOIN FETCH v.approvedBy WHERE v.employee.companyId = :companyId AND v.status = :status")
    List<Vacation> findByStatusWithEmployeeByCompanyId(@org.springframework.data.repository.query.Param("companyId") UUID companyId,
                                                       @org.springframework.data.repository.query.Param("status") VacationStatus status);

    @Query("SELECT v FROM Vacation v LEFT JOIN FETCH v.employee LEFT JOIN FETCH v.approvedBy LEFT JOIN FETCH v.periodoAquisitivo WHERE v.employee.id = :employeeId AND v.employee.companyId = :companyId")
    List<Vacation> findByEmployeeIdAndCompanyId(@org.springframework.data.repository.query.Param("employeeId") UUID employeeId,
                                                @org.springframework.data.repository.query.Param("companyId") UUID companyId);

    @Query("SELECT v FROM Vacation v WHERE v.employee.id = :employeeId AND v.status = :status AND v.employee.companyId = :companyId")
    List<Vacation> findByEmployeeIdAndStatusAndCompanyId(@org.springframework.data.repository.query.Param("employeeId") UUID employeeId,
                                                         @org.springframework.data.repository.query.Param("status") VacationStatus status,
                                                         @org.springframework.data.repository.query.Param("companyId") UUID companyId);

    @Query("SELECT v FROM Vacation v WHERE v.employee.companyId = :companyId AND v.startDate BETWEEN :startDate AND :endDate")
    List<Vacation> findByStartDateBetweenAndCompanyId(@org.springframework.data.repository.query.Param("companyId") UUID companyId,
                                                      @org.springframework.data.repository.query.Param("startDate") LocalDate startDate,
                                                      @org.springframework.data.repository.query.Param("endDate") LocalDate endDate);
} 
