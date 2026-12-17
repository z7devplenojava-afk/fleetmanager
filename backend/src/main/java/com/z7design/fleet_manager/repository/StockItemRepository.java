package com.z7design.fleet_manager.repository;

import com.z7design.fleet_manager.model.StockItem;
import com.z7design.fleet_manager.model.enums.StockCategory;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface StockItemRepository extends JpaRepository<StockItem, UUID>, JpaSpecificationExecutor<StockItem> {

    // Buscar por código (com LIMIT 1 para proteger contra duplicatas entre empresas)
    @Query(value = "SELECT * FROM stock_items WHERE code = :code LIMIT 1", nativeQuery = true)
    Optional<StockItem> findByCode(@Param("code") String code);

    // Buscar primeiro por código (limita a 1 resultado para evitar NonUniqueResultException em ambientes multi-empresa)
    Optional<StockItem> findFirstByCode(String code);

    // Buscar por nome contendo (case insensitive)
    List<StockItem> findByNameContainingIgnoreCase(String name);

    // Buscar por empresa e código (com LIMIT 1)
    @Query(value = "SELECT * FROM stock_items WHERE company_id = :companyId AND code = :code LIMIT 1", nativeQuery = true)
    Optional<StockItem> findByCompanyIdAndCode(@Param("companyId") UUID companyId, @Param("code") String code);

    // Buscar primeiro por empresa e código (limita a 1 resultado)
    Optional<StockItem> findFirstByCompanyIdAndCode(UUID companyId, String code);

    // Buscar por código sem empresa (legado/admin)
    Optional<StockItem> findByCodeAndCompanyIdIsNull(String code);

    // Buscar por QR Code
    Optional<StockItem> findByQrCode(String qrCode);

    // Buscar por EPI ID (módulo SST)
    Optional<StockItem> findByEpiId(UUID epiId);

    // Buscar por categoria
    List<StockItem> findByCategory(StockCategory category);

    // Buscar ativos
    List<StockItem> findByActiveTrue();

    // Buscar itens pelo número da nota fiscal de entrada
    List<StockItem> findByInvoiceNumber(String invoiceNumber);

    // Buscar por categoria e ativos
    List<StockItem> findByCategoryAndActiveTrue(StockCategory category);

    // Buscar itens com baixo estoque
    @Query("SELECT si FROM StockItem si WHERE si.active = true AND si.currentQuantity <= si.minimumQuantity")
    List<StockItem> findLowStockItems();

    // Buscar itens sem estoque
    @Query("SELECT si FROM StockItem si WHERE si.active = true AND si.currentQuantity = 0")
    List<StockItem> findOutOfStockItems();

    // Buscar por unidade
    List<StockItem> findByUnitId(UUID unitId);

    // Busca com filtros múltiplos via Specification dinâmica (evita erro de CAST bytea para boolean no Hibernate 6 + PostgreSQL)
    default Page<StockItem> findByFilters(
            StockCategory category,
            Boolean active,
            UUID unitId,
            Boolean lowStock,
            String searchTerm,
            Pageable pageable
    ) {
        Specification<StockItem> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (category != null) {
                predicates.add(cb.equal(root.get("category"), category));
            }
            if (active != null) {
                predicates.add(cb.equal(root.get("active"), active));
            }
            if (unitId != null) {
                predicates.add(cb.equal(root.get("unit").get("id"), unitId));
            }
            if (Boolean.TRUE.equals(lowStock)) {
                predicates.add(cb.lessThanOrEqualTo(
                        root.get("currentQuantity"),
                        cb.coalesce(root.get("minimumQuantity"), 0)));
            }
            if (searchTerm != null && !searchTerm.trim().isEmpty()) {
                String pattern = "%" + searchTerm.trim().toLowerCase() + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(cb.coalesce(root.get("name"), "")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("code"), "")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("description"), "")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("sizeVariation"), "")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("notes"), "")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("barcode"), "")), pattern)
                ));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        return findAll(spec, pageable);
    }

    // Busca por texto
    @Query("SELECT si FROM StockItem si WHERE " +
           "LOWER(si.name) LIKE LOWER(CONCAT('%', :searchTerm, '%')) OR " +
           "LOWER(si.code) LIKE LOWER(CONCAT('%', :searchTerm, '%')) OR " +
           "LOWER(COALESCE(si.description, '')) LIKE LOWER(CONCAT('%', :searchTerm, '%')) OR " +
           "LOWER(COALESCE(si.sizeVariation, '')) LIKE LOWER(CONCAT('%', :searchTerm, '%')) OR " +
           "LOWER(COALESCE(si.notes, '')) LIKE LOWER(CONCAT('%', :searchTerm, '%')) OR " +
           "LOWER(COALESCE(si.barcode, '')) LIKE LOWER(CONCAT('%', :searchTerm, '%'))")
    List<StockItem> findBySearchTerm(@Param("searchTerm") String searchTerm);

    // EstatÃ­sticas por categoria
    @Query("SELECT si.category, COUNT(si), SUM(si.currentQuantity) FROM StockItem si WHERE si.active = true GROUP BY si.category")
    List<Object[]> getStatisticsByCategory();

    // Valor total do estoque
    @Query("SELECT SUM(si.currentQuantity * si.unitCost) FROM StockItem si WHERE si.active = true AND si.unitCost IS NOT NULL")
    Double getTotalStockValue();

    // Contar itens por categoria
    Long countByCategoryAndActiveTrue(StockCategory category);

    // Verificar se cÃ³digo jÃ¡ existe
    boolean existsByCodeAndIdNot(String code, UUID id);

    // Verificar se código existe
    boolean existsByCode(String code);

    // Verificar se código existe para a empresa via query nativa (ignora filtro tenant)
    @Query(value = "SELECT CASE WHEN COUNT(*) > 0 THEN TRUE ELSE FALSE END FROM stock_items WHERE (CAST(:companyId AS uuid) IS NULL OR company_id = CAST(:companyId AS uuid)) AND code = :code", nativeQuery = true)
    boolean existsByCompanyIdAndCodeNative(@Param("companyId") UUID companyId, @Param("code") String code);
}
