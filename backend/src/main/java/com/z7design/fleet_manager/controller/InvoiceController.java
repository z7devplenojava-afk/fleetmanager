package com.z7design.fleet_manager.controller;

import com.z7design.fleet_manager.dto.InvoiceDTO;
import com.z7design.fleet_manager.dto.ClientDTO;
import com.z7design.fleet_manager.dto.ClientSelectDTO;
import com.z7design.fleet_manager.model.Invoice;
import com.z7design.fleet_manager.model.enums.ExpenseStatus;
import com.z7design.fleet_manager.model.enums.ExpenseType;
import com.z7design.fleet_manager.model.enums.ClientStatus;
import com.z7design.fleet_manager.service.InvoiceService;
import com.z7design.fleet_manager.service.ClientService;
import com.z7design.fleet_manager.exception.ResourceNotFoundException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.Map;
import java.util.HashMap;

@RestController
@RequestMapping("/api/invoices")
@RequiredArgsConstructor
public class InvoiceController {
    
    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(InvoiceController.class);

    private final InvoiceService invoiceService;
    private final @org.springframework.context.annotation.Lazy ClientService clientService;
    private final com.z7design.fleet_manager.service.ExpensePdfImportService expensePdfImportService;
    private final com.z7design.fleet_manager.service.BoletoParserService boletoParserService;
    private final com.z7design.fleet_manager.service.FileStorageService fileStorageService;
    private final com.z7design.fleet_manager.service.NfseParserService nfseParserService;
    private final com.z7design.fleet_manager.repository.SupplierRepository supplierRepository;
    
    @GetMapping
    @Operation(summary = "Listar todas as faturas", description = "Retorna uma lista paginada de todas as faturas com filtros opcionais")
    @ApiResponses(value = {
            @ApiResponse(responseCode = "200", description = "Lista de faturas retornada com sucesso"),
            @ApiResponse(responseCode = "403", description = "Acesso negado")
    })
    public ResponseEntity<Page<InvoiceDTO>> getAll(
            @RequestParam(value = "status", required = false) ExpenseStatus status,
            @RequestParam(value = "type", required = false) ExpenseType type,
            @RequestParam(value = "supplierId", required = false) java.util.UUID supplierId,
            @RequestParam(value = "clientId", required = false) java.util.UUID clientId,
            @RequestParam(value = "unitId", required = false) UUID unitId,
            @RequestParam(value = "category", required = false) String category,
            @RequestParam(value = "description", required = false) String description,
            @RequestParam(value = "searchTerm", required = false) String searchTerm,
            @RequestParam(value = "startDate", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(value = "endDate", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @Parameter(description = "Parâmetros de paginação") Pageable pageable) {
        try {
            // Corrigir chamadas sem page/size: definir defaults seguros
            if (pageable == null || pageable.isUnpaged() || pageable.getPageSize() <= 0) {
                pageable = org.springframework.data.domain.PageRequest.of(0, 20);
            }
            String search = (searchTerm != null && !searchTerm.isBlank()) ? searchTerm : description;
            Page<Invoice> invoices = invoiceService.findByAdvancedFilters(
                    status, type, supplierId, clientId, unitId, category, search, startDate, endDate, pageable);
            Page<InvoiceDTO> dtos = invoices.map(InvoiceDTO::fromEntity);
            return ResponseEntity.ok(dtos);
        } catch (Exception e) {
            log.error("Erro em GET /api/invoices", e);
            // Avoid Page.empty() serialization issue with Unpaged and avoid size=0
            return ResponseEntity.ok(new org.springframework.data.domain.PageImpl<>(java.util.List.of(), org.springframework.data.domain.PageRequest.of(0, 1), 0));
        }
    }
    
    @GetMapping("/all")
    @Operation(summary = "Listar todas as faturas (sem paginaÃ§Ã£o)", description = "Retorna uma lista completa de todas as faturas")
    public ResponseEntity<List<InvoiceDTO>> getAllWithoutPagination() {
        try {
            List<Invoice> invoices = invoiceService.findAll();
            List<InvoiceDTO> dtos = invoices.stream().map(InvoiceDTO::fromEntity).collect(Collectors.toList());
            return ResponseEntity.ok(dtos);
        } catch (Exception e) {
            log.error("Erro em GET /api/invoices/all", e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/{id}")
    @Operation(summary = "Buscar fatura por ID", description = "Retorna uma fatura especÃ­fica pelo seu ID")
    @ApiResponses(value = {
            @ApiResponse(responseCode = "200", description = "Fatura encontrada"),
            @ApiResponse(responseCode = "404", description = "Fatura nÃ£o encontrada"),
            @ApiResponse(responseCode = "403", description = "Acesso negado")
    })
    public ResponseEntity<InvoiceDTO> getById(@PathVariable("id") String id) {
        try {
            log.info("GET /api/invoices/{} - Buscando fatura por ID", id);
            UUID invoiceId = UUID.fromString(id);
            Optional<Invoice> invoiceOpt = invoiceService.findById(invoiceId);
            
            if (invoiceOpt.isEmpty()) {
                log.warn("âš ï¸ Fatura nÃ£o encontrada: {}", id);
                throw new ResourceNotFoundException("Fatura nÃ£o encontrada");
            }
            
            Invoice invoice = invoiceOpt.get();
            log.debug("âœ… Fatura encontrada: {} - {}", invoice.getId(), invoice.getDescription());
            
            InvoiceDTO dto = InvoiceDTO.fromEntity(invoice);
            log.debug("âœ… DTO criado com sucesso para fatura: {}", id);
            
            return ResponseEntity.ok(dto);
        } catch (IllegalArgumentException e) {
            log.error("âŒ ID invÃ¡lido: {}", id, e);
            throw new ResourceNotFoundException("ID de fatura invÃ¡lido: " + id);
        } catch (ResourceNotFoundException e) {
            throw e;
        } catch (Exception e) {
            log.error("âŒ Erro ao buscar fatura {}: {}", id, e.getMessage(), e);
            throw new RuntimeException("Erro ao buscar fatura: " + e.getMessage(), e);
        }
    }
    
    @GetMapping("/status/{status}")
    @Operation(summary = "Buscar faturas por status", description = "Retorna faturas com um status especÃ­fico")
    public ResponseEntity<List<InvoiceDTO>> getByStatus(@PathVariable("status") ExpenseStatus status) {
        try {
            List<Invoice> invoices = invoiceService.findByStatus(status);
            List<InvoiceDTO> dtos = invoices.stream().map(InvoiceDTO::fromEntity).collect(Collectors.toList());
            return ResponseEntity.ok(dtos);
        } catch (Exception e) {
            log.error("Erro ao buscar faturas por status {}: {}", status, e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/type/{type}")
    @Operation(summary = "Buscar faturas por tipo", description = "Retorna faturas de um tipo especÃ­fico (Fixa/VariÃ¡vel)")
    public ResponseEntity<List<InvoiceDTO>> getByType(@PathVariable("type") ExpenseType type) {
        try {
            List<Invoice> invoices = invoiceService.findByType(type);
            List<InvoiceDTO> dtos = invoices.stream().map(InvoiceDTO::fromEntity).collect(Collectors.toList());
            return ResponseEntity.ok(dtos);
        } catch (Exception e) {
            log.error("Erro ao buscar faturas por tipo {}: {}", type, e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/supplier/{supplierId}")
    @Operation(summary = "Buscar faturas por fornecedor", description = "Retorna faturas de um fornecedor especÃ­fico")
    public ResponseEntity<List<InvoiceDTO>> getBySupplier(@PathVariable("supplierId") String supplierId) {
        try {
            return ResponseEntity.ok(invoiceService.findBySupplier(UUID.fromString(supplierId)).stream().map(InvoiceDTO::fromEntity).toList());
        } catch (Exception e) {
            log.error("Erro ao buscar faturas por fornecedor {}: {}", supplierId, e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/client/{clientId}")
    @Operation(summary = "Buscar faturas por cliente", description = "Retorna faturas de um cliente especÃ­fico")
    public ResponseEntity<List<InvoiceDTO>> getByClient(@PathVariable("clientId") String clientId) {
        try {
            return ResponseEntity.ok(invoiceService.findByClient(UUID.fromString(clientId)).stream().map(InvoiceDTO::fromEntity).toList());
        } catch (Exception e) {
            log.error("Erro ao buscar faturas por cliente {}: {}", clientId, e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/category/{category}")
    @Operation(summary = "Buscar faturas por categoria", description = "Retorna faturas de uma categoria especÃ­fica")
    public ResponseEntity<List<InvoiceDTO>> getByCategory(@PathVariable("category") String category) {
        try {
            List<Invoice> invoices = invoiceService.findByCategory(category);
            List<InvoiceDTO> dtos = invoices.stream().map(InvoiceDTO::fromEntity).collect(Collectors.toList());
            return ResponseEntity.ok(dtos);
        } catch (Exception e) {
            log.error("Erro ao buscar faturas por categoria {}: {}", category, e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/search/invoice-number")
    @Operation(summary = "Buscar nÃºmeros de fatura", description = "Retorna nÃºmeros de fatura que contenham o termo pesquisado")
    public ResponseEntity<List<String>> searchInvoiceNumbers(@RequestParam(value = "term") String term) {
        try {
            List<Invoice> invoices = invoiceService.findByInvoiceNumber(term);
            List<String> invoiceNumbers = invoices.stream()
                .map(Invoice::getInvoiceNumber)
                .distinct()
                .collect(Collectors.toList());
            return ResponseEntity.ok(invoiceNumbers);
        } catch (Exception e) {
            log.error("Erro ao buscar números de fatura com termo {}: {}", term, e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/overdue")
    @Operation(summary = "Buscar faturas vencidas", description = "Retorna faturas que estÃ£o vencidas")
    public ResponseEntity<List<InvoiceDTO>> getOverdueInvoices() {
        try {
            List<Invoice> invoices = invoiceService.findOverdueInvoices();
            List<InvoiceDTO> dtos = invoices.stream().map(InvoiceDTO::fromEntity).collect(Collectors.toList());
            return ResponseEntity.ok(dtos);
        } catch (Exception e) {
            log.error("Erro em GET /api/invoices/overdue", e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/due-soon/{days}")
    @Operation(summary = "Buscar faturas vencendo em breve", description = "Retorna faturas que vencem nos prÃ³ximos X dias")
    public ResponseEntity<List<InvoiceDTO>> getInvoicesDueSoon(@PathVariable("days") int days) {
        try {
            List<Invoice> invoices = invoiceService.findInvoicesDueSoon(days);
            List<InvoiceDTO> dtos = invoices.stream().map(InvoiceDTO::fromEntity).collect(Collectors.toList());
            return ResponseEntity.ok(dtos);
        } catch (Exception e) {
            log.error("Erro em GET /api/invoices/due-soon/{}", days, e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/paid-in-period")
    @Operation(summary = "Buscar faturas pagas em perÃ­odo", description = "Retorna faturas pagas em um perÃ­odo especÃ­fico")
    public ResponseEntity<List<InvoiceDTO>> getPaidInPeriod(
            @RequestParam(value = "startDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(value = "endDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {
        try {
            List<Invoice> invoices = invoiceService.findPaidInvoicesInPeriod(startDate, endDate);
            List<InvoiceDTO> dtos = invoices.stream().map(InvoiceDTO::fromEntity).collect(Collectors.toList());
            return ResponseEntity.ok(dtos);
        } catch (Exception e) {
            log.error("Erro ao buscar faturas pagas no período {} a {}: {}", startDate, endDate, e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/filters")
    @Operation(summary = "Buscar faturas com filtros avanÃ§ados", description = "Busca faturas aplicando mÃºltiplos filtros")
    public ResponseEntity<Page<InvoiceDTO>> getByAdvancedFilters(
            @RequestParam(value = "status", required = false) ExpenseStatus status,
            @RequestParam(value = "type", required = false) ExpenseType type,
            @RequestParam(value = "supplierId", required = false) java.util.UUID supplierId,
            @RequestParam(value = "clientId", required = false) java.util.UUID clientId,
            @RequestParam(value = "unitId", required = false) UUID unitId,
            @RequestParam(value = "category", required = false) String category,
            @RequestParam(value = "description", required = false) String description,
            @RequestParam(value = "startDate", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(value = "endDate", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            Pageable pageable) {
        try {
            Page<Invoice> invoices = invoiceService.findByAdvancedFilters(status, type, supplierId, clientId, unitId, category, description, startDate, endDate, pageable);
            Page<InvoiceDTO> dtos = invoices.map(InvoiceDTO::fromEntity);
            return ResponseEntity.ok(dtos);
        } catch (Exception e) {
            log.error("Erro ao buscar faturas com filtros avançados: {}", e.getMessage(), e);
            return ResponseEntity.ok(new org.springframework.data.domain.PageImpl<>(java.util.List.of(), org.springframework.data.domain.PageRequest.of(0, 1), 0));
        }
    }
    
    @PostMapping
    @Operation(summary = "Criar nova fatura", description = "Cria uma nova fatura no sistema")
    @ApiResponses(value = {
            @ApiResponse(responseCode = "200", description = "Fatura criada com sucesso"),
            @ApiResponse(responseCode = "400", description = "Dados invÃ¡lidos"),
            @ApiResponse(responseCode = "403", description = "Acesso negado")
    })
    public ResponseEntity<InvoiceDTO> create(@Valid @RequestBody InvoiceDTO invoiceDTO) {
        try {
            log.info("POST /api/invoices - Criando nova fatura");
            log.info("Dados recebidos: {}", invoiceDTO);
            
            // Criar nova fatura e mapear dados do DTO
            Invoice invoice = new Invoice();
            invoiceService.updateInvoiceFromDTO(invoice, invoiceDTO);
            
            // Salvar a fatura
            Invoice saved = invoiceService.save(invoice);
            
            log.info("âœ… Fatura criada com sucesso - ID: {}", saved.getId());
            return ResponseEntity.ok(InvoiceDTO.fromEntity(saved));
            
        } catch (Exception e) {
            log.error("âŒ Erro ao criar fatura: {}", e.getMessage(), e);
            return ResponseEntity.badRequest().build();
        }
    }
    
    @PutMapping("/{id}")
    @Operation(summary = "Atualizar fatura", description = "Atualiza os dados de uma fatura existente")
    @ApiResponses(value = {
            @ApiResponse(responseCode = "200", description = "Fatura atualizada com sucesso"),
            @ApiResponse(responseCode = "400", description = "Dados invÃ¡lidos"),
            @ApiResponse(responseCode = "404", description = "Fatura nÃ£o encontrada"),
            @ApiResponse(responseCode = "403", description = "Acesso negado")
    })
    public ResponseEntity<InvoiceDTO> update(@PathVariable("id") String id, @Valid @RequestBody InvoiceDTO invoiceDTO) {
        try {
            log.info("PUT /api/invoices/{} - Atualizando fatura", id);
            log.info("Dados recebidos: {}", invoiceDTO);
            
            // ValidaÃ§Ãµes especÃ­ficas
            if (invoiceDTO.getDescription() == null || invoiceDTO.getDescription().trim().isEmpty()) {
                log.error("DescriÃ§Ã£o Ã© obrigatÃ³ria");
                return ResponseEntity.badRequest().build();
            }
            
            if (invoiceDTO.getAmount() == null || invoiceDTO.getAmount().compareTo(BigDecimal.ZERO) <= 0) {
                log.error("Valor Ã© obrigatÃ³rio e deve ser maior que zero");
                return ResponseEntity.badRequest().build();
            }
            
            if (invoiceDTO.getStatus() == null) {
                log.error("Status Ã© obrigatÃ³rio");
                return ResponseEntity.badRequest().build();
            }
            
            if (invoiceDTO.getIssueDate() == null) {
                log.error("Data de emissÃ£o Ã© obrigatÃ³ria");
                return ResponseEntity.badRequest().build();
            }
            
            if (invoiceDTO.getDueDate() == null) {
                log.error("Data de vencimento Ã© obrigatÃ³ria");
                return ResponseEntity.badRequest().build();
            }
            
            Invoice updated = invoiceService.update(UUID.fromString(id), invoiceDTO);
            
            log.info("âœ… Fatura atualizada com sucesso - ID: {}", updated.getId());
            return ResponseEntity.ok(InvoiceDTO.fromEntity(updated));
            
        } catch (Exception e) {
            log.error("âŒ Erro ao atualizar fatura: {}", e.getMessage(), e);
            return ResponseEntity.badRequest().build();
        }
    }
    
    @DeleteMapping("/{id}")
    @Operation(summary = "Excluir fatura", description = "Exclui uma fatura do sistema")
    @ApiResponses(value = {
            @ApiResponse(responseCode = "204", description = "Fatura excluÃ­da com sucesso"),
            @ApiResponse(responseCode = "404", description = "Fatura nÃ£o encontrada"),
            @ApiResponse(responseCode = "403", description = "Acesso negado")
    })
    public ResponseEntity<Void> delete(@PathVariable("id") String id) {
        try {
            invoiceService.deleteById(UUID.fromString(id));
            return ResponseEntity.noContent().build();
        } catch (Exception e) {
            log.error("Erro ao excluir fatura {}: {}", id, e.getMessage(), e);
            return ResponseEntity.badRequest().build();
        }
    }
    
    @PatchMapping("/{id}/status")
    @Operation(summary = "Atualizar status da fatura", description = "Atualiza apenas o status de uma fatura")
    public ResponseEntity<InvoiceDTO> updateStatus(@PathVariable("id") String id, @RequestParam(value = "status") ExpenseStatus status) {
        try {
            Invoice updated = invoiceService.updateStatus(UUID.fromString(id), status);
            return ResponseEntity.ok(InvoiceDTO.fromEntity(updated));
        } catch (Exception e) {
            log.error("Erro ao atualizar status da fatura {}: {}", id, e.getMessage(), e);
            return ResponseEntity.badRequest().build();
        }
    }
    
    @PatchMapping("/{id}/mark-as-paid")
    @Operation(summary = "Marcar fatura como paga", description = "Marca uma fatura como paga")
    public ResponseEntity<InvoiceDTO> markAsPaid(@PathVariable("id") String id, @RequestParam(value = "paymentDate", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate paymentDate) {
        try {
            Invoice updated = invoiceService.markAsPaid(UUID.fromString(id), paymentDate);
            return ResponseEntity.ok(InvoiceDTO.fromEntity(updated));
        } catch (Exception e) {
            log.error("Erro ao marcar fatura como paga {}: {}", id, e.getMessage(), e);
            return ResponseEntity.badRequest().build();
        }
    }
    
    @PatchMapping("/{id}/cancel")
    @Operation(summary = "Cancelar fatura", description = "Cancela uma fatura")
    public ResponseEntity<InvoiceDTO> cancel(@PathVariable("id") String id) {
        try {
            Invoice updated = invoiceService.cancel(UUID.fromString(id));
            return ResponseEntity.ok(InvoiceDTO.fromEntity(updated));
        } catch (Exception e) {
            log.error("Erro ao cancelar fatura {}: {}", id, e.getMessage(), e);
            return ResponseEntity.badRequest().build();
        }
    }
    
    // Endpoints de relatÃ³rios
    @GetMapping("/reports/amount-by-status")
    @Operation(summary = "RelatÃ³rio de valores por status", description = "Retorna o valor total das faturas agrupado por status")
    public ResponseEntity<List<Object[]>> getAmountByStatus() {
        try {
            return ResponseEntity.ok(invoiceService.getAmountByStatus());
        } catch (Exception e) {
            log.error("Erro ao buscar relatório de valores por status: {}", e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/reports/amount-by-type")
    @Operation(summary = "RelatÃ³rio de valores por tipo", description = "Retorna o valor total das faturas agrupado por tipo (Fixa/VariÃ¡vel)")
    public ResponseEntity<List<Object[]>> getAmountByType() {
        try {
            return ResponseEntity.ok(invoiceService.getAmountByType());
        } catch (Exception e) {
            log.error("Erro ao buscar relatório de valores por tipo: {}", e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/reports/amount-by-supplier")
    @Operation(summary = "RelatÃ³rio de valores por fornecedor", description = "Retorna o valor total das faturas agrupado por fornecedor")
    public ResponseEntity<List<Object[]>> getAmountBySupplier() {
        try {
            return ResponseEntity.ok(invoiceService.getAmountBySupplier());
        } catch (Exception e) {
            log.error("Erro ao buscar relatório de valores por fornecedor: {}", e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/reports/amount-by-category")
    @Operation(summary = "RelatÃ³rio de valores por categoria", description = "Retorna o valor total das faturas agrupado por categoria")
    public ResponseEntity<List<Object[]>> getAmountByCategory() {
        try {
            return ResponseEntity.ok(invoiceService.getAmountByCategory());
        } catch (Exception e) {
            log.error("Erro ao buscar relatório de valores por categoria: {}", e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/reports/count-by-status")
    @Operation(summary = "RelatÃ³rio de contagem por status", description = "Retorna a quantidade de faturas agrupada por status")
    public ResponseEntity<List<Object[]>> getCountByStatus() {
        try {
            return ResponseEntity.ok(invoiceService.getCountByStatus());
        } catch (Exception e) {
            log.error("Erro ao buscar relatório de contagem por status: {}", e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/reports/count-by-type")
    @Operation(summary = "RelatÃ³rio de contagem por tipo", description = "Retorna a quantidade de faturas agrupada por tipo")
    public ResponseEntity<List<Object[]>> getCountByType() {
        try {
            return ResponseEntity.ok(invoiceService.getCountByType());
        } catch (Exception e) {
            log.error("Erro ao buscar relatório de contagem por tipo: {}", e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/reports/total-paid-in-period")
    @Operation(summary = "Total pago em perÃ­odo", description = "Retorna o valor total pago em um perÃ­odo especÃ­fico")
    public ResponseEntity<BigDecimal> getTotalPaidInPeriod(
            @RequestParam(value = "startDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(value = "endDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {
        try {
            return ResponseEntity.ok(invoiceService.getTotalPaidInPeriod(startDate, endDate));
        } catch (Exception e) {
            log.error("Erro ao buscar total pago no período {} a {}: {}", startDate, endDate, e.getMessage(), e);
            return ResponseEntity.ok(BigDecimal.ZERO);
        }
    }
    
    @GetMapping("/reports/total-pending")
    @Operation(summary = "Total pendente", description = "Retorna o valor total das faturas pendentes")
    public ResponseEntity<BigDecimal> getTotalPending() {
        try {
            return ResponseEntity.ok(invoiceService.getTotalPending());
        } catch (Exception e) {
            log.error("Erro ao buscar total pendente: {}", e.getMessage(), e);
            return ResponseEntity.ok(BigDecimal.ZERO);
        }
    }
    
    @GetMapping("/reports/total-overdue")
    @Operation(summary = "Total vencido", description = "Retorna o valor total das faturas vencidas")
    public ResponseEntity<BigDecimal> getTotalOverdue() {
        try {
            return ResponseEntity.ok(invoiceService.getTotalOverdue());
        } catch (Exception e) {
            log.error("Erro ao buscar total vencido: {}", e.getMessage(), e);
            return ResponseEntity.ok(BigDecimal.ZERO);
        }
    }
    
    @GetMapping("/reports/summary")
    @Operation(summary = "Resumo financeiro", description = "Retorna um resumo completo das faturas (pendentes, vencidas, pagas)")
    public ResponseEntity<Map<String, Object>> getFinancialSummary() {
        try {
            Map<String, Object> summary = new HashMap<>();
            summary.put("totalPending", invoiceService.getTotalPending());
            summary.put("totalOverdue", invoiceService.getTotalOverdue());
            summary.put("totalPaid", invoiceService.getTotalPaidInPeriod(LocalDate.now().minusMonths(1), LocalDate.now()));
            summary.put("countPending", invoiceService.findByStatus(ExpenseStatus.PENDENTE).size());
            summary.put("countOverdue", invoiceService.findOverdueInvoices().size());
            return ResponseEntity.ok(summary);
        } catch (Exception e) {
            log.error("Erro em GET /api/invoices/reports/summary", e);
            Map<String, Object> summary = new HashMap<>();
            summary.put("totalPending", java.math.BigDecimal.ZERO);
            summary.put("totalOverdue", java.math.BigDecimal.ZERO);
            summary.put("totalPaid", java.math.BigDecimal.ZERO);
            summary.put("countPending", 0);
            summary.put("countOverdue", 0);
            return ResponseEntity.ok(summary);
        }
    }
    
    // ---- RelatÃ³rios por Centro de Custo ----
    @GetMapping("/reports/by-cost-center")
    @Operation(summary = "RelatÃ³rio por centro de custo", description = "Retorna total e lista de faturas por centro de custo e perÃ­odo")
    public ResponseEntity<CostCenterReport> reportByCostCenter(
            @RequestParam(value = "centro", required = false) String centro,
            @RequestParam(value = "startDate", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(value = "endDate", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate
    ) {
        try {
            CostCenterReport r = new CostCenterReport();
            r.total = invoiceService.getTotalByCostCenterAndPeriod(centro, startDate, endDate);
            r.items = invoiceService.getInvoicesByCostCenterAndPeriod(centro, startDate, endDate)
                    .stream().map(InvoiceDTO::fromEntity).toList();
            return ResponseEntity.ok(r);
        } catch (Exception e) {
            log.error("Erro ao buscar relatório por centro de custo: {}", e.getMessage(), e);
            CostCenterReport r = new CostCenterReport();
            r.total = BigDecimal.ZERO;
            r.items = List.of();
            return ResponseEntity.ok(r);
        }
    }

    public static class CostCenterReport {
        public java.math.BigDecimal total;
        public java.util.List<InvoiceDTO> items;
    }
    
    // Novos endpoints para busca por unidade
    @GetMapping("/unit/{unitId}")
    @Operation(summary = "Buscar faturas por unidade", description = "Retorna faturas de uma unidade especÃ­fica")
    public ResponseEntity<List<InvoiceDTO>> getByUnit(@PathVariable("unitId") UUID unitId) {
        try {
            List<Invoice> invoices = invoiceService.findByUnit(unitId);
            List<InvoiceDTO> dtos = invoices.stream().map(InvoiceDTO::fromEntity).collect(Collectors.toList());
            return ResponseEntity.ok(dtos);
        } catch (Exception e) {
            log.error("Erro ao buscar faturas por unidade {}: {}", unitId, e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/unit/{unitId}/status/{status}")
    @Operation(summary = "Buscar faturas por unidade e status", description = "Retorna faturas de uma unidade com status especÃ­fico")
    public ResponseEntity<List<InvoiceDTO>> getByUnitAndStatus(@PathVariable("unitId") UUID unitId, @PathVariable("status") ExpenseStatus status) {
        try {
            List<Invoice> invoices = invoiceService.findByUnitAndStatus(unitId, status);
            List<InvoiceDTO> dtos = invoices.stream().map(InvoiceDTO::fromEntity).collect(Collectors.toList());
            return ResponseEntity.ok(dtos);
        } catch (Exception e) {
            log.error("Erro ao buscar faturas por unidade {} e status {}: {}", unitId, status, e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/unit/{unitId}/type/{type}")
    @Operation(summary = "Buscar faturas por unidade e tipo", description = "Retorna faturas de uma unidade com tipo especÃ­fico")
    public ResponseEntity<List<InvoiceDTO>> getByUnitAndType(@PathVariable("unitId") UUID unitId, @PathVariable("type") ExpenseType type) {
        try {
            List<Invoice> invoices = invoiceService.findByUnitAndType(unitId, type);
            List<InvoiceDTO> dtos = invoices.stream().map(InvoiceDTO::fromEntity).collect(Collectors.toList());
            return ResponseEntity.ok(dtos);
        } catch (Exception e) {
            log.error("Erro ao buscar faturas por unidade {} e tipo {}: {}", unitId, type, e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/unit/{unitId}/category/{category}")
    @Operation(summary = "Buscar faturas por unidade e categoria", description = "Retorna faturas de uma unidade com categoria especÃ­fica")
    public ResponseEntity<List<InvoiceDTO>> getByUnitAndCategory(@PathVariable("unitId") UUID unitId, @PathVariable("category") String category) {
        try {
            List<Invoice> invoices = invoiceService.findByUnitAndCategory(unitId, category);
            List<InvoiceDTO> dtos = invoices.stream().map(InvoiceDTO::fromEntity).collect(Collectors.toList());
            return ResponseEntity.ok(dtos);
        } catch (Exception e) {
            log.error("Erro ao buscar faturas por unidade {} e categoria {}: {}", unitId, category, e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/unit/{unitId}/overdue")
    @Operation(summary = "Buscar faturas vencidas por unidade", description = "Retorna faturas vencidas de uma unidade especÃ­fica")
    public ResponseEntity<List<InvoiceDTO>> getOverdueByUnit(@PathVariable("unitId") UUID unitId) {
        try {
            List<Invoice> invoices = invoiceService.findOverdueInvoicesByUnit(unitId);
            List<InvoiceDTO> dtos = invoices.stream().map(InvoiceDTO::fromEntity).collect(Collectors.toList());
            return ResponseEntity.ok(dtos);
        } catch (Exception e) {
            log.error("Erro ao buscar faturas vencidas por unidade {}: {}", unitId, e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/unit/{unitId}/due-soon/{days}")
    @Operation(summary = "Buscar faturas vencendo em breve por unidade", description = "Retorna faturas vencendo em breve de uma unidade especÃ­fica")
    public ResponseEntity<List<InvoiceDTO>> getDueSoonByUnit(@PathVariable("unitId") UUID unitId, @PathVariable("days") int days) {
        try {
            List<Invoice> invoices = invoiceService.findInvoicesDueSoonByUnit(unitId, days);
            List<InvoiceDTO> dtos = invoices.stream().map(InvoiceDTO::fromEntity).collect(Collectors.toList());
            return ResponseEntity.ok(dtos);
        } catch (Exception e) {
            log.error("Erro ao buscar faturas vencendo em breve por unidade {}: {}", unitId, e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/unit/{unitId}/paid-in-period")
    @Operation(summary = "Buscar faturas pagas em perÃ­odo por unidade", description = "Retorna faturas pagas em um perÃ­odo especÃ­fico de uma unidade")
    public ResponseEntity<List<InvoiceDTO>> getPaidInPeriodByUnit(
            @PathVariable("unitId") UUID unitId,
            @RequestParam(value = "startDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(value = "endDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {
        try {
            List<Invoice> invoices = invoiceService.findPaidInvoicesInPeriodByUnit(unitId, startDate, endDate);
            List<InvoiceDTO> dtos = invoices.stream().map(InvoiceDTO::fromEntity).collect(Collectors.toList());
            return ResponseEntity.ok(dtos);
        } catch (Exception e) {
            log.error("Erro ao buscar faturas pagas por unidade {} no período {} a {}: {}", unitId, startDate, endDate, e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/units")
    @Operation(summary = "Buscar faturas por mÃºltiplas unidades", description = "Retorna faturas de mÃºltiplas unidades")
    public ResponseEntity<List<InvoiceDTO>> getByUnits(
            @RequestParam(value = "unitIds") List<UUID> unitIds,
            @RequestParam(value = "status", required = false) ExpenseStatus status,
            @RequestParam(value = "startDate", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(value = "endDate", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {
        try {
            if (status != null) {
                List<Invoice> invoices = invoiceService.findByUnitsAndStatus(unitIds, status);
                List<InvoiceDTO> dtos = invoices.stream().map(InvoiceDTO::fromEntity).collect(Collectors.toList());
                return ResponseEntity.ok(dtos);
            }
            if (startDate != null && endDate != null) {
                List<Invoice> invoices = invoiceService.findByUnitsAndPeriod(unitIds, startDate, endDate);
                List<InvoiceDTO> dtos = invoices.stream().map(InvoiceDTO::fromEntity).collect(Collectors.toList());
                return ResponseEntity.ok(dtos);
            }
            List<Invoice> invoices = invoiceService.findByUnits(unitIds);
            List<InvoiceDTO> dtos = invoices.stream().map(InvoiceDTO::fromEntity).collect(Collectors.toList());
            return ResponseEntity.ok(dtos);
        } catch (Exception e) {
            log.error("Erro ao buscar faturas por múltiplas unidades: {}", e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    // RelatÃ³rios por unidade
    @GetMapping("/unit/{unitId}/reports/amount-by-status")
    @Operation(summary = "RelatÃ³rio de valores por status por unidade", description = "Retorna o valor total das faturas agrupado por status para uma unidade")
    public ResponseEntity<List<Object[]>> getAmountByStatusAndUnit(@PathVariable("unitId") UUID unitId) {
        try {
            return ResponseEntity.ok(invoiceService.getAmountByStatusAndUnit(unitId));
        } catch (Exception e) {
            log.error("Erro ao buscar relatório de valores por status para unidade {}: {}", unitId, e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/unit/{unitId}/reports/amount-by-type")
    @Operation(summary = "RelatÃ³rio de valores por tipo por unidade", description = "Retorna o valor total das faturas agrupado por tipo para uma unidade")
    public ResponseEntity<List<Object[]>> getAmountByTypeAndUnit(@PathVariable("unitId") UUID unitId) {
        try {
            return ResponseEntity.ok(invoiceService.getAmountByTypeAndUnit(unitId));
        } catch (Exception e) {
            log.error("Erro ao buscar relatório de valores por tipo para unidade {}: {}", unitId, e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/unit/{unitId}/reports/amount-by-category")
    @Operation(summary = "RelatÃ³rio de valores por categoria por unidade", description = "Retorna o valor total das faturas agrupado por categoria para uma unidade")
    public ResponseEntity<List<Object[]>> getAmountByCategoryAndUnit(@PathVariable("unitId") UUID unitId) {
        try {
            return ResponseEntity.ok(invoiceService.getAmountByCategoryAndUnit(unitId));
        } catch (Exception e) {
            log.error("Erro ao buscar relatório de valores por categoria para unidade {}: {}", unitId, e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/unit/{unitId}/reports/total-pending")
    @Operation(summary = "Total pendente por unidade", description = "Retorna o valor total das faturas pendentes de uma unidade")
    public ResponseEntity<BigDecimal> getTotalPendingByUnit(@PathVariable("unitId") UUID unitId) {
        try {
            return ResponseEntity.ok(invoiceService.getTotalPendingByUnit(unitId));
        } catch (Exception e) {
            log.error("Erro ao buscar total pendente para unidade {}: {}", unitId, e.getMessage(), e);
            return ResponseEntity.ok(BigDecimal.ZERO);
        }
    }
    
    @GetMapping("/unit/{unitId}/reports/total-overdue")
    @Operation(summary = "Total vencido por unidade", description = "Retorna o valor total das faturas vencidas de uma unidade")
    public ResponseEntity<BigDecimal> getTotalOverdueByUnit(@PathVariable("unitId") UUID unitId) {
        try {
            return ResponseEntity.ok(invoiceService.getTotalOverdueByUnit(unitId));
        } catch (Exception e) {
            log.error("Erro ao buscar total vencido para unidade {}: {}", unitId, e.getMessage(), e);
            return ResponseEntity.ok(BigDecimal.ZERO);
        }
    }
    
    @GetMapping("/unit/{unitId}/reports/total-paid-in-period")
    @Operation(summary = "Total pago em perÃ­odo por unidade", description = "Retorna o valor total pago em um perÃ­odo especÃ­fico de uma unidade")
    public ResponseEntity<BigDecimal> getTotalPaidInPeriodByUnit(
            @PathVariable("unitId") UUID unitId,
            @RequestParam(value = "startDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(value = "endDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {
        try {
            return ResponseEntity.ok(invoiceService.getTotalPaidInPeriodByUnit(unitId, startDate, endDate));
        } catch (Exception e) {
            log.error("Erro ao buscar total pago para unidade {} no período {} a {}: {}", unitId, startDate, endDate, e.getMessage(), e);
            return ResponseEntity.ok(BigDecimal.ZERO);
        }
    }
    
    @GetMapping("/clients")
    @Operation(summary = "Listar clientes ativos", description = "Retorna uma lista simplificada de clientes ativos para seleÃ§Ã£o em formulÃ¡rios de faturas")
    @ApiResponses(value = {
            @ApiResponse(responseCode = "200", description = "Lista de clientes ativos retornada com sucesso"),
            @ApiResponse(responseCode = "403", description = "Acesso negado")
    })
    public ResponseEntity<List<ClientSelectDTO>> getActiveClients() {
        try {
            List<ClientDTO> clients = clientService.getClientsByStatus(ClientStatus.ACTIVE);
            List<ClientSelectDTO> selectClients = clients.stream()
                    .map(ClientSelectDTO::fromClientDTO)
                    .collect(Collectors.toList());
            return ResponseEntity.ok(selectClients);
        } catch (Exception e) {
            log.error("Erro ao buscar clientes ativos: {}", e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/categories")
    @Operation(summary = "Listar categorias Ãºnicas", description = "Retorna uma lista de todas as categorias Ãºnicas usadas nas faturas")
    @ApiResponses(value = {
            @ApiResponse(responseCode = "200", description = "Lista de categorias retornada com sucesso"),
            @ApiResponse(responseCode = "403", description = "Acesso negado")
    })
    public ResponseEntity<List<String>> getDistinctCategories() {
        try {
            List<String> categories = invoiceService.getDistinctCategories();
            return ResponseEntity.ok(categories);
        } catch (Exception e) {
            log.error("Erro ao buscar categorias distintas: {}", e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/cost-centers")
    @Operation(summary = "Listar centros de custo", description = "Retorna uma lista de todos os centros de custo ativos")
    @ApiResponses(value = {
            @ApiResponse(responseCode = "200", description = "Lista de centros de custo retornada com sucesso"),
            @ApiResponse(responseCode = "403", description = "Acesso negado")
    })
    public ResponseEntity<List<String>> getDistinctCostCenters() {
        try {
            List<String> costCenters = invoiceService.getDistinctCostCenters();
            return ResponseEntity.ok(costCenters);
        } catch (Exception e) {
            log.error("Erro ao buscar centros de custo distintos: {}", e.getMessage(), e);
            return ResponseEntity.ok(List.of());
        }
    }
    
    @GetMapping("/test-cost-centers")
    @Operation(summary = "Teste - Listar centros de custo", description = "Endpoint de teste para verificar centros de custo")
    public ResponseEntity<List<String>> testCostCenters() {
        try {
            List<String> costCenters = invoiceService.getDistinctCostCenters();
            log.info("Centros de custo encontrados: {}", costCenters);
            return ResponseEntity.ok(costCenters);
        } catch (Exception e) {
            log.error("Erro ao buscar centros de custo", e);
            return ResponseEntity.internalServerError().build();
        }
    }
    
    @GetMapping("/public/test-cost-centers")
    @Operation(summary = "Teste pÃºblico - Listar centros de custo", description = "Endpoint pÃºblico de teste para verificar centros de custo")
    public ResponseEntity<List<String>> testCostCentersPublic() {
        try {
            List<String> costCenters = invoiceService.getAllCostCenterNames();
            log.info("Centros de custo encontrados (pÃºblico): {}", costCenters);
            return ResponseEntity.ok(costCenters);
        } catch (Exception e) {
            log.error("Erro ao buscar centros de custo (pÃºblico)", e);
            return ResponseEntity.internalServerError().build();
        }
    }
    
    @GetMapping("/public/debug-cost-centers")
    @Operation(summary = "Debug - InformaÃ§Ãµes sobre centros de custo", description = "Endpoint pÃºblico de debug para verificar dados de centros de custo")
    public ResponseEntity<Map<String, Object>> debugCostCenters() {
        try {
            Map<String, Object> debug = new HashMap<>();
            
            // Buscar centros de custo da tabela cost_centers (ativos)
            List<String> costCentersFromTable = invoiceService.getDistinctCostCenters();
            debug.put("costCentersFromTable", costCentersFromTable);
            debug.put("costCentersCount", costCentersFromTable.size());
            
            // Buscar todos os centros de custo da tabela cost_centers
            List<String> allCostCentersFromTable = invoiceService.getAllCostCenterNames();
            debug.put("allCostCentersFromTable", allCostCentersFromTable);
            debug.put("allCostCentersCount", allCostCentersFromTable.size());
            
            // Buscar centros de custo da tabela invoices
            List<String> costCentersFromInvoices = invoiceService.getDistinctCostCentersFromInvoices();
            debug.put("costCentersFromInvoices", costCentersFromInvoices);
            debug.put("costCentersFromInvoicesCount", costCentersFromInvoices.size());
            
            log.info("Debug centros de custo: {}", debug);
            return ResponseEntity.ok(debug);
        } catch (Exception e) {
            log.error("Erro ao fazer debug de centros de custo", e);
            return ResponseEntity.internalServerError().build();
        }
    }

    @PostMapping(value = "/import-expenses-pdf", consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Importar despesas a partir de PDF (SIGLO)", description = "LÃª relatÃ³rio de despesas em PDF do SIGLO e importa/atualiza as faturas correspondentes")
    public ResponseEntity<com.z7design.fleet_manager.dto.ExpensePdfImportResultDTO> importExpensesPdf(
            @RequestParam("file") org.springframework.web.multipart.MultipartFile file) {
        log.info("Recebida requisiÃ§Ã£o para importar PDF de despesas: {}", file != null ? file.getOriginalFilename() : "null");
        com.z7design.fleet_manager.dto.ExpensePdfImportResultDTO result = expensePdfImportService.importPdf(file);
        return ResponseEntity.ok(result);
    }

    @PostMapping(value = "/parse-boleto", consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Realiza o parse de um boleto bancário em PDF e extrai linha digitável, código de barras e valores")
    public ResponseEntity<com.z7design.fleet_manager.dto.BoletoParsedDTO> parseBoleto(
            @RequestParam("file") org.springframework.web.multipart.MultipartFile file) {
        log.info("POST /api/invoices/parse-boleto - Arquivo: {}", file != null ? file.getOriginalFilename() : "null");
        return ResponseEntity.ok(boletoParserService.parseBoleto(file));
    }

    @PostMapping(value = "/parse-boletos-batch", consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Realiza o parse de múltiplos boletos bancários em lote")
    public ResponseEntity<List<com.z7design.fleet_manager.dto.BoletoParsedDTO>> parseBoletosBatch(
            @RequestParam("files") org.springframework.web.multipart.MultipartFile[] files) {
        log.info("POST /api/invoices/parse-boletos-batch - Quantidade de arquivos: {}", files != null ? files.length : 0);
        return ResponseEntity.ok(boletoParserService.parseBoletosBatch(files));
    }

    @PostMapping(value = "/{id}/comprovante", consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Anexa comprovante de pagamento à fatura e dá baixa (status PAGA)")
    public ResponseEntity<InvoiceDTO> uploadComprovanteAndPay(
            @PathVariable UUID id,
            @RequestParam(value = "file", required = false) org.springframework.web.multipart.MultipartFile file,
            @RequestParam(value = "paymentDate", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate paymentDate,
            @RequestParam(value = "paidAmount", required = false) BigDecimal paidAmount) {
        log.info("POST /api/invoices/{}/comprovante - Comprovante anexado, dando baixa na conta", id);
        String comprovanteUrl = null;
        if (file != null && !file.isEmpty()) {
            comprovanteUrl = fileStorageService.storeFile(file);
        }
        Invoice updated = invoiceService.attachComprovanteAndPay(id, comprovanteUrl, paymentDate, paidAmount);
        return ResponseEntity.ok(InvoiceDTO.fromEntity(updated));
    }

    @PostMapping(value = "/parse-nfse", consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Parseia NFS-e de terceiros (XML ou PDF) e valida vínculo com fornecedor/prestador cadastrado")
    public ResponseEntity<com.z7design.fleet_manager.dto.NfseValidationResultDTO> parseNfse(
            @RequestParam("file") org.springframework.web.multipart.MultipartFile file) {
        String filename = file != null ? file.getOriginalFilename() : "nfse";
        log.info("POST /api/invoices/parse-nfse - Arquivo: {}", filename);
        try {
            String fileUrl = null;
            if (file != null && !file.isEmpty()) {
                try {
                    fileUrl = fileStorageService.storeFile(file);
                } catch (Exception ex) {
                    log.warn("Erro ao salvar arquivo da NFS-e: {}", ex.getMessage());
                }
            }

            com.z7design.fleet_manager.dto.NfseParsedDataDTO parsed;
            if (filename != null && filename.toLowerCase().endsWith(".pdf")) {
                parsed = nfseParserService.parsePdf(file.getInputStream());
            } else {
                parsed = nfseParserService.parseXml(file.getInputStream());
            }

            String cnpjLimpo = parsed.getPrestadorCnpjCpf() != null ? parsed.getPrestadorCnpjCpf().replaceAll("\\D", "") : "";
            Optional<com.z7design.fleet_manager.model.Supplier> existingSupplier = Optional.empty();
            if (!cnpjLimpo.isBlank()) {
                existingSupplier = supplierRepository.findByCleanCnpjNative(cnpjLimpo);
            }
            if (existingSupplier.isEmpty() && parsed.getPrestadorName() != null && !parsed.getPrestadorName().isBlank()) {
                existingSupplier = supplierRepository.findFirstByNameIgnoreCase(parsed.getPrestadorName().trim());
            }

            boolean isRegistered = existingSupplier.isPresent();
            String statusMsg = isRegistered
                    ? "Prestador de serviços identificado no cadastro: " + existingSupplier.get().getName()
                    : "Prestador não cadastrado! É necessário cadastrar o prestador de serviços terceirizado para aprovar a despesa.";

            com.z7design.fleet_manager.dto.NfseValidationResultDTO result = com.z7design.fleet_manager.dto.NfseValidationResultDTO.builder()
                    .parsedData(parsed)
                    .prestadorRegistered(isRegistered)
                    .prestadorId(existingSupplier.map(com.z7design.fleet_manager.model.Supplier::getId).orElse(null))
                    .prestadorName(existingSupplier.map(com.z7design.fleet_manager.model.Supplier::getName).orElse(parsed.getPrestadorName()))
                    .prestadorCnpj(cnpjLimpo)
                    .statusMessage(statusMsg)
                    .fileUrl(fileUrl)
                    .build();

            return ResponseEntity.ok(result);
        } catch (Exception e) {
            log.error("Erro no processamento da NFS-e {}: {}", filename, e.getMessage(), e);
            throw new RuntimeException("Falha ao analisar arquivo da NFS-e: " + e.getMessage(), e);
        }
    }
} 
