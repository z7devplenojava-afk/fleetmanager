package com.z7design.fleet_manager.service;

import com.z7design.fleet_manager.dto.procurement.ConfirmDeliveryRequestDTO;
import com.z7design.fleet_manager.dto.procurement.CreateRequisitionRequestDTO;
import com.z7design.fleet_manager.dto.procurement.MaterialRequisitionDTO;
import com.z7design.fleet_manager.dto.procurement.StockItemAvailabilityDTO;
import com.z7design.fleet_manager.model.*;
import com.z7design.fleet_manager.model.enums.MovementReason;
import com.z7design.fleet_manager.model.enums.MovementType;
import com.z7design.fleet_manager.repository.*;
import com.z7design.fleet_manager.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class MaterialRequisitionService {

    private final MaterialRequisitionRepository requisitionRepository;
    private final StockReservationRepository stockReservationRepository;
    private final StockItemRepository stockItemRepository;
    private final StockMovementRepository stockMovementRepository;
    private final FleetWorkOrderRepository workOrderRepository;
    private final VehicleRepository vehicleRepository;
    private final UserRepository userRepository;
    private final ProcurementQuoteComparisonRepository comparisonRepository;
    private final ProcurementPurchaseOrderRepository purchaseOrderRepository;
    private final SystemNotificationService systemNotificationService;
    private final VehicleBatteryRepository vehicleBatteryRepository;

    private User resolveCurrentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getName() != null) {
            return userRepository.findByUsername(auth.getName()).orElse(null);
        }
        return null;
    }

    @Transactional(readOnly = true)
    public StockItemAvailabilityDTO checkStockItemAvailability(UUID stockItemId, UUID excludeWorkOrderId) {
        StockItem stockItem = stockItemRepository.findById(stockItemId)
                .orElseThrow(() -> new IllegalArgumentException("Item de estoque não encontrado com ID: " + stockItemId));

        BigDecimal totalPhysical = BigDecimal.valueOf(stockItem.getCurrentQuantity() != null ? stockItem.getCurrentQuantity() : 0);
        BigDecimal totalReserved = stockReservationRepository.sumReservedQuantityForStockItem(stockItemId);
        if (totalReserved == null) totalReserved = BigDecimal.ZERO;

        BigDecimal freeQuantity = totalPhysical.subtract(totalReserved);
        if (freeQuantity.compareTo(BigDecimal.ZERO) < 0) freeQuantity = BigDecimal.ZERO;

        List<StockReservation> conflicts = stockReservationRepository.findConflictingReservations(stockItemId, excludeWorkOrderId);

        List<StockItemAvailabilityDTO.ReservationConflictDetailDTO> conflictDTOs = conflicts.stream().map(res -> {
            String woNumber = res.getWorkOrder() != null ? res.getWorkOrder().getOsNumber() : "OS-" + res.getWorkOrderId().toString().substring(0, 8);
            String plate = res.getVehicle() != null ? res.getVehicle().getPlate() : (res.getWorkOrder() != null && res.getWorkOrder().getVehicle() != null ? res.getWorkOrder().getVehicle().getPlate() : "N/D");
            String model = res.getVehicle() != null ? res.getVehicle().getModel() : (res.getWorkOrder() != null && res.getWorkOrder().getVehicle() != null ? res.getWorkOrder().getVehicle().getModel() : "");

            return StockItemAvailabilityDTO.ReservationConflictDetailDTO.builder()
                    .reservationId(res.getId())
                    .workOrderId(res.getWorkOrderId())
                    .workOrderNumber(woNumber)
                    .vehicleId(res.getVehicleId())
                    .vehiclePlate(plate)
                    .vehicleModel(model)
                    .quantityReserved(res.getQuantityReserved())
                    .status(res.getStatus().name())
                    .build();
        }).collect(Collectors.toList());

        boolean hasConflict = !conflicts.isEmpty();
        boolean isAvailable = freeQuantity.compareTo(BigDecimal.ZERO) > 0;

        return StockItemAvailabilityDTO.builder()
                .stockItemId(stockItem.getId())
                .itemName(stockItem.getName())
                .itemCode(stockItem.getCode())
                .currentQuantity(totalPhysical)
                .reservedQuantity(totalReserved)
                .availableFreeQuantity(freeQuantity)
                .isAvailable(isAvailable)
                .hasConflict(hasConflict)
                .activeReservations(conflictDTOs)
                .build();
    }

    @Transactional
    public MaterialRequisitionDTO createRequisition(CreateRequisitionRequestDTO dto) {
        UUID companyId = TenantContext.get();
        if (companyId == null) {
            throw new IllegalStateException("Empresa não selecionada no contexto do usuário.");
        }

        User currentUser = resolveCurrentUser();
        boolean isStandalone = Boolean.TRUE.equals(dto.getStandalone()) || dto.getWorkOrderId() == null;
        String reqNumber = (isStandalone ? "REQ-AV-" : "REQ-") + (System.currentTimeMillis() % 1000000);

        // Validar OS e Veículo (garantindo isolamento multi-empresa)
        FleetWorkOrder workOrder = null;
        Vehicle vehicle = null;
        if (dto.getWorkOrderId() != null) {
            workOrder = workOrderRepository.findById(dto.getWorkOrderId()).orElse(null);
            if (workOrder != null) {
                if (workOrder.getCompanyId() != null && !companyId.equals(workOrder.getCompanyId())) {
                    throw new org.springframework.security.access.AccessDeniedException("Ordem de serviço não pertence à empresa ativa.");
                }
                if (workOrder.getVehicle() != null) {
                    vehicle = workOrder.getVehicle();
                }
            }
        }
        if (vehicle == null && dto.getVehicleId() != null) {
            vehicle = vehicleRepository.findById(dto.getVehicleId()).orElse(null);
            if (vehicle != null && vehicle.getCompanyId() != null && !companyId.equals(vehicle.getCompanyId())) {
                throw new org.springframework.security.access.AccessDeniedException("Veículo não pertence à empresa ativa.");
            }
        }

        VehicleBattery linkedBattery = null;
        if (dto.getBatteryId() != null) {
            linkedBattery = vehicleBatteryRepository.findById(dto.getBatteryId()).orElse(null);
        }

        StockItem stockItem = null;
        if (dto.getStockItemId() != null) {
            stockItem = stockItemRepository.findById(dto.getStockItemId()).orElse(null);
        }
        // Se for bateria vinda da entrada de estoque, localizar StockItem via tag [STOCK_ITEM:uuid] ou código
        if (stockItem == null && linkedBattery != null && linkedBattery.getNotes() != null) {
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("\\[STOCK_ITEM:([0-9a-fA-F\\-]+)\\]").matcher(linkedBattery.getNotes());
            if (m.find()) {
                try {
                    stockItem = stockItemRepository.findById(UUID.fromString(m.group(1))).orElse(null);
                } catch (Exception ignored) {}
            }
            if (stockItem == null) {
                java.util.regex.Matcher itemCodeMatcher = java.util.regex.Pattern.compile("Item:\\s*([^\\s\\[]+)").matcher(linkedBattery.getNotes());
                if (itemCodeMatcher.find()) {
                    String parsedCode = itemCodeMatcher.group(1).trim();
                    stockItem = stockItemRepository.findByCode(parsedCode)
                            .filter(si -> si.getCompanyId() == null || companyId.equals(si.getCompanyId()))
                            .orElse(null);
                }
            }
        }
        if (stockItem == null && dto.getItemCode() != null && !dto.getItemCode().isBlank()) {
            stockItem = stockItemRepository.findByCode(dto.getItemCode().trim())
                    .filter(si -> si.getCompanyId() == null || companyId.equals(si.getCompanyId()))
                    .orElse(null);
        }

        // Definir meta de SLA com base na urgência
        long slaTargetMinutes = (dto.getUrgency() == MaterialRequisition.UrgencyLevel.EMERGENCIA) ? 240L : 4320L; // 4h para Emergência, 72h para Normal

        String originDept = (dto.getOriginDepartment() != null && !dto.getOriginDepartment().trim().isEmpty())
                ? dto.getOriginDepartment().trim()
                : "OPERATIONAL";
        if (originDept.length() > 50) {
            originDept = originDept.substring(0, 50);
        }

        BigDecimal reqQty = dto.getQuantity() != null && dto.getQuantity().compareTo(BigDecimal.ZERO) > 0
                ? dto.getQuantity()
                : BigDecimal.ONE;

        // Status inicial: se for requisição avulsa e o item tiver saldo em estoque, já fica pronto para entrega (RESERVED_STOCK)
        MaterialRequisition.RequisitionStatus initialStatus = MaterialRequisition.RequisitionStatus.PENDING_CHECK;
        if (isStandalone && stockItem != null && stockItem.getCurrentQuantity() != null
                && BigDecimal.valueOf(stockItem.getCurrentQuantity()).compareTo(reqQty) >= 0) {
            initialStatus = MaterialRequisition.RequisitionStatus.RESERVED_STOCK;
        }

        String deliveryNotesInitial = dto.getDeliveryNotes();
        if (linkedBattery != null) {
            String batTag = "[BAT_ID:" + linkedBattery.getId() + "]";
            deliveryNotesInitial = (deliveryNotesInitial != null && !deliveryNotesInitial.isBlank())
                    ? deliveryNotesInitial.trim() + " " + batTag
                    : batTag;
        }

        MaterialRequisition requisition = MaterialRequisition.builder()
                .companyId(companyId)
                .requisitionNumber(reqNumber)
                .workOrderId(dto.getWorkOrderId())
                .vehicleId(vehicle != null ? vehicle.getId() : null)
                .stockItemId(stockItem != null ? stockItem.getId() : null)
                .itemName(dto.getItemName())
                .itemCode(dto.getItemCode() != null && !dto.getItemCode().isBlank()
                        ? dto.getItemCode()
                        : (stockItem != null ? stockItem.getCode() : (linkedBattery != null ? linkedBattery.getBatteryCode() : null)))
                .quantity(reqQty)
                .unit(dto.getUnit() != null && !dto.getUnit().isBlank() ? dto.getUnit() : (stockItem != null && stockItem.getUnitMeasure() != null ? stockItem.getUnitMeasure() : "UN"))
                .urgency(dto.getUrgency() != null ? dto.getUrgency() : MaterialRequisition.UrgencyLevel.NORMAL)
                .justification(dto.getJustification())
                .requesterId(currentUser != null ? currentUser.getId() : null)
                .requesterName(currentUser != null ? currentUser.getName() : "Sistema")
                .originDepartment(originDept)
                .status(initialStatus)
                .slaTargetMinutes(slaTargetMinutes)
                .deliveryNotes(deliveryNotesInitial)
                .build();

        requisition = requisitionRepository.save(requisition);

        // Se a OS estiver aberta, atualizar status da OS para WAITING_PARTS
        if (workOrder != null && workOrder.getStatus() != FleetWorkOrder.WorkOrderStatus.COMPLETED) {
            workOrder.setStatus(FleetWorkOrder.WorkOrderStatus.WAITING_PARTS);
            workOrderRepository.save(workOrder);
        }

        // Se solicitado baixa imediata no estoque (ex: retirada avulsa no almoxarifado ou requisição direta de bateria)
        if (Boolean.TRUE.equals(dto.getDeductStockImmediately())) {
            ConfirmDeliveryRequestDTO immediateDelivery = new ConfirmDeliveryRequestDTO();
            immediateDelivery.setDeliveryDate(LocalDateTime.now());
            immediateDelivery.setReceivedByName(
                    dto.getReceivedByName() != null && !dto.getReceivedByName().isBlank()
                            ? dto.getReceivedByName().trim()
                            : (currentUser != null ? currentUser.getName() : "Solicitante"));
            immediateDelivery.setNotes(dto.getDeliveryNotes());
            return confirmDeliveryAndDeductStock(requisition.getId(), immediateDelivery);
        }

        return toDTO(requisition);
    }

    @Transactional
    public MaterialRequisitionDTO updateRequisition(UUID id, com.z7design.fleet_manager.dto.procurement.UpdateRequisitionRequestDTO dto) {
        MaterialRequisition req = requisitionRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Requisição não encontrada com ID: " + id));

        // Regra de Negócio: Apenas requisições pendentes podem ser editadas
        if (req.getStatus() != MaterialRequisition.RequisitionStatus.PENDING_CHECK &&
            req.getStatus() != MaterialRequisition.RequisitionStatus.WAITING_QUOTES) {
            throw new IllegalStateException("Apenas requisições pendentes podem ser editadas. Status atual: " + req.getStatus());
        }

        req.setItemName(dto.getItemName());
        if (dto.getItemCode() != null) req.setItemCode(dto.getItemCode());
        if (dto.getQuantity() != null) req.setQuantity(dto.getQuantity());
        if (dto.getUnit() != null) req.setUnit(dto.getUnit());
        if (dto.getUrgency() != null) req.setUrgency(dto.getUrgency());
        if (dto.getJustification() != null) req.setJustification(dto.getJustification());
        if (dto.getWorkOrderId() != null) req.setWorkOrderId(dto.getWorkOrderId());
        if (dto.getStockItemId() != null) req.setStockItemId(dto.getStockItemId());
        if (dto.getOriginDepartment() != null && !dto.getOriginDepartment().trim().isEmpty()) {
            req.setOriginDepartment(dto.getOriginDepartment().trim().toUpperCase());
        }

        req = requisitionRepository.save(req);
        return toDTO(req);
    }

    @Transactional
    public void deleteRequisition(UUID id) {
        MaterialRequisition req = requisitionRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Requisição não encontrada com ID: " + id));

        // Regra de Negócio: Apenas requisições pendentes podem ser excluídas
        if (req.getStatus() != MaterialRequisition.RequisitionStatus.PENDING_CHECK &&
            req.getStatus() != MaterialRequisition.RequisitionStatus.WAITING_QUOTES) {
            throw new IllegalArgumentException("Apenas requisições pendentes podem ser excluídas. Esta requisição está em status '" + req.getStatus() + "'.");
        }

        cleanupRequisitionDependencies(id);
        requisitionRepository.delete(req);
        log.info("🗑️ Requisição de Almoxarifado {} excluída com sucesso", id);
    }

    private void cleanupRequisitionDependencies(UUID requisitionId) {
        try {
            List<ProcurementPurchaseOrder> pos = purchaseOrderRepository.findByRequisitionId(requisitionId);
            if (pos != null && !pos.isEmpty()) {
                purchaseOrderRepository.deleteAll(pos);
            }
        } catch (Exception e) {
            log.warn("Aviso ao limpar ordens de compra vinculadas à requisição {}: {}", requisitionId, e.getMessage());
        }
        try {
            List<ProcurementQuoteComparison> comps = comparisonRepository.findByRequisitionId(requisitionId);
            if (comps != null && !comps.isEmpty()) {
                comparisonRepository.deleteAll(comps);
            }
        } catch (Exception e) {
            log.warn("Aviso ao limpar cotações vinculadas à requisição {}: {}", requisitionId, e.getMessage());
        }
    }

    @Transactional
    public java.util.Map<String, Object> bulkDeleteRequisitions(List<UUID> ids) {
        int deleted = 0;
        int skippedNonPending = 0;
        List<String> skippedReasons = new ArrayList<>();

        for (UUID id : ids) {
            try {
                MaterialRequisition req = requisitionRepository.findById(id).orElse(null);
                if (req == null) continue;

                if (req.getStatus() == MaterialRequisition.RequisitionStatus.PENDING_CHECK ||
                    req.getStatus() == MaterialRequisition.RequisitionStatus.WAITING_QUOTES) {
                    cleanupRequisitionDependencies(id);
                    requisitionRepository.delete(req);
                    deleted++;
                } else {
                    skippedNonPending++;
                    skippedReasons.add("Requisição #" + req.getRequisitionNumber() + " ignorada pois está com status " + req.getStatus());
                }
            } catch (Exception e) {
                log.warn("Erro ao tentar excluir requisição {}", id, e);
            }
        }

        java.util.Map<String, Object> result = new java.util.HashMap<>();
        result.put("requested", ids.size());
        result.put("deleted", deleted);
        result.put("skippedNonPending", skippedNonPending);
        result.put("messages", skippedReasons);
        return result;
    }

    @Transactional
    public MaterialRequisitionDTO approveByAlmoxarifado(UUID id, String notes) {
        MaterialRequisition req = requisitionRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Requisição não encontrada com ID: " + id));

        User currentUser = resolveCurrentUser();
        req.setManagerApprovalId(currentUser != null ? currentUser.getId() : null);
        req.setManagerApprovalName(currentUser != null ? currentUser.getName() : "Almoxarifado");
        req.setManagerApprovalDate(LocalDateTime.now());

        // Se o item estiver em estoque, reserva
        if (req.getStockItemId() != null) {
            try {
                StockItemAvailabilityDTO avail = checkStockItemAvailability(req.getStockItemId(), req.getWorkOrderId());
                if (avail.getAvailableFreeQuantity().compareTo(req.getQuantity()) >= 0) {
                    req.setStatus(MaterialRequisition.RequisitionStatus.RESERVED_STOCK);
                } else {
                    req.setStatus(MaterialRequisition.RequisitionStatus.WAITING_QUOTES);
                }
            } catch (Exception e) {
                req.setStatus(MaterialRequisition.RequisitionStatus.WAITING_QUOTES);
            }
        } else {
            req.setStatus(MaterialRequisition.RequisitionStatus.WAITING_QUOTES);
        }

        req = requisitionRepository.save(req);
        return toDTO(req);
    }

    @Transactional
    public MaterialRequisitionDTO rejectByAlmoxarifado(UUID id, String reason) {
        MaterialRequisition req = requisitionRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Requisição não encontrada com ID: " + id));

        User currentUser = resolveCurrentUser();
        req.setStatus(MaterialRequisition.RequisitionStatus.REJECTED);
        req.setRejectionReason(reason);
        req.setManagerApprovalName(currentUser != null ? currentUser.getName() : "Almoxarifado");
        req.setManagerApprovalDate(LocalDateTime.now());

        req = requisitionRepository.save(req);
        return toDTO(req);
    }

    @Transactional
    public StockReservation reserveStockForWorkOrder(UUID workOrderId, UUID stockItemId, BigDecimal quantity, String notes) {
        UUID companyId = TenantContext.get();
        FleetWorkOrder workOrder = workOrderRepository.findById(workOrderId)
                .orElseThrow(() -> new IllegalArgumentException("OS não encontrada"));
        StockItem stockItem = stockItemRepository.findById(stockItemId)
                .orElseThrow(() -> new IllegalArgumentException("Item de estoque não encontrado"));

        StockItemAvailabilityDTO avail = checkStockItemAvailability(stockItemId, workOrderId);
        if (avail.getAvailableFreeQuantity().compareTo(quantity) < 0) {
            throw new IllegalStateException("Saldo livre insuficiente para reserva imediata. Disponível: " + avail.getAvailableFreeQuantity());
        }

        User currentUser = resolveCurrentUser();

        StockReservation reservation = StockReservation.builder()
                .companyId(companyId != null ? companyId : workOrder.getCompanyId())
                .stockItemId(stockItemId)
                .workOrderId(workOrderId)
                .vehicleId(workOrder.getVehicle() != null ? workOrder.getVehicle().getId() : null)
                .quantityReserved(quantity)
                .status(StockReservation.ReservationStatus.READY_FOR_INSTALLATION)
                .reservedById(currentUser != null ? currentUser.getId() : null)
                .reservedByName(currentUser != null ? currentUser.getName() : "Almoxarifado")
                .reservedAt(LocalDateTime.now())
                .notes(notes)
                .build();

        return stockReservationRepository.save(reservation);
    }

    @Transactional
    public void completeWorkOrderStockDeduction(UUID workOrderId) {
        List<StockReservation> reservations = stockReservationRepository.findByWorkOrderId(workOrderId);
        for (StockReservation res : reservations) {
            if (res.getStatus() == StockReservation.ReservationStatus.ACTIVE_RESERVED ||
                res.getStatus() == StockReservation.ReservationStatus.READY_FOR_INSTALLATION) {
                
                // Dar baixa física no estoque
                StockItem item = stockItemRepository.findById(res.getStockItemId()).orElse(null);
                if (item != null) {
                    int current = item.getCurrentQuantity() != null ? item.getCurrentQuantity() : 0;
                    int toDeduct = res.getQuantityReserved().intValue();
                    item.setCurrentQuantity(Math.max(0, current - toDeduct));
                    stockItemRepository.save(item);
                }

                res.setStatus(StockReservation.ReservationStatus.CONSUMED);
                res.setConsumedAt(LocalDateTime.now());
                stockReservationRepository.save(res);

                // Se houver requisição vinculada, atualizar status
                if (res.getRequisitionId() != null) {
                    requisitionRepository.findById(res.getRequisitionId()).ifPresent(req -> {
                        req.setStatus(MaterialRequisition.RequisitionStatus.INSTALLED_COMPLETED);
                        requisitionRepository.save(req);
                    });
                }
            }
        }
    }

    @Transactional(readOnly = true)
    public List<MaterialRequisitionDTO> getRequisitionsByWorkOrderId(UUID workOrderId) {
        if (workOrderId == null) return java.util.Collections.emptyList();
        UUID companyId = TenantContext.get();
        List<MaterialRequisition> list = requisitionRepository.findByWorkOrderIdOrderByCreatedAtDesc(workOrderId);
        if (list == null || list.isEmpty()) return java.util.Collections.emptyList();
        return list.stream()
                .filter(r -> companyId == null || r.getCompanyId() == null || companyId.equals(r.getCompanyId()))
                .map(this::toDTO)
                .filter(dto -> dto != null)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<MaterialRequisitionDTO> getRequisitionsByVehicleId(UUID vehicleId) {
        if (vehicleId == null) return java.util.Collections.emptyList();
        UUID companyId = TenantContext.get();
        List<MaterialRequisition> list = companyId != null
                ? requisitionRepository.findByCompanyIdAndVehicleOrWorkOrderVehicle(companyId, vehicleId)
                : requisitionRepository.findByVehicleOrWorkOrderVehicle(vehicleId);
        if (list == null || list.isEmpty()) return java.util.Collections.emptyList();
        return list.stream().map(this::toDTO).filter(dto -> dto != null).collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<MaterialRequisitionDTO> listRequisitions(MaterialRequisition.RequisitionStatus status, UUID workOrderId) {
        if (workOrderId != null) {
            return getRequisitionsByWorkOrderId(workOrderId);
        }
        UUID companyId = TenantContext.get();
        List<MaterialRequisition> list = (status != null && companyId != null)
                ? requisitionRepository.findByCompanyIdAndStatusOrderByCreatedAtDesc(companyId, status)
                : (companyId != null ? requisitionRepository.findByCompanyIdOrderByCreatedAtDesc(companyId) : requisitionRepository.findAll());

        return list.stream().map(this::toDTO).filter(dto -> dto != null).collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public MaterialRequisitionDTO getRequisitionById(UUID id) {
        MaterialRequisition req = requisitionRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Requisição não encontrada com ID: " + id));
        return toDTO(req);
    }

    @Transactional
    public MaterialRequisitionDTO confirmDeliveryAndDeductStock(UUID requisitionId, ConfirmDeliveryRequestDTO dto) {
        MaterialRequisition req = requisitionRepository.findById(requisitionId)
                .orElseThrow(() -> new IllegalArgumentException("Requisição não encontrada com ID: " + requisitionId));

        if (req.getStatus() == MaterialRequisition.RequisitionStatus.INSTALLED_COMPLETED) {
            throw new IllegalStateException("Esta requisição já foi entregue e baixada do estoque.");
        }

        User currentUser = resolveCurrentUser();
        LocalDateTime deliveryDate = (dto != null && dto.getDeliveryDate() != null) ? dto.getDeliveryDate() : LocalDateTime.now();
        String receivedBy = (dto != null && dto.getReceivedByName() != null && !dto.getReceivedByName().trim().isEmpty())
                ? dto.getReceivedByName()
                : (req.getRequesterName() != null ? req.getRequesterName() : "Mecânico / Solicitante");
        String notes = (dto != null) ? dto.getNotes() : null;

        // Tentar localizar o StockItem associado (respeitando isolamento de tenant)
        UUID reqCompanyId = req.getCompanyId();
        StockItem stockItem = null;
        if (req.getStockItemId() != null) {
            stockItem = stockItemRepository.findById(req.getStockItemId()).orElse(null);
        }
        if (stockItem == null && req.getItemCode() != null && !req.getItemCode().trim().isEmpty()) {
            stockItem = stockItemRepository.findByCode(req.getItemCode().trim())
                    .filter(si -> reqCompanyId == null || si.getCompanyId() == null || reqCompanyId.equals(si.getCompanyId()))
                    .orElse(null);
        }
        if (stockItem == null && req.getItemName() != null) {
            List<StockItem> items = stockItemRepository.findByNameContainingIgnoreCase(req.getItemName());
            stockItem = items.stream()
                    .filter(si -> reqCompanyId == null || si.getCompanyId() == null || reqCompanyId.equals(si.getCompanyId()))
                    .findFirst()
                    .orElse(null);
        }

        // Se encontrou o item no estoque, dar baixa física e registrar movimentação
        if (stockItem != null) {
            if (req.getStockItemId() == null) {
                req.setStockItemId(stockItem.getId());
            }
            int previousQty = stockItem.getCurrentQuantity() != null ? stockItem.getCurrentQuantity() : 0;
            int qtyToDeduct = req.getQuantity() != null ? req.getQuantity().intValue() : 1;
            int newQty = Math.max(0, previousQty - qtyToDeduct);

            stockItem.setCurrentQuantity(newQty);
            stockItemRepository.save(stockItem);

            // Criar movimentação de saída do estoque
            StockMovement movement = new StockMovement();
            movement.setStockItem(stockItem);
            movement.setUnit(stockItem.getUnit());
            movement.setUser(currentUser);
            movement.setMovementType(MovementType.SAIDA);
            movement.setReason(MovementReason.REPOSICAO);
            movement.setQuantity(qtyToDeduct);
            movement.setPreviousQuantity(previousQty);
            movement.setNewQuantity(newQty);
            movement.setUnitCost(stockItem.getUnitCost() != null ? stockItem.getUnitCost() : stockItem.getAverageCost());
            movement.setEmployeeName(receivedBy);
            movement.setUserName(currentUser != null ? currentUser.getName() : "Almoxarifado");
            movement.setDocumentNumber(req.getRequisitionNumber());
            movement.setMovementDate(deliveryDate);

            String woDesc = "";
            if (req.getWorkOrder() != null && req.getWorkOrder().getOsNumber() != null) {
                woDesc = " | OS #" + req.getWorkOrder().getOsNumber();
            } else if (req.getWorkOrderId() != null) {
                woDesc = " | OS Ref: " + req.getWorkOrderId();
            } else {
                woDesc = " | Requisição Avulsa";
            }
            String plateDesc = "";
            if (req.getVehicle() != null && req.getVehicle().getPlate() != null) {
                plateDesc = " | Veículo: " + req.getVehicle().getPlate();
            } else if (req.getVehicleId() != null) {
                Vehicle veh = vehicleRepository.findById(req.getVehicleId()).orElse(null);
                if (veh != null && veh.getPlate() != null) {
                    plateDesc = " | Veículo: " + veh.getPlate();
                }
            }
            String authDesc = (dto != null && dto.getAuthorizedByName() != null && !dto.getAuthorizedByName().trim().isEmpty())
                    ? " | Autorizado por: " + dto.getAuthorizedByName().trim()
                    : (req.getManagerApprovalName() != null ? " | Autorizado por: " + req.getManagerApprovalName() : "");

            String cleanNotes = notes != null ? notes.replaceAll("\\[BAT_ID:[^\\]]+\\]", "").trim() : null;
            movement.setNotes("Baixa automática por entrega de Requisição #" + req.getRequisitionNumber() + woDesc + plateDesc + authDesc + (cleanNotes != null && !cleanNotes.isEmpty() ? " | Obs: " + cleanNotes : ""));
            stockMovementRepository.save(movement);
        }

        // Se houver bateria vinculada ([BAT_ID:uuid]), instalar no veículo informado ou registrar retirada na bateria
        String existingNotesForBat = (req.getDeliveryNotes() != null ? req.getDeliveryNotes() : "") + " " + (notes != null ? notes : "");
        java.util.regex.Matcher batMatcher = java.util.regex.Pattern.compile("\\[BAT_ID:([0-9a-fA-F\\-]+)\\]").matcher(existingNotesForBat);
        if (batMatcher.find()) {
            try {
                UUID batId = UUID.fromString(batMatcher.group(1));
                VehicleBattery battery = vehicleBatteryRepository.findById(batId).orElse(null);
                if (battery != null && (reqCompanyId == null || battery.getCompanyId() == null || reqCompanyId.equals(battery.getCompanyId()))) {
                    Vehicle targetVehicle = req.getVehicle();
                    if (targetVehicle == null && req.getVehicleId() != null) {
                        targetVehicle = vehicleRepository.findById(req.getVehicleId()).orElse(null);
                    }
                    if (targetVehicle != null) {
                        battery.setVehicle(targetVehicle);
                        battery.setInstallDate(deliveryDate.toLocalDate());
                        battery.setStatus(VehicleBattery.BatteryStatus.ACTIVE);
                    }
                    String reqNote = "Requisitada via #" + req.getRequisitionNumber() + " por " + receivedBy;
                    battery.setNotes((battery.getNotes() != null && !battery.getNotes().isBlank() ? battery.getNotes() + " | " : "") + reqNote);
                    vehicleBatteryRepository.save(battery);
                }
            } catch (Exception e) {
                log.warn("Aviso ao atualizar bateria vinculada à requisição {}: {}", req.getRequisitionNumber(), e.getMessage());
            }
        }

        // Atualizar reservas de estoque vinculadas
        if (req.getWorkOrderId() != null) {
            List<StockReservation> reservations = stockReservationRepository.findByWorkOrderId(req.getWorkOrderId());
            for (StockReservation res : reservations) {
                if (res.getStatus() == StockReservation.ReservationStatus.ACTIVE_RESERVED ||
                    res.getStatus() == StockReservation.ReservationStatus.READY_FOR_INSTALLATION) {
                    res.setStatus(StockReservation.ReservationStatus.CONSUMED);
                    res.setConsumedAt(deliveryDate);
                    stockReservationRepository.save(res);
                }
            }
        }

        // Atualizar a requisição
        req.setDeliveryDate(deliveryDate);
        req.setDeliveredAt(deliveryDate);
        req.setDeliveredByName(currentUser != null ? currentUser.getName() : "Almoxarifado");
        req.setDeliveredById(currentUser != null ? currentUser.getId() : null);
        req.setReceivedByName(receivedBy);
        req.setDeliveryNotes(notes);
        if (dto != null && dto.getAuthorizedByName() != null && !dto.getAuthorizedByName().trim().isEmpty()) {
            req.setManagerApprovalName(dto.getAuthorizedByName().trim());
            req.setManagerApprovalId(dto.getAuthorizedById());
            req.setManagerApprovalDate(deliveryDate);
        }
        req.setStatus(MaterialRequisition.RequisitionStatus.INSTALLED_COMPLETED);
        // Se a OS associada ainda não tiver data de início de execução, inicializa com a data de entrega dos materiais
        if (req.getWorkOrderId() != null) {
            workOrderRepository.findById(req.getWorkOrderId()).ifPresent(wo -> {
                if (wo.getExecutionStartDate() == null) {
                    wo.setExecutionStartDate(deliveryDate);
                    wo.recalculateExecutionDuration();
                    workOrderRepository.save(wo);
                    log.info("⏱️ Início da execução da OS {} definido automaticamente pela entrega do almoxarifado em {}", wo.getId(), deliveryDate);
                }
            });
        }

        req = requisitionRepository.save(req);

        return toDTO(req);
    }

    @Transactional
    public Map<String, Object> notifyAlmoxarifadoOutOfStock(FleetWorkOrder workOrder, User requester) {
        if (workOrder == null) {
            throw new IllegalArgumentException("Ordem de Serviço não informada.");
        }
        UUID workOrderId = workOrder.getId();
        UUID companyId = workOrder.getCompanyId() != null ? workOrder.getCompanyId() : TenantContext.get();
        if (companyId == null) {
            throw new IllegalStateException("Empresa não selecionada no contexto.");
        }

        List<WorkOrderItem> items = workOrder.getItems();
        if (items == null || items.isEmpty()) {
            throw new IllegalArgumentException("A OS não possui itens cadastrados.");
        }

        // Buscar requisições já existentes para esta OS
        List<MaterialRequisition> existingReqs = requisitionRepository.findByWorkOrderIdOrderByCreatedAtDesc(workOrderId);

        String osLabel = workOrder.getOsNumber() != null ? workOrder.getOsNumber() : workOrderId.toString().substring(0, 8);
        String vehicleLabel = workOrder.getVehicle() != null
                ? workOrder.getVehicle().getPlate() + (workOrder.getVehicle().getModel() != null ? " (" + workOrder.getVehicle().getModel() + ")" : "")
                : "Sem veículo";

        List<MaterialRequisition> createdList = new ArrayList<>();
        List<String> alreadyNotifiedNames = new ArrayList<>();

        for (WorkOrderItem item : items) {
            if (item.getType() != WorkOrderItem.ItemType.PART) {
                continue; // Apenas itens do tipo PEÇA
            }

            // Verificar se o item está em estoque
            StockItem stockItem = null;
            if (item.getProductId() != null) {
                stockItem = stockItemRepository.findById(item.getProductId()).orElse(null);
            }
            if (stockItem == null && item.getCode() != null && !item.getCode().isBlank()) {
                stockItem = stockItemRepository.findByCode(item.getCode().trim()).orElse(null);
            }
            if (stockItem == null && item.getDescription() != null && !item.getDescription().isBlank()) {
                List<StockItem> matches = stockItemRepository.findByNameContainingIgnoreCase(item.getDescription().trim());
                if (!matches.isEmpty()) {
                    stockItem = matches.get(0);
                }
            }

            int currentStock = (stockItem != null && stockItem.getCurrentQuantity() != null) ? stockItem.getCurrentQuantity() : 0;
            BigDecimal needed = item.getQuantity() != null ? item.getQuantity() : BigDecimal.ONE;

            // Se tem estoque suficiente (saldo >= quantidade necessária na OS), não gera requisição de compra
            if (BigDecimal.valueOf(currentStock).compareTo(needed) >= 0) {
                continue;
            }

            // O item NÃO tem saldo suficiente no estoque.
            // Verificar se já existe requisição ativa para este item nesta OS
            final StockItem finalStockItem = stockItem;
            boolean alreadyNotified = existingReqs.stream().anyMatch(r -> {
                if (r.getStatus() == MaterialRequisition.RequisitionStatus.REJECTED ||
                    r.getStatus() == MaterialRequisition.RequisitionStatus.CANCELLED) {
                    return false;
                }
                if (finalStockItem != null && r.getStockItemId() != null && r.getStockItemId().equals(finalStockItem.getId())) {
                    return true;
                }
                if (item.getCode() != null && r.getItemCode() != null && r.getItemCode().equalsIgnoreCase(item.getCode())) {
                    return true;
                }
                if (item.getDescription() != null && r.getItemName() != null && r.getItemName().trim().equalsIgnoreCase(item.getDescription().trim())) {
                    return true;
                }
                return false;
            });

            if (alreadyNotified) {
                alreadyNotifiedNames.add(item.getDescription() != null ? item.getDescription() : "Peça");
                continue;
            }

            // Criar a requisição de material para o Almoxarifado
            String reqNumber = "REQ-" + (System.currentTimeMillis() % 1000000) + "-" + (createdList.size() + 1);
            MaterialRequisition req = MaterialRequisition.builder()
                    .companyId(companyId)
                    .requisitionNumber(reqNumber)
                    .workOrderId(workOrderId)
                    .workOrder(workOrder)
                    .vehicleId(workOrder.getVehicle() != null ? workOrder.getVehicle().getId() : null)
                    .vehicle(workOrder.getVehicle())
                    .stockItemId(finalStockItem != null ? finalStockItem.getId() : item.getProductId())
                    .stockItem(finalStockItem)
                    .itemName(item.getDescription() != null && !item.getDescription().isBlank() ? item.getDescription() : "Peça")
                    .itemCode(item.getCode() != null ? item.getCode() : (finalStockItem != null ? finalStockItem.getCode() : null))
                    .quantity(needed)
                    .unit(finalStockItem != null && finalStockItem.getUnitMeasure() != null ? finalStockItem.getUnitMeasure() : "UN")
                    .urgency(workOrder.getPriority() == FleetWorkOrder.WorkOrderPriority.URGENT ? MaterialRequisition.UrgencyLevel.EMERGENCIA : MaterialRequisition.UrgencyLevel.NORMAL)
                    .status(MaterialRequisition.RequisitionStatus.PENDING_CHECK)
                    .justification("Falta de estoque na OS #" + osLabel + " - Veículo: " + vehicleLabel)
                    .requesterId(requester != null ? requester.getId() : null)
                    .requesterName(requester != null ? requester.getName() : "Oficina / Mecânica")
                    .originDepartment("OPERATIONAL")
                    .build();

            MaterialRequisition saved = requisitionRepository.save(req);
            createdList.add(saved);
        }

        // Criar notificação para a equipe do Almoxarifado se itens foram requisitados
        if (!createdList.isEmpty() && systemNotificationService != null) {
            try {
                SystemNotification notif = SystemNotification.builder()
                        .title("Falta de Estoque - OS #" + osLabel)
                        .description("A OS #" + osLabel + " (" + vehicleLabel + ") notificou " + createdList.size() + " peça(s) sem estoque para cotação/compra.")
                        .type(SystemNotification.NotificationType.ALERTA_GERAL)
                        .priority(SystemNotification.NotificationPriority.ALTA)
                        .department("ALMOXARIFADO")
                        .timestamp(LocalDateTime.now())
                        .build();
                systemNotificationService.createNotification(notif);
            } catch (Exception e) {
                log.warn("Falha ao criar notificação de sistema para almoxarifado: {}", e.getMessage());
            }
        }

        Map<String, Object> result = new HashMap<>();
        result.put("createdCount", createdList.size());
        result.put("alreadyNotifiedCount", alreadyNotifiedNames.size());
        result.put("createdRequisitions", createdList.stream().map(this::toDTO).collect(Collectors.toList()));

        if (createdList.isEmpty() && !alreadyNotifiedNames.isEmpty()) {
            result.put("message", "Todas as peças sem estoque desta OS já foram notificadas ao Almoxarifado anteriormente.");
            result.put("alreadyNotified", true);
        } else if (createdList.isEmpty()) {
            result.put("message", "Todas as peças desta OS possuem saldo disponível no estoque!");
            result.put("alreadyNotified", false);
        } else {
            result.put("message", "Almoxarifado notificado com sucesso! " + createdList.size() + " peça(s) adicionada(s) ao painel de requisições.");
            result.put("alreadyNotified", false);
        }

        return result;
    }


    public MaterialRequisitionDTO toDTO(MaterialRequisition r) {
        if (r == null) return null;

        String woNum = null;
        try {
            if (r.getWorkOrder() != null && r.getWorkOrder().getOsNumber() != null) {
                woNum = r.getWorkOrder().getOsNumber();
            } else if (r.getWorkOrderId() != null) {
                woNum = "OS-" + r.getWorkOrderId().toString().substring(0, 8);
            }
        } catch (Exception e) {
            if (r.getWorkOrderId() != null) {
                woNum = "OS-" + r.getWorkOrderId().toString().substring(0, 8);
            }
        }

        String plate = null;
        String model = null;
        try {
            Vehicle veh = r.getVehicle();
            if (veh == null && r.getWorkOrder() != null) {
                veh = r.getWorkOrder().getVehicle();
            }
            if (veh == null && r.getVehicleId() != null) {
                veh = vehicleRepository.findById(r.getVehicleId()).orElse(null);
            }
            if (veh != null) {
                plate = veh.getPlate();
                model = veh.getModel();
            }
        } catch (Exception ignored) {}

        Long currentSlaMinutes = null;
        if (r.getCreatedAt() != null) {
            LocalDateTime end = (r.getReleasedAt() != null) ? r.getReleasedAt() : LocalDateTime.now();
            currentSlaMinutes = ChronoUnit.MINUTES.between(r.getCreatedAt(), end);
        }

        boolean isBreached = false;
        if (currentSlaMinutes != null && r.getSlaTargetMinutes() != null && currentSlaMinutes > r.getSlaTargetMinutes()) {
            isBreached = true;
        }

        // Buscar detalhes da Cotação e Ordem de Compra se disponíveis
        UUID compId = null;
        Integer quotesCount = null;
        String supplierName = null;
        BigDecimal totalAmount = null;
        UUID poId = null;
        String ocNumber = null;
        java.time.LocalDate deliveryEstDate = null;

        try {
            List<ProcurementQuoteComparison> comps = comparisonRepository.findByRequisitionId(r.getId());
            if (comps != null && !comps.isEmpty()) {
                ProcurementQuoteComparison comp = comps.get(0);
                compId = comp.getId();
                quotesCount = comp.getOptions() != null ? comp.getOptions().size() : 0;
            }

            List<ProcurementPurchaseOrder> pos = purchaseOrderRepository.findByRequisitionId(r.getId());
            if (pos != null && !pos.isEmpty()) {
                ProcurementPurchaseOrder po = pos.get(0);
                poId = po.getId();
                ocNumber = po.getOcNumber();
                supplierName = po.getSupplierName();
                totalAmount = po.getTotalAmount();
                deliveryEstDate = po.getDeliveryEstimatedDate();
            }
        } catch (Exception ignored) {}

        BigDecimal unitCost = null;
        try {
            StockItem si = r.getStockItem();
            if (si == null && r.getStockItemId() != null) {
                si = stockItemRepository.findById(r.getStockItemId()).orElse(null);
            }
            if (si != null) {
                unitCost = si.getUnitCost() != null ? si.getUnitCost() : si.getAverageCost();
            }
        } catch (Exception ignored) {}

        BigDecimal estimatedTotalCost = totalAmount;
        if (estimatedTotalCost == null && unitCost != null && r.getQuantity() != null) {
            estimatedTotalCost = unitCost.multiply(r.getQuantity());
        }

        return MaterialRequisitionDTO.builder()
                .id(r.getId())
                .companyId(r.getCompanyId())
                .requisitionNumber(r.getRequisitionNumber())
                .workOrderId(r.getWorkOrderId())
                .workOrderNumber(woNum)
                .vehicleId(r.getVehicleId())
                .vehiclePlate(plate)
                .vehicleModel(model)
                .stockItemId(r.getStockItemId())
                .itemName(r.getItemName())
                .itemCode(r.getItemCode())
                .quantity(r.getQuantity())
                .unit(r.getUnit())
                .urgency(r.getUrgency())
                .justification(r.getJustification())
                .requesterId(r.getRequesterId())
                .requesterName(r.getRequesterName())
                .originDepartment(r.getOriginDepartment())
                .status(r.getStatus())
                .statusDescription(getStatusDescription(r.getStatus()))
                .managerApprovalId(r.getManagerApprovalId())
                .managerApprovalName(r.getManagerApprovalName())
                .managerApprovalDate(r.getManagerApprovalDate())
                .rejectionReason(r.getRejectionReason())
                .releasedAt(r.getReleasedAt())
                .slaLeadTimeMinutes(currentSlaMinutes)
                .slaTargetMinutes(r.getSlaTargetMinutes())
                .isSlaBreached(isBreached)
                .createdAt(r.getCreatedAt())
                .updatedAt(r.getUpdatedAt())
                .purchaseOrderId(poId)
                .ocNumber(ocNumber)
                .quoteComparisonId(compId)
                .quotesCount(quotesCount)
                .supplierName(supplierName)
                .totalAmount(totalAmount)
                .deliveryEstimatedDate(deliveryEstDate)
                .deliveryDate(r.getDeliveryDate())
                .deliveredAt(r.getDeliveredAt())
                .deliveredById(r.getDeliveredById())
                .deliveredByName(r.getDeliveredByName())
                .receivedByName(r.getReceivedByName())
                .deliveryNotes(r.getDeliveryNotes())
                .standalone(r.getWorkOrderId() == null)
                .unitCost(unitCost)
                .estimatedTotalCost(estimatedTotalCost)
                .build();
    }

    private String getStatusDescription(MaterialRequisition.RequisitionStatus s) {
        if (s == null) return "";
        switch (s) {
            case PENDING_CHECK: return "Aguardando Verificação Almoxarifado";
            case RESERVED_STOCK: return "Reservado do Estoque";
            case WAITING_QUOTES: return "Aguardando 3 Cotações";
            case QUOTES_RECEIVED: return "Cotações Cadastradas (Avaliação)";
            case APPROVED_BY_MANAGER: return "Aprovado p/ Gestor Manutenção";
            case OC_GENERATED: return "Ordem de Compra Emitida (Financeiro)";
            case WAITING_DELIVERY: return "Em Trânsito / Aguardando Entrega";
            case AVAILABLE_FOR_INSTALLATION: return "Liberado p/ Instalação na OS";
            case INSTALLED_COMPLETED: return "Instalado e Baixado do Estoque";
            case REJECTED: return "Rejeitado";
            case CANCELLED: return "Cancelado";
            default: return s.name();
        }
    }
}
