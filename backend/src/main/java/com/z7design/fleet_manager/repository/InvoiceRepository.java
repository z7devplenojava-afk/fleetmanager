package com.z7design.fleet_manager.repository;

import com.z7design.fleet_manager.model.Invoice;
import com.z7design.fleet_manager.tenant.TenantContext;
import com.z7design.fleet_manager.model.enums.ExpenseStatus;
import com.z7design.fleet_manager.model.enums.ExpenseType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.data.jpa.repository.EntityGraph;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface InvoiceRepository extends JpaRepository<Invoice, java.util.UUID> {
    
    // Buscar por status
    List<Invoice> findByStatus(ExpenseStatus status);
    Page<Invoice> findByStatus(ExpenseStatus status, Pageable pageable);
    
    // Buscar por companyId
    List<Invoice> findByCompanyId(UUID companyId);
    Page<Invoice> findByCompanyId(UUID companyId, Pageable pageable);
    List<Invoice> findByCompanyIdAndStatus(UUID companyId, ExpenseStatus status);
    Page<Invoice> findByCompanyIdAndStatus(UUID companyId, ExpenseStatus status, Pageable pageable);
    List<Invoice> findByCompanyIdAndType(UUID companyId, ExpenseType type);
    Page<Invoice> findByCompanyIdAndType(UUID companyId, ExpenseType type, Pageable pageable);
    
    // Buscar por tipo
    List<Invoice> findByType(ExpenseType type);
    Page<Invoice> findByType(ExpenseType type, Pageable pageable);
    
    // Buscar por fornecedor
    List<Invoice> findBySupplierId(java.util.UUID supplierId);
    Page<Invoice> findBySupplierId(java.util.UUID supplierId, Pageable pageable);
    
    // Buscar por cliente
    List<Invoice> findByClientId(java.util.UUID clientId);
    Page<Invoice> findByClientId(java.util.UUID clientId, Pageable pageable);
    
    // Buscar por contrato
    List<Invoice> findByContractId(java.util.UUID contractId);
    Page<Invoice> findByContractId(java.util.UUID contractId, Pageable pageable);
    
    // Buscar por data de vencimento
    List<Invoice> findByDueDate(LocalDate dueDate);
    List<Invoice> findByDueDateBetween(LocalDate startDate, LocalDate endDate);
    
    // Buscar por data de pagamento
    List<Invoice> findByPaymentDate(LocalDate paymentDate);
    List<Invoice> findByPaymentDateBetween(LocalDate startDate, LocalDate endDate);
    
    // Buscar faturas vinculadas a uma Ordem de Serviço de Manutenção (rastreabilidade)
    List<Invoice> findByWorkOrderId(java.util.UUID workOrderId);
    
    // Buscar por categoria
    List<Invoice> findByCategory(String category);
    Page<Invoice> findByCategory(String category, Pageable pageable);
    
    // Buscar por número da fatura
    List<Invoice> findByInvoiceNumberContaining(String invoiceNumber);
    Optional<Invoice> findFirstByInvoiceNumber(String invoiceNumber);
    List<Invoice> findByNotesContaining(String text);
    List<Invoice> findByNotesContainingOrDescriptionContaining(String notes, String description);

    // Verificar se número de fatura existe no banco (query nativa com filtro de tenant)
    @Query(value = "SELECT COUNT(*) > 0 FROM invoices WHERE invoice_number = :invoiceNumber " +
            "AND (CAST(:companyId AS uuid) IS NULL OR company_id = CAST(:companyId AS uuid))", nativeQuery = true)
    boolean existsByInvoiceNumberNativeScoped(@Param("invoiceNumber") String invoiceNumber,
            @Param("companyId") UUID companyId);

    default boolean existsByInvoiceNumberNative(String invoiceNumber) {
        return existsByInvoiceNumberNativeScoped(invoiceNumber, TenantContext.get());
    }

    // Verificar se número de fatura existe globalmente no banco (sem filtro de tenant, respeitando constraint UNIQUE global)
    @Query(value = "SELECT EXISTS(SELECT 1 FROM invoices WHERE invoice_number = :invoiceNumber)", nativeQuery = true)
    boolean existsByInvoiceNumberGlobalNative(@Param("invoiceNumber") String invoiceNumber);

    // Buscar por nÃºmero de despesa SIGLO
    Optional<Invoice> findByExpenseNumberAndInstallmentSeq(String expenseNumber, Integer installmentSeq);
    Optional<Invoice> findFirstByExpenseNumber(String expenseNumber);
    
    // Buscar por descriÃ§Ã£o
    List<Invoice> findByDescriptionContainingIgnoreCase(String description);
    
    // Buscar por cÃ³digo de barras
    List<Invoice> findByBarcode(String barcode);
    
    // Buscar faturas vencidas
    @Query("SELECT i FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.dueDate < :date AND i.status NOT IN ('PAGA', 'CANCELADA')")
    List<Invoice> findOverdueInvoicesScoped(@Param("companyId") UUID companyId, @Param("date") LocalDate date);

    default List<Invoice> findOverdueInvoices(LocalDate date) {
        return findOverdueInvoicesScoped(TenantContext.get(), date);
    }
    
    // Buscar faturas vencidas por unidade
    @Query("SELECT i FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.unit.id = :unitId AND i.dueDate < :date AND i.status NOT IN ('PAGA', 'CANCELADA')")
    List<Invoice> findOverdueInvoicesByUnitScoped(@Param("companyId") UUID companyId, @Param("unitId") UUID unitId, @Param("date") LocalDate date);

    default List<Invoice> findOverdueInvoicesByUnit(UUID unitId, LocalDate date) {
        return findOverdueInvoicesByUnitScoped(TenantContext.get(), unitId, date);
    }
    
    // Buscar faturas vencendo em breve
    @Query("SELECT i FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.dueDate BETWEEN :startDate AND :endDate AND i.status NOT IN ('PAGA', 'CANCELADA')")
    List<Invoice> findInvoicesDueSoonScoped(@Param("companyId") UUID companyId, @Param("startDate") LocalDate startDate, @Param("endDate") LocalDate endDate);

    default List<Invoice> findInvoicesDueSoon(LocalDate startDate, LocalDate endDate) {
        return findInvoicesDueSoonScoped(TenantContext.get(), startDate, endDate);
    }
    
    // Buscar faturas vencendo em breve por unidade
    @Query("SELECT i FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.unit.id = :unitId AND i.dueDate BETWEEN :startDate AND :endDate AND i.status NOT IN ('PAGA', 'CANCELADA')")
    List<Invoice> findInvoicesDueSoonByUnitScoped(@Param("companyId") UUID companyId, @Param("unitId") UUID unitId, @Param("startDate") LocalDate startDate, @Param("endDate") LocalDate endDate);

    default List<Invoice> findInvoicesDueSoonByUnit(UUID unitId, LocalDate startDate, LocalDate endDate) {
        return findInvoicesDueSoonByUnitScoped(TenantContext.get(), unitId, startDate, endDate);
    }
    
    // Buscar faturas pagas em um período
    @Query("SELECT i FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.paymentDate BETWEEN :startDate AND :endDate AND i.status = 'PAGA'")
    List<Invoice> findPaidInvoicesInPeriodScoped(@Param("companyId") UUID companyId, @Param("startDate") LocalDate startDate, @Param("endDate") LocalDate endDate);

    default List<Invoice> findPaidInvoicesInPeriod(LocalDate startDate, LocalDate endDate) {
        return findPaidInvoicesInPeriodScoped(TenantContext.get(), startDate, endDate);
    }
    
    // Buscar faturas pagas em um período por unidade
    @Query("SELECT i FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.unit.id = :unitId AND i.paymentDate BETWEEN :startDate AND :endDate AND i.status = 'PAGA'")
    List<Invoice> findPaidInvoicesInPeriodByUnitScoped(@Param("companyId") UUID companyId, @Param("unitId") UUID unitId, @Param("startDate") LocalDate startDate, @Param("endDate") LocalDate endDate);

    default List<Invoice> findPaidInvoicesInPeriodByUnit(UUID unitId, LocalDate startDate, LocalDate endDate) {
        return findPaidInvoicesInPeriodByUnitScoped(TenantContext.get(), unitId, startDate, endDate);
    }
    
    // Buscar por categoria e unidade
    List<Invoice> findByCategoryAndUnitId(String category, UUID unitId);
    Page<Invoice> findByCategoryAndUnitId(String category, UUID unitId, Pageable pageable);
    
    // Buscar por nÃºmero da fatura e unidade
    List<Invoice> findByInvoiceNumberContainingAndUnitId(String invoiceNumber, UUID unitId);
    
    // Buscar por descriÃ§Ã£o e unidade
    List<Invoice> findByDescriptionContainingIgnoreCaseAndUnitId(String description, UUID unitId);
    
    // Buscar por cÃ³digo de barras e unidade
    List<Invoice> findByBarcodeAndUnitId(String barcode, UUID unitId);
    
    // Buscar por unidade
    List<Invoice> findByUnitId(UUID unitId);
    Page<Invoice> findByUnitId(UUID unitId, Pageable pageable);
    
    // Buscar por unidade e status
    List<Invoice> findByUnitIdAndStatus(UUID unitId, ExpenseStatus status);
    Page<Invoice> findByUnitIdAndStatus(UUID unitId, ExpenseStatus status, Pageable pageable);
    
    // Buscar por unidade e tipo
    List<Invoice> findByUnitIdAndType(UUID unitId, ExpenseType type);
    Page<Invoice> findByUnitIdAndType(UUID unitId, ExpenseType type, Pageable pageable);
    
    // Buscar por mÃºltiplas unidades
    List<Invoice> findByUnitIdIn(List<UUID> unitIds);
    Page<Invoice> findByUnitIdIn(List<UUID> unitIds, Pageable pageable);
    
    // Buscar por mÃºltiplas unidades e status
    List<Invoice> findByUnitIdInAndStatus(List<UUID> unitIds, ExpenseStatus status);
    Page<Invoice> findByUnitIdInAndStatus(List<UUID> unitIds, ExpenseStatus status, Pageable pageable);
    
    // Buscar por mÃºltiplas unidades e perÃ­odo
    List<Invoice> findByUnitIdInAndDueDateBetween(List<UUID> unitIds, LocalDate startDate, LocalDate endDate);
    Page<Invoice> findByUnitIdInAndDueDateBetween(List<UUID> unitIds, LocalDate startDate, LocalDate endDate, Pageable pageable);
    
    // Busca avançada com múltiplos filtros
    @Query("SELECT i FROM Invoice i WHERE " +
           "(CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND " +
           "(:status IS NULL OR i.status = :status) AND " +
           "(:type IS NULL OR i.type = :type) AND " +
           "(CAST(:supplierId AS uuid) IS NULL OR i.supplier.id = :supplierId) AND " +
           "(CAST(:clientId AS uuid) IS NULL OR i.client.id = :clientId) AND " +
           "(CAST(:unitId AS uuid) IS NULL OR i.unit.id = :unitId) AND " +
           "(CAST(:category AS string) IS NULL OR i.category = CAST(:category AS string)) AND " +
           "(CAST(:description AS string) IS NULL OR LOWER(COALESCE(i.description, '')) LIKE LOWER(CONCAT('%', CAST(:description AS string), '%')) OR LOWER(COALESCE(i.invoiceNumber, '')) LIKE LOWER(CONCAT('%', CAST(:description AS string), '%'))) AND " +
           "(CAST(:startDate AS java.time.LocalDate) IS NULL OR i.dueDate >= :startDate) AND " +
           "(CAST(:endDate AS java.time.LocalDate) IS NULL OR i.dueDate <= :endDate)")
    Page<Invoice> findByAdvancedFiltersScoped(
        @Param("companyId") UUID companyId,
        @Param("status") ExpenseStatus status,
        @Param("type") ExpenseType type,
        @Param("supplierId") java.util.UUID supplierId,
        @Param("clientId") java.util.UUID clientId,
        @Param("unitId") UUID unitId,
        @Param("category") String category,
        @Param("description") String description,
        @Param("startDate") LocalDate startDate,
        @Param("endDate") LocalDate endDate,
        Pageable pageable
    );

    default Page<Invoice> findByAdvancedFilters(
        ExpenseStatus status,
        ExpenseType type,
        java.util.UUID supplierId,
        java.util.UUID clientId,
        UUID unitId,
        String category,
        String description,
        LocalDate startDate,
        LocalDate endDate,
        Pageable pageable
    ) {
        return findByAdvancedFiltersScoped(TenantContext.get(), status, type, supplierId, clientId, unitId, category, description, startDate, endDate, pageable);
    }
    
    // Calcular valor total por status
    @Query("SELECT i.status, SUM(i.amount) FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) GROUP BY i.status")
    List<Object[]> sumAmountByStatusScoped(@Param("companyId") UUID companyId);

    default List<Object[]> sumAmountByStatus() {
        return sumAmountByStatusScoped(TenantContext.get());
    }
    
    // Calcular valor total por status e unidade
    @Query("SELECT i.status, SUM(i.amount) FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.unit.id = :unitId GROUP BY i.status")
    List<Object[]> sumAmountByStatusAndUnitScoped(@Param("companyId") UUID companyId, @Param("unitId") UUID unitId);

    default List<Object[]> sumAmountByStatusAndUnit(UUID unitId) {
        return sumAmountByStatusAndUnitScoped(TenantContext.get(), unitId);
    }
    
    // Calcular valor total por tipo
    @Query("SELECT i.type, SUM(i.amount) FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) GROUP BY i.type")
    List<Object[]> sumAmountByTypeScoped(@Param("companyId") UUID companyId);

    default List<Object[]> sumAmountByType() {
        return sumAmountByTypeScoped(TenantContext.get());
    }
    
    // Calcular valor total por tipo e unidade
    @Query("SELECT i.type, SUM(i.amount) FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.unit.id = :unitId GROUP BY i.type")
    List<Object[]> sumAmountByTypeAndUnitScoped(@Param("companyId") UUID companyId, @Param("unitId") UUID unitId);

    default List<Object[]> sumAmountByTypeAndUnit(UUID unitId) {
        return sumAmountByTypeAndUnitScoped(TenantContext.get(), unitId);
    }
    
    // Calcular valor total por fornecedor
    @Query("SELECT i.supplier.name, SUM(i.amount) FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.supplier IS NOT NULL GROUP BY i.supplier.name")
    List<Object[]> sumAmountBySupplierScoped(@Param("companyId") UUID companyId);

    default List<Object[]> sumAmountBySupplier() {
        return sumAmountBySupplierScoped(TenantContext.get());
    }
    
    // Calcular valor total por fornecedor e unidade
    @Query("SELECT i.supplier.name, SUM(i.amount) FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.unit.id = :unitId AND i.supplier IS NOT NULL GROUP BY i.supplier.name")
    List<Object[]> sumAmountBySupplierAndUnitScoped(@Param("companyId") UUID companyId, @Param("unitId") UUID unitId);

    default List<Object[]> sumAmountBySupplierAndUnit(UUID unitId) {
        return sumAmountBySupplierAndUnitScoped(TenantContext.get(), unitId);
    }
    
    // Calcular valor total por categoria
    @Query("SELECT i.category, SUM(i.amount) FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.category IS NOT NULL GROUP BY i.category")
    List<Object[]> sumAmountByCategoryScoped(@Param("companyId") UUID companyId);

    default List<Object[]> sumAmountByCategory() {
        return sumAmountByCategoryScoped(TenantContext.get());
    }
    
    // Calcular valor total por categoria e unidade
    @Query("SELECT i.category, SUM(i.amount) FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.unit.id = :unitId AND i.category IS NOT NULL GROUP BY i.category")
    List<Object[]> sumAmountByCategoryAndUnitScoped(@Param("companyId") UUID companyId, @Param("unitId") UUID unitId);

    default List<Object[]> sumAmountByCategoryAndUnit(UUID unitId) {
        return sumAmountByCategoryAndUnitScoped(TenantContext.get(), unitId);
    }
    
    // Contar faturas por status
    @Query("SELECT i.status, COUNT(i) FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) GROUP BY i.status")
    List<Object[]> countByStatusScoped(@Param("companyId") UUID companyId);

    default List<Object[]> countByStatus() {
        return countByStatusScoped(TenantContext.get());
    }
    
    // Contar faturas por status e unidade
    @Query("SELECT i.status, COUNT(i) FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.unit.id = :unitId GROUP BY i.status")
    List<Object[]> countByStatusAndUnitScoped(@Param("companyId") UUID companyId, @Param("unitId") UUID unitId);

    default List<Object[]> countByStatusAndUnit(UUID unitId) {
        return countByStatusAndUnitScoped(TenantContext.get(), unitId);
    }
    
    // Contar faturas por tipo
    @Query("SELECT i.type, COUNT(i) FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) GROUP BY i.type")
    List<Object[]> countByTypeScoped(@Param("companyId") UUID companyId);

    default List<Object[]> countByType() {
        return countByTypeScoped(TenantContext.get());
    }
    
    // Contar faturas por tipo e unidade
    @Query("SELECT i.type, COUNT(i) FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.unit.id = :unitId GROUP BY i.type")
    List<Object[]> countByTypeAndUnitScoped(@Param("companyId") UUID companyId, @Param("unitId") UUID unitId);

    default List<Object[]> countByTypeAndUnit(UUID unitId) {
        return countByTypeAndUnitScoped(TenantContext.get(), unitId);
    }
    
    // Valor total de faturas pagas em um período
    @Query("SELECT SUM(i.amount) FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.paymentDate BETWEEN :startDate AND :endDate AND i.status = 'PAGA'")
    BigDecimal getTotalPaidInPeriodScoped(@Param("companyId") UUID companyId, @Param("startDate") LocalDate startDate, @Param("endDate") LocalDate endDate);

    default BigDecimal getTotalPaidInPeriod(LocalDate startDate, LocalDate endDate) {
        return getTotalPaidInPeriodScoped(TenantContext.get(), startDate, endDate);
    }
    
    // Valor total de faturas pagas em um período por unidade
    @Query("SELECT SUM(i.amount) FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.unit.id = :unitId AND i.paymentDate BETWEEN :startDate AND :endDate AND i.status = 'PAGA'")
    BigDecimal getTotalPaidInPeriodByUnitScoped(@Param("companyId") UUID companyId, @Param("unitId") UUID unitId, @Param("startDate") LocalDate startDate, @Param("endDate") LocalDate endDate);

    default BigDecimal getTotalPaidInPeriodByUnit(UUID unitId, LocalDate startDate, LocalDate endDate) {
        return getTotalPaidInPeriodByUnitScoped(TenantContext.get(), unitId, startDate, endDate);
    }
    
    // Valor total de faturas pendentes
    @Query("SELECT SUM(i.amount) FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.status = 'PENDENTE'")
    BigDecimal getTotalPendingScoped(@Param("companyId") UUID companyId);

    default BigDecimal getTotalPending() {
        return getTotalPendingScoped(TenantContext.get());
    }
    
    // Valor total de faturas pendentes por unidade
    @Query("SELECT SUM(i.amount) FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.unit.id = :unitId AND i.status = 'PENDENTE'")
    BigDecimal getTotalPendingByUnitScoped(@Param("companyId") UUID companyId, @Param("unitId") UUID unitId);

    default BigDecimal getTotalPendingByUnit(UUID unitId) {
        return getTotalPendingByUnitScoped(TenantContext.get(), unitId);
    }
    
    // Valor total de faturas vencidas
    @Query("SELECT SUM(i.amount) FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.dueDate < :date AND i.status NOT IN ('PAGA', 'CANCELADA')")
    BigDecimal getTotalOverdueScoped(@Param("companyId") UUID companyId, @Param("date") LocalDate date);

    default BigDecimal getTotalOverdue(LocalDate date) {
        return getTotalOverdueScoped(TenantContext.get(), date);
    }
    
    // Valor total de faturas vencidas por unidade
    @Query("SELECT SUM(i.amount) FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.unit.id = :unitId AND i.dueDate < :date AND i.status NOT IN ('PAGA', 'CANCELADA')")
    BigDecimal getTotalOverdueByUnitScoped(@Param("companyId") UUID companyId, @Param("unitId") UUID unitId, @Param("date") LocalDate date);

    default BigDecimal getTotalOverdueByUnit(UUID unitId, LocalDate date) {
        return getTotalOverdueByUnitScoped(TenantContext.get(), unitId, date);
    }

    // Nota: manter assinaturas herdadas; o EntityGraph nÃ£o altera nullability
    @Override
    @EntityGraph(attributePaths = {"supplier", "client", "contract", "unit"})
    List<Invoice> findAll();

    @Override
    @EntityGraph(attributePaths = {"supplier", "client", "contract", "unit"})
    Page<Invoice> findAll(@org.springframework.lang.NonNull Pageable pageable);

    // ---- Centros de Custo ----
    long countByCentroCusto(String centroCusto);

    @Query("SELECT COALESCE(SUM(i.amount),0) FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND (:centro IS NULL OR i.centroCusto = :centro) AND (:start IS NULL OR i.dueDate >= :start) AND (:end IS NULL OR i.dueDate <= :end)")
    BigDecimal sumByCentroCustoAndPeriodScoped(@Param("companyId") UUID companyId,
                                               @Param("centro") String centro,
                                               @Param("start") LocalDate start,
                                               @Param("end") LocalDate end);

    default BigDecimal sumByCentroCustoAndPeriod(String centro, LocalDate start, LocalDate end) {
        return sumByCentroCustoAndPeriodScoped(TenantContext.get(), centro, start, end);
    }

    @Query("SELECT i FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND (:centro IS NULL OR i.centroCusto = :centro) AND (:start IS NULL OR i.dueDate >= :start) AND (:end IS NULL OR i.dueDate <= :end)")
    List<Invoice> findByCentroCustoAndPeriodScoped(@Param("companyId") UUID companyId,
                                                   @Param("centro") String centro,
                                                   @Param("start") LocalDate start,
                                                   @Param("end") LocalDate end);

    default List<Invoice> findByCentroCustoAndPeriod(String centro, LocalDate start, LocalDate end) {
        return findByCentroCustoAndPeriodScoped(TenantContext.get(), centro, start, end);
    }
    
    // Buscar categorias únicas
    @Query("SELECT DISTINCT i.category FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.category IS NOT NULL ORDER BY i.category")
    List<String> findDistinctCategoriesScoped(@Param("companyId") UUID companyId);

    default List<String> findDistinctCategories() {
        return findDistinctCategoriesScoped(TenantContext.get());
    }
    
    // Buscar centros de custo únicos
    @Query("SELECT DISTINCT i.centroCusto FROM Invoice i WHERE (CAST(:companyId AS uuid) IS NULL OR i.companyId = :companyId) AND i.centroCusto IS NOT NULL ORDER BY i.centroCusto")
    List<String> findDistinctCostCentersScoped(@Param("companyId") UUID companyId);

    default List<String> findDistinctCostCenters() {
        return findDistinctCostCentersScoped(TenantContext.get());
    }
    
    // Buscar centros de custo da tabela cost_centers
    @Query("SELECT cc.name FROM CostCenter cc WHERE cc.status = 'ACTIVE' ORDER BY cc.name")
    List<String> findActiveCostCenterNames();
    
    // Buscar todos os centros de custo da tabela cost_centers (incluindo inativos)
    @Query("SELECT cc.name FROM CostCenter cc ORDER BY cc.name")
    List<String> findAllCostCenterNames();
    
    // Buscar invoice por ID com todos os relacionamentos carregados (evita LazyInitializationException)
    @EntityGraph(attributePaths = {"supplier", "client", "contract", "unit"})
    @Query("SELECT i FROM Invoice i WHERE i.id = :id")
    Optional<Invoice> findByIdWithRelations(@Param("id") UUID id);
} 
