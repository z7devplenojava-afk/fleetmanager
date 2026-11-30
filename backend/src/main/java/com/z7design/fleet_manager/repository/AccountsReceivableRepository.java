package com.z7design.fleet_manager.repository;

import com.z7design.fleet_manager.model.AccountsReceivable;
import com.z7design.fleet_manager.model.enums.ReceivableStatus;
import com.z7design.fleet_manager.tenant.TenantContext;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Repository
public interface AccountsReceivableRepository extends JpaRepository<AccountsReceivable, UUID> {
    
    // Buscar por tenant (companyId)
    List<AccountsReceivable> findByCompanyId(UUID companyId);
    Page<AccountsReceivable> findByCompanyId(UUID companyId, Pageable pageable);
    List<AccountsReceivable> findByCompanyIdAndStatus(UUID companyId, ReceivableStatus status);
    Page<AccountsReceivable> findByCompanyIdAndStatus(UUID companyId, ReceivableStatus status, Pageable pageable);

    // Buscar com múltiplos filtros respeitando isolamento por tenant
    @Query("SELECT ar FROM AccountsReceivable ar WHERE " +
           "(CAST(:companyId AS uuid) IS NULL OR ar.companyId = :companyId) AND " +
           "(:clientId IS NULL OR ar.client.id = :clientId) AND " +
           "(:status IS NULL OR ar.status = :status) AND " +
           "(:startDate IS NULL OR ar.dueDate >= :startDate) AND " +
           "(:endDate IS NULL OR ar.dueDate <= :endDate) AND " +
           "(:searchTerm IS NULL OR LOWER(ar.description) LIKE LOWER(CONCAT('%', :searchTerm, '%')) OR LOWER(ar.invoiceNumber) LIKE LOWER(CONCAT('%', :searchTerm, '%')))")
    Page<AccountsReceivable> findByFilters(
        @Param("companyId") UUID companyId,
        @Param("clientId") UUID clientId,
        @Param("status") ReceivableStatus status,
        @Param("startDate") LocalDate startDate,
        @Param("endDate") LocalDate endDate,
        @Param("searchTerm") String searchTerm,
        Pageable pageable
    );
    
    // Buscar por cliente
    List<AccountsReceivable> findByClientId(UUID clientId);
    
    // Buscar por status
    List<AccountsReceivable> findByStatus(ReceivableStatus status);
    
    // Buscar por perÃ­odo
    List<AccountsReceivable> findByIssueDateBetween(LocalDate startDate, LocalDate endDate);
    
    // Buscar por data de vencimento
    List<AccountsReceivable> findByDueDateBetween(LocalDate startDate, LocalDate endDate);
    
    // Buscar contas vencidas
    @Query("SELECT ar FROM AccountsReceivable ar WHERE ar.dueDate < :currentDate AND ar.status != 'PAID'")
    List<AccountsReceivable> findOverdueAccounts(@Param("currentDate") LocalDate currentDate);
    
    // Buscar por número da fatura exato ou contendo (query nativa para respeitar unicidade independente de tenantFilter)
    @Query(value = "SELECT * FROM accounts_receivable WHERE invoice_number = :invoiceNumber", nativeQuery = true)
    List<AccountsReceivable> findByInvoiceNumber(@Param("invoiceNumber") String invoiceNumber);
    List<AccountsReceivable> findByInvoiceNumberContainingIgnoreCase(String invoiceNumber);
    
    // Buscar por número da medição
    List<AccountsReceivable> findByMeasurementNumberContainingIgnoreCase(String measurementNumber);
    
    // Buscar por ID da medição (query nativa para ignorar tenantFilter ao verificar unicidade/existência)
    @Query(value = "SELECT * FROM accounts_receivable WHERE measurement_id = :measurementId", nativeQuery = true)
    List<AccountsReceivable> findByMeasurementId(@Param("measurementId") UUID measurementId);

    // Buscar título financeiro vinculado a uma fatura de locação (query nativa para respeitar índice único uk_accounts_receivable_rental_invoice independente de company_id)
    @Query(value = "SELECT * FROM accounts_receivable WHERE rental_invoice_id = :rentalInvoiceId", nativeQuery = true)
    List<AccountsReceivable> findByRentalInvoiceId(@Param("rentalInvoiceId") UUID rentalInvoiceId);
    
    // Buscar por cliente e status
    List<AccountsReceivable> findByClientIdAndStatus(UUID clientId, ReceivableStatus status);
    
    // Buscar contas pendentes por cliente
    @Query("SELECT ar FROM AccountsReceivable ar WHERE ar.client.id = :clientId AND ar.status IN ('PENDING', 'OVERDUE')")
    List<AccountsReceivable> findPendingByClient(@Param("clientId") UUID clientId);
    
    // Buscar contas vencidas por cliente
    @Query("SELECT ar FROM AccountsReceivable ar WHERE ar.client.id = :clientId AND ar.dueDate < :currentDate AND ar.status != 'PAID'")
    List<AccountsReceivable> findOverdueByClient(@Param("clientId") UUID clientId, @Param("currentDate") LocalDate currentDate);
    
    // Buscar com paginaÃ§Ã£o
    Page<AccountsReceivable> findByClientId(UUID clientId, Pageable pageable);
    
    // Buscar por status com paginaÃ§Ã£o
    Page<AccountsReceivable> findByStatus(ReceivableStatus status, Pageable pageable);
    
    // Buscar por perÃ­odo com paginaÃ§Ã£o
    Page<AccountsReceivable> findByIssueDateBetween(LocalDate startDate, LocalDate endDate, Pageable pageable);
    
    // Buscar todas as contas com paginaÃ§Ã£o
    @Query("SELECT ar FROM AccountsReceivable ar ORDER BY ar.dueDate ASC")
    Page<AccountsReceivable> findAllOrderByDueDate(Pageable pageable);
    
    // Contar contas por status
    @Query("SELECT COUNT(ar) FROM AccountsReceivable ar WHERE (CAST(:companyId AS uuid) IS NULL OR ar.companyId = :companyId) AND ar.status = :status")
    Long countByStatusScoped(@Param("companyId") UUID companyId, @Param("status") ReceivableStatus status);

    default Long countByStatus(ReceivableStatus status) {
        return countByStatusScoped(TenantContext.get(), status);
    }
    
    // Contar contas vencidas
    @Query("SELECT COUNT(ar) FROM AccountsReceivable ar WHERE (CAST(:companyId AS uuid) IS NULL OR ar.companyId = :companyId) AND ar.dueDate < :currentDate AND ar.status != 'PAID'")
    Long countOverdueAccountsScoped(@Param("companyId") UUID companyId, @Param("currentDate") LocalDate currentDate);

    default Long countOverdueAccounts(LocalDate currentDate) {
        return countOverdueAccountsScoped(TenantContext.get(), currentDate);
    }
    
    // Somar valores por status
    @Query("SELECT SUM(ar.amount) FROM AccountsReceivable ar WHERE (CAST(:companyId AS uuid) IS NULL OR ar.companyId = :companyId) AND ar.status = :status")
    Double sumAmountByStatusScoped(@Param("companyId") UUID companyId, @Param("status") ReceivableStatus status);

    default Double sumAmountByStatus(ReceivableStatus status) {
        return sumAmountByStatusScoped(TenantContext.get(), status);
    }
    
    // Somar valores pendentes
    @Query("SELECT SUM(ar.amount - ar.amountPaid) FROM AccountsReceivable ar WHERE (CAST(:companyId AS uuid) IS NULL OR ar.companyId = :companyId) AND ar.status IN ('PENDING', 'OVERDUE')")
    Double sumPendingAmountScoped(@Param("companyId") UUID companyId);

    default Double sumPendingAmount() {
        return sumPendingAmountScoped(TenantContext.get());
    }
}

