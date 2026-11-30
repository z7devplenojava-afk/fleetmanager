package com.z7design.fleet_manager.controller;

import com.z7design.fleet_manager.dto.FleetInspectionControlDTO;
import com.z7design.fleet_manager.service.FleetInspectionControlService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/fleet-inspection-controls")
@RequiredArgsConstructor
@Slf4j
@Tag(name = "Controle de Revisões e Preventivas da Frota", description = "Monitoramento contínuo de revisões, troca de óleo, cronotacógrafos e preventivas contratuais")
public class FleetInspectionControlController {

    private final FleetInspectionControlService service;

    @GetMapping
    @Operation(summary = "Listar controles de revisão e inspeção", description = "Retorna lista paginada e filtrada por categoria, cliente, status e busca")
    public ResponseEntity<Page<FleetInspectionControlDTO>> list(
            @RequestParam(value = "category", required = false) String category,
            @RequestParam(value = "clientName", required = false) String clientName,
            @RequestParam(value = "overallStatus", required = false) String overallStatus,
            @RequestParam(value = "searchTerm", required = false) String searchTerm,
            Pageable pageable) {
        if (pageable == null || pageable.isUnpaged() || pageable.getPageSize() <= 0) {
            pageable = org.springframework.data.domain.PageRequest.of(0, 50);
        }
        return ResponseEntity.ok(service.list(category, clientName, overallStatus, searchTerm, pageable));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Buscar controle por ID")
    public ResponseEntity<FleetInspectionControlDTO> getById(@PathVariable("id") UUID id) {
        return ResponseEntity.ok(service.getById(id));
    }

    @PostMapping
    @Operation(summary = "Criar novo controle de inspeção/revisão")
    public ResponseEntity<FleetInspectionControlDTO> create(@RequestBody FleetInspectionControlDTO dto) {
        return ResponseEntity.status(201).body(service.create(dto));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Atualizar controle de inspeção/revisão")
    public ResponseEntity<FleetInspectionControlDTO> update(
            @PathVariable("id") UUID id,
            @RequestBody FleetInspectionControlDTO dto) {
        return ResponseEntity.ok(service.update(id, dto));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Excluir controle de inspeção")
    public ResponseEntity<Void> delete(@PathVariable("id") UUID id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/summary")
    @Operation(summary = "Resumo estatístico (Total, Em Dia, Atenção, Vencidos)")
    public ResponseEntity<Map<String, Object>> getSummary(
            @RequestParam(value = "category", required = false) String category) {
        return ResponseEntity.ok(service.getSummary(category));
    }

    @GetMapping("/clients")
    @Operation(summary = "Listar clientes distintos com registros na empresa atual")
    public ResponseEntity<List<String>> getClients() {
        return ResponseEntity.ok(service.getDistinctClients());
    }

    @GetMapping("/categories")
    @Operation(summary = "Listar categorias existentes na empresa atual")
    public ResponseEntity<List<String>> getCategories() {
        return ResponseEntity.ok(service.getDistinctCategories());
    }

    @PostMapping("/sync-mileage")
    @Operation(summary = "Sincronizar KM atual a partir dos odômetros dos veículos da frota")
    public ResponseEntity<Map<String, Object>> syncMileage() {
        int count = service.syncWithVehicles();
        return ResponseEntity.ok(Map.of("success", true, "updatedRecords", count));
    }

    @PostMapping("/import-batch")
    @Operation(summary = "Importação em lote de registros da planilha")
    public ResponseEntity<Map<String, Object>> importBatch(@RequestBody List<FleetInspectionControlDTO> items) {
        int imported = service.importBatch(items);
        return ResponseEntity.ok(Map.of("success", true, "importedCount", imported));
    }
}
