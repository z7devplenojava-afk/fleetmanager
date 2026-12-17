package com.z7design.fleet_manager.service;

import com.z7design.fleet_manager.dto.procurement.ConfirmDeliveryRequestDTO;
import com.z7design.fleet_manager.dto.procurement.CreateRequisitionRequestDTO;
import com.z7design.fleet_manager.dto.procurement.MaterialRequisitionDTO;
import com.z7design.fleet_manager.dto.procurement.StockItemAvailabilityDTO;
import com.z7design.fleet_manager.event.MaterialRequisitionCreatedEvent;
import com.z7design.fleet_manager.model.*;
import com.z7design.fleet_manager.model.enums.MovementReason;
import com.z7design.fleet_manager.model.enums.MovementType;
import com.z7design.fleet_manager.repository.*;
import com.z7design.fleet_manager.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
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
    private final PurchaseRequestRepository purchaseRequestRepository;
    private final MaterialRequisitionNotificationService requisitionNotificationService;
    private final ApplicationEventPublisher eventPublisher;

    private User resolveCurrentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getName() != null) {
            return userRepository.findByUsername(auth.getName()).orElse(null);
        }
        return null;
    }

    public boolean canUserDeductStock(User user) {
        java.util.Set<String> roleNames = new java.util.HashSet<>();
        if (user != null && user.getRoles() != null) {
            for (Role r : user.getRoles()) {
                if (r != null && r.getName() != null) {
                    roleNames.add(r.getName().trim().toUpperCase());
                }
            }
        }
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getAuthorities() != null) {
            auth.getAuthorities().forEach(a -> {
                if (a != null && a.getAuthority() != null) {
                    String norm = a.getAuthority().trim().toUpperCase();
                    if (norm.startsWith("ROLE_")) norm = norm.substring(5);
                    roleNames.add(norm);
                }
            });
        }

        if (roleNames.isEmpty()) {
            return false;
        }

        return roleNames.stream().anyMatch(r ->
                r.equals("SUPER_ADMIN") ||
                r.equals("ADMIN") ||
                r.equals("COMPANY_ADMIN") ||
                r.equals("FLEX_ADMIN") ||
                r.equals("GESTOR") ||
                r.equals("GESTOR_FROTA") ||
                r.equals("GESTOR_DE_FROTA") ||
                r.equals("GESTOR_COMPRAS") ||
                r.equals("GESTOR_DE_COMPRAS") ||
                r.equals("GESTOR_RH") ||
                r.equals("WAREHOUSE") ||
                r.equals("STOCK_MANAGER") ||
                r.contains("ALMOXARIF")
        );
    }

    @Transactional(readOnly = true)
    public StockItemAvailabilityDTO checkStockItemAvailability(UUID stockItemId, UUID excludeWorkOrderId) {
        StockItem stockItem = stockItemRepository.findById(stockItemId)
                .orElseThrow(() -> new IllegalArgumentException("Item de estoque não encontrado com ID: " + stockItemId));

        BigDecimal totalPhysical = BigDecimal.valueOf(stockItem.getCurrentQuantity() != null ? stockItem.getCurrentQuantity() : 0);

        // 1. Somar todas as reservas formais em StockReservation (sem parâmetro nulo no SQL do PostgreSQL)
        List<StockReservation> allActiveRes = stockReservationRepository.findActiveByStockItemId(stockItemId);
        BigDecimal totalReservedFromTable = allActiveRes.stream()
                .map(r -> r.getQuantityReserved() != null ? r.getQuantityReserved() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        java.util.Set<UUID> reservedReqIds = allActiveRes.stream()
                .map(StockReservation::getRequisitionId)
                .filter(java.util.Objects::nonNull)
                .collect(Collectors.toSet());
        java.util.Set<UUID> reservedWoIds = allActiveRes.stream()
                .map(StockReservation::getWorkOrderId)
                .filter(java.util.Objects::nonNull)
                .collect(Collectors.toSet());

        // 2. Somar também requisições em RESERVED_STOCK / AVAILABLE_FOR_INSTALLATION sem StockReservation correspondente (ex: avulsas ou legadas)
        List<MaterialRequisition> activeReqs = List.of();
        try {
            activeReqs = requisitionRepository.findActiveReservedByStockItemId(stockItemId);
        } catch (Exception e) {
            log.warn("Aviso ao consultar requisições reservadas do item {}: {}", stockItemId, e.getMessage());
        }

        List<MaterialRequisition> extraReservedReqs = new ArrayList<>();
        BigDecimal totalReservedFromReqs = BigDecimal.ZERO;
        for (MaterialRequisition mr : activeReqs) {
            boolean alreadyCounted = reservedReqIds.contains(mr.getId())
                    || (mr.getWorkOrderId() != null && reservedWoIds.contains(mr.getWorkOrderId()));
            if (!alreadyCounted) {
                extraReservedReqs.add(mr);
                totalReservedFromReqs = totalReservedFromReqs.add(mr.getQuantity() != null ? mr.getQuantity() : BigDecimal.ONE);
            }
        }

        BigDecimal totalReserved = totalReservedFromTable.add(totalReservedFromReqs);
        BigDecimal freeQuantity = totalPhysical.subtract(totalReserved);
        if (freeQuantity.compareTo(BigDecimal.ZERO) < 0) freeQuantity = BigDecimal.ZERO;

        List<StockItemAvailabilityDTO.ReservationConflictDetailDTO> conflictDTOs = new ArrayList<>();
        for (StockReservation res : allActiveRes) {
            if (excludeWorkOrderId != null && excludeWorkOrderId.equals(res.getWorkOrderId())) {
                continue;
            }
            String woNumber = res.getWorkOrderId() != null ? "OS-" + res.getWorkOrderId().toString().substring(0, 8) : "N/D";
            String plate = "N/D";
            String model = "";
            if (res.getWorkOrderId() != null) {
                try {
                    FleetWorkOrder wo = workOrderRepository.findById(res.getWorkOrderId()).orElse(null);
                    if (wo != null) {
                        if (wo.getOsNumber() != null) woNumber = wo.getOsNumber();
                        if (res.getVehicleId() == null && wo.getVehicle() != null) {
                            plate = wo.getVehicle().getPlate() != null ? wo.getVehicle().getPlate() : "N/D";
                            model = wo.getVehicle().getModel() != null ? wo.getVehicle().getModel() : "";
                        }
                    }
                } catch (Exception ignored) {}
            }
            if (res.getVehicleId() != null) {
                try {
                    Vehicle veh = vehicleRepository.findById(res.getVehicleId()).orElse(null);
                    if (veh != null) {
                        plate = veh.getPlate() != null ? veh.getPlate() : plate;
                        model = veh.getModel() != null ? veh.getModel() : model;
                    }
                } catch (Exception ignored) {}
            }
            String reqNum = null;
            if (res.getRequisitionId() != null) {
                try {
                    reqNum = requisitionRepository.findById(res.getRequisitionId())
                            .map(MaterialRequisition::getRequisitionNumber)
                            .orElse(null);
                } catch (Exception ignored) {}
            }
            conflictDTOs.add(StockItemAvailabilityDTO.ReservationConflictDetailDTO.builder()
                    .reservationId(res.getId())
                    .workOrderId(res.getWorkOrderId())
                    .workOrderNumber(woNumber)
                    .vehicleId(res.getVehicleId())
                    .vehiclePlate(plate)
                    .vehicleModel(model)
                    .quantityReserved(res.getQuantityReserved())
                    .status(res.getStatus() != null ? res.getStatus().name() : StockReservation.ReservationStatus.ACTIVE_RESERVED.name())
                    .reservedByName(res.getReservedByName())
                    .requisitionNumber(reqNum)
                    .build());
        }

        for (MaterialRequisition mr : extraReservedReqs) {
            if (excludeWorkOrderId != null && excludeWorkOrderId.equals(mr.getWorkOrderId())) {
                continue;
            }
            String woNumber = "Requisição " + mr.getRequisitionNumber();
            String plate = "N/D";
            String model = "";
            if (mr.getWorkOrderId() != null) {
                woNumber = "OS-" + mr.getWorkOrderId().toString().substring(0, 8);
                try {
                    FleetWorkOrder wo = workOrderRepository.findById(mr.getWorkOrderId()).orElse(null);
                    if (wo != null) {
                        if (wo.getOsNumber() != null) woNumber = wo.getOsNumber();
                        if (mr.getVehicleId() == null && wo.getVehicle() != null) {
                            plate = wo.getVehicle().getPlate() != null ? wo.getVehicle().getPlate() : "N/D";
                            model = wo.getVehicle().getModel() != null ? wo.getVehicle().getModel() : "";
                        }
                    }
                } catch (Exception ignored) {}
            }
            if (mr.getVehicleId() != null) {
                try {
                    Vehicle v = vehicleRepository.findById(mr.getVehicleId()).orElse(null);
                    if (v != null) {
                        plate = v.getPlate() != null ? v.getPlate() : plate;
                        model = v.getModel() != null ? v.getModel() : model;
                    }
                } catch (Exception ignored) {}
            }
            conflictDTOs.add(StockItemAvailabilityDTO.ReservationConflictDetailDTO.builder()
                    .reservationId(mr.getId())
                    .workOrderId(mr.getWorkOrderId())
                    .workOrderNumber(woNumber)
                    .vehicleId(mr.getVehicleId())
                    .vehiclePlate(plate)
                    .vehicleModel(model)
                    .quantityReserved(mr.getQuantity())
                    .status(mr.getStatus() != null ? mr.getStatus().name() : MaterialRequisition.RequisitionStatus.RESERVED_STOCK.name())
                    .reservedByName(mr.getRequesterName())
                    .requisitionNumber(mr.getRequisitionNumber())
                    .build());
        }

        boolean hasConflict = !conflictDTOs.isEmpty();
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
        if (Boolean.TRUE.equals(dto.getDeductStockImmediately()) && !canUserDeductStock(currentUser)) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Somente Administrador, Gestor, Almoxarifado ou Auxiliar de Almoxarifado podem dar baixa no estoque físico.");
        }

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
                : (workOrder != null && workOrder.getMaintenanceDepartment() != null && !workOrder.getMaintenanceDepartment().isBlank()
                        ? workOrder.getMaintenanceDepartment().trim()
                        : "Manutenção Mecânica");
        if (originDept.length() > 50) {
            originDept = originDept.substring(0, 50);
        }

        BigDecimal reqQty = dto.getQuantity() != null && dto.getQuantity().compareTo(BigDecimal.ZERO) > 0
                ? dto.getQuantity()
                : BigDecimal.ONE;

        boolean explicitPurchaseRequest = Boolean.TRUE.equals(dto.getRequestPurchase());
        MaterialRequisition.RequisitionStatus initialStatus = MaterialRequisition.RequisitionStatus.PENDING_CHECK;
        boolean shouldReserveStock = false;
        boolean shouldCreatePurchaseOrderRequest = false;

        if (explicitPurchaseRequest) {
            if (Boolean.TRUE.equals(dto.getDeductStockImmediately())) {
                throw new IllegalStateException("Não é possível dar baixa imediata em uma solicitação de compra.");
            }
            initialStatus = MaterialRequisition.RequisitionStatus.WAITING_QUOTES;
            shouldCreatePurchaseOrderRequest = true;
        } else if (stockItem != null) {
            StockItemAvailabilityDTO avail = checkStockItemAvailability(stockItem.getId(), null);
            BigDecimal totalPhysical = avail.getCurrentQuantity() != null ? avail.getCurrentQuantity() : BigDecimal.ZERO;
            BigDecimal freeQty = avail.getAvailableFreeQuantity() != null ? avail.getAvailableFreeQuantity() : BigDecimal.ZERO;

            if (freeQty.compareTo(reqQty) >= 0) {
                initialStatus = MaterialRequisition.RequisitionStatus.RESERVED_STOCK;
                shouldReserveStock = !Boolean.TRUE.equals(dto.getDeductStockImmediately());
            } else if (totalPhysical.compareTo(reqQty) >= 0 && !avail.getActiveReservations().isEmpty()) {
                StockItemAvailabilityDTO.ReservationConflictDetailDTO firstConflict = avail.getActiveReservations().get(0);
                String holder = firstConflict.getReservedByName() != null && !firstConflict.getReservedByName().isBlank()
                        ? firstConflict.getReservedByName()
                        : (firstConflict.getWorkOrderNumber() != null ? firstConflict.getWorkOrderNumber() : "outro usuário");
                throw new IllegalStateException("Item indisponível no momento: já reservado para " + holder
                        + (firstConflict.getRequisitionNumber() != null ? " (" + firstConflict.getRequisitionNumber() + ")" : "")
                        + ". Marque a opção de Solicitar Compra ao Almoxarifado para abrir cotação.");
            } else {
                if (Boolean.TRUE.equals(dto.getDeductStockImmediately())) {
                    throw new IllegalStateException("Saldo físico insuficiente no estoque para baixa imediata. Saldo livre: " + freeQty);
                }
                initialStatus = MaterialRequisition.RequisitionStatus.WAITING_QUOTES;
                shouldCreatePurchaseOrderRequest = true;
            }
        }

        String resolvedRequesterName = (currentUser != null && currentUser.getName() != null)
                ? currentUser.getName()
                : "Sistema";
        if (dto.getRequesterNameOverride() != null && !dto.getRequesterNameOverride().isBlank()) {
            resolvedRequesterName = dto.getRequesterNameOverride().trim();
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
                .requesterName(resolvedRequesterName)
                .originDepartment(originDept)
                .status(initialStatus)
                .slaTargetMinutes(slaTargetMinutes)
                .deliveryNotes(deliveryNotesInitial)
                .build();

        requisition = requisitionRepository.save(requisition);

        if (shouldReserveStock && stockItem != null && workOrder != null) {
            StockReservation reservation = StockReservation.builder()
                    .companyId(companyId)
                    .requisitionId(requisition.getId())
                    .stockItemId(stockItem.getId())
                    .workOrderId(workOrder.getId())
                    .vehicleId(vehicle != null ? vehicle.getId() : null)
                    .quantityReserved(reqQty)
                    .status(StockReservation.ReservationStatus.ACTIVE_RESERVED)
                    .reservedById(currentUser != null ? currentUser.getId() : null)
                    .reservedByName(resolvedRequesterName)
                    .reservedAt(LocalDateTime.now())
                    .notes("Reserva exclusiva via Requisição #" + reqNumber)
                    .build();
            stockReservationRepository.save(reservation);
        }

        if (shouldCreatePurchaseOrderRequest) {
            createLinkedPurchaseRequest(requisition, workOrder, vehicle, currentUser);
        }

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

        notifyWarehouseRequisitionCreated(requisition, workOrder, vehicle);

        return toDTO(requisition);
    }

    @Transactional
    public MaterialRequisitionDTO updateRequisition(UUID id, com.z7design.fleet_manager.dto.procurement.UpdateRequisitionRequestDTO dto) {
        MaterialRequisition req = requisitionRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Requisição não encontrada com ID: " + id));

        UUID activeCompanyId = TenantContext.get();
        if (activeCompanyId != null && req.getCompanyId() != null && !activeCompanyId.equals(req.getCompanyId())) {
            throw new org.springframework.security.access.AccessDeniedException("Requisição não pertence à empresa ativa.");
        }

        // Regra de Negócio: Requisições pendentes, reservadas ou aguardando compra podem ser editadas antes da entrega/OC
        if (req.getStatus() != MaterialRequisition.RequisitionStatus.PENDING_CHECK &&
            req.getStatus() != MaterialRequisition.RequisitionStatus.RESERVED_STOCK &&
            req.getStatus() != MaterialRequisition.RequisitionStatus.WAITING_QUOTES) {
            throw new IllegalStateException("Somente requisições pendentes, reservadas ou aguardando compra podem ser editadas. Status atual: " + req.getStatus());
        }

        req.setItemName(dto.getItemName());
        if (dto.getItemCode() != null) req.setItemCode(dto.getItemCode());
        if (dto.getQuantity() != null && dto.getQuantity().compareTo(BigDecimal.ZERO) > 0) req.setQuantity(dto.getQuantity());
        if (dto.getUnit() != null && !dto.getUnit().isBlank()) req.setUnit(dto.getUnit());
        if (dto.getUrgency() != null) req.setUrgency(dto.getUrgency());
        if (dto.getJustification() != null) req.setJustification(dto.getJustification());
        if (dto.getWorkOrderId() != null) {
            FleetWorkOrder wo = workOrderRepository.findById(dto.getWorkOrderId()).orElse(null);
            if (wo != null && activeCompanyId != null && wo.getCompanyId() != null && !activeCompanyId.equals(wo.getCompanyId())) {
                throw new org.springframework.security.access.AccessDeniedException("Ordem de serviço não pertence à empresa ativa.");
            }
            req.setWorkOrderId(dto.getWorkOrderId());
            if (wo != null && wo.getVehicle() != null && dto.getVehicleId() == null) {
                req.setVehicleId(wo.getVehicle().getId());
            }
        }
        if (dto.getVehicleId() != null) req.setVehicleId(dto.getVehicleId());
        if (dto.getStockItemId() != null) req.setStockItemId(dto.getStockItemId());
        if (dto.getOriginDepartment() != null && !dto.getOriginDepartment().trim().isEmpty()) {
            String dept = dto.getOriginDepartment().trim();
            req.setOriginDepartment(dept.length() > 50 ? dept.substring(0, 50) : dept);
        }
        if (dto.getRequesterName() != null && !dto.getRequesterName().trim().isEmpty()) {
            req.setRequesterName(dto.getRequesterName().trim());
        }

        req = requisitionRepository.save(req);

        // Atualizar quantidade/veículo/OS em reservas ativas vinculadas a esta requisição
        try {
            List<StockReservation> linkedReservations = stockReservationRepository.findByRequisitionId(id);
            for (StockReservation res : linkedReservations) {
                if (res.getStatus() == StockReservation.ReservationStatus.ACTIVE_RESERVED ||
                    res.getStatus() == StockReservation.ReservationStatus.READY_FOR_INSTALLATION) {
                    if (req.getQuantity() != null) res.setQuantityReserved(req.getQuantity());
                    if (req.getVehicleId() != null) res.setVehicleId(req.getVehicleId());
                    if (req.getWorkOrderId() != null) res.setWorkOrderId(req.getWorkOrderId());
                    stockReservationRepository.save(res);
                }
            }
        } catch (Exception e) {
            log.warn("Aviso ao atualizar reserva vinculada à requisição {}: {}", id, e.getMessage());
        }

        return toDTO(req);
    }

    @Transactional
    public void deleteRequisition(UUID id) {
        MaterialRequisition req = requisitionRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Requisição não encontrada com ID: " + id));

        UUID activeCompanyId = TenantContext.get();
        if (activeCompanyId != null && req.getCompanyId() != null && !activeCompanyId.equals(req.getCompanyId())) {
            throw new org.springframework.security.access.AccessDeniedException("Requisição não pertence à empresa ativa.");
        }

        // Regra de Negócio: Apenas requisições antes de OC/Entrega podem ser excluídas
        if (req.getStatus() != MaterialRequisition.RequisitionStatus.PENDING_CHECK &&
            req.getStatus() != MaterialRequisition.RequisitionStatus.RESERVED_STOCK &&
            req.getStatus() != MaterialRequisition.RequisitionStatus.WAITING_QUOTES) {
            throw new IllegalArgumentException("Somente requisições pendentes, reservadas ou aguardando compra podem ser excluídas. Status atual: '" + req.getStatus() + "'.");
        }

        cleanupRequisitionDependencies(id);
        requisitionRepository.delete(req);
        log.info("🗑️ Requisição de Almoxarifado {} excluída com sucesso", id);
    }

    private void cleanupRequisitionDependencies(UUID requisitionId) {
        try {
            List<StockReservation> linkedReservations = stockReservationRepository.findByRequisitionId(requisitionId);
            if (linkedReservations != null && !linkedReservations.isEmpty()) {
                stockReservationRepository.deleteAll(linkedReservations);
            }
        } catch (Exception e) {
            log.warn("Aviso ao liberar reservas vinculadas à requisição {}: {}", requisitionId, e.getMessage());
        }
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
        UUID activeCompanyId = TenantContext.get();
        int deleted = 0;
        int skippedNonPending = 0;
        List<String> skippedReasons = new ArrayList<>();

        for (UUID id : ids) {
            try {
                MaterialRequisition req = requisitionRepository.findById(id).orElse(null);
                if (req == null) continue;
                if (activeCompanyId != null && req.getCompanyId() != null && !activeCompanyId.equals(req.getCompanyId())) {
                    skippedNonPending++;
                    skippedReasons.add("Requisição #" + req.getRequisitionNumber() + " ignorada (outra empresa)");
                    continue;
                }

                if (req.getStatus() == MaterialRequisition.RequisitionStatus.PENDING_CHECK ||
                    req.getStatus() == MaterialRequisition.RequisitionStatus.RESERVED_STOCK ||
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
        if (!canUserDeductStock(currentUser)) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Somente Administrador, Gestor, Almoxarifado ou Auxiliar de Almoxarifado podem dar baixa no estoque físico.");
        }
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
            notifyWarehouseRequisitionCreated(saved, workOrder, workOrder.getVehicle());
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

    private void createLinkedPurchaseRequest(MaterialRequisition req, FleetWorkOrder workOrder, Vehicle vehicle, User currentUser) {
        try {
            String reqCode = "SC-" + (req.getRequisitionNumber() != null ? req.getRequisitionNumber() : String.valueOf(System.currentTimeMillis() % 1000000));
            String osLabel = (workOrder != null && workOrder.getOsNumber() != null) ? workOrder.getOsNumber() : null;
            String plateLabel = (vehicle != null && vehicle.getPlate() != null) ? vehicle.getPlate() : null;
            String rawTitle = "Compra p/ " + req.getItemName() + (osLabel != null ? " (OS #" + osLabel + ")" : "");
            if (rawTitle.length() > 100) rawTitle = rawTitle.substring(0, 100);
            String rawJustif = req.getJustification() != null ? req.getJustification() : "Solicitado via Almoxarifado";
            if (rawJustif.length() > 100) rawJustif = rawJustif.substring(0, 100);
            String rawDept = req.getOriginDepartment() != null ? req.getOriginDepartment() : "Manutenção";
            if (rawDept.length() > 100) rawDept = rawDept.substring(0, 100);

            String urgencyStr = (req.getUrgency() == MaterialRequisition.UrgencyLevel.EMERGENCIA) ? "CRITICAL" : "NORMAL";
            String priorityStr = (req.getUrgency() == MaterialRequisition.UrgencyLevel.EMERGENCIA) ? "URGENT" : "HIGH";

            PurchaseRequest pr = PurchaseRequest.builder()
                    .companyId(req.getCompanyId())
                    .requestNumber(reqCode)
                    .title(rawTitle)
                    .description("Solicitação automática originada pela Requisição #" + req.getRequisitionNumber()
                            + (osLabel != null ? " | OS #" + osLabel : "")
                            + (plateLabel != null ? " | Veículo: " + plateLabel : "")
                            + (req.getJustification() != null ? " | Motivo: " + req.getJustification() : ""))
                    .priority(priorityStr)
                    .urgency(urgencyStr)
                    .status("SUBMITTED")
                    .requesterName(req.getRequesterName())
                    .requester(currentUser)
                    .department(rawDept)
                    .justification(rawJustif)
                    .requestDate(LocalDateTime.now())
                    .createdAt(LocalDateTime.now())
                    .updatedAt(LocalDateTime.now())
                    .build();

            String itemNameSafe = req.getItemName() != null && req.getItemName().length() > 100
                    ? req.getItemName().substring(0, 100)
                    : req.getItemName();

            PurchaseRequestItem item = PurchaseRequestItem.builder()
                    .purchaseRequest(pr)
                    .itemName(itemNameSafe)
                    .description("Requisição #" + req.getRequisitionNumber() + (req.getItemCode() != null ? " | Cód: " + req.getItemCode() : ""))
                    .unit(req.getUnit() != null ? req.getUnit() : "UN")
                    .quantity(req.getQuantity() != null ? req.getQuantity() : BigDecimal.ONE)
                    .priority(priorityStr)
                    .build();
            pr.getItems().add(item);

            purchaseRequestRepository.save(pr);

            if (systemNotificationService != null) {
                SystemNotification notif = SystemNotification.builder()
                        .title("Solicitação de Compra - Req. #" + req.getRequisitionNumber())
                        .description("Item '" + req.getItemName() + "' indisponível no almoxarifado. Solicitação de compra #" + reqCode + " criada para cotações.")
                        .type(SystemNotification.NotificationType.ALERTA_GERAL)
                        .priority(req.getUrgency() == MaterialRequisition.UrgencyLevel.EMERGENCIA
                                ? SystemNotification.NotificationPriority.ALTA
                                : SystemNotification.NotificationPriority.MEDIA)
                        .department("COMPRAS")
                        .timestamp(LocalDateTime.now())
                        .build();
                systemNotificationService.createNotification(notif);
            }
        } catch (Exception e) {
            log.warn("Aviso ao criar PurchaseRequest automática para requisição {}: {}", req.getRequisitionNumber(), e.getMessage());
        }
    }

    private void notifyWarehouseRequisitionCreated(MaterialRequisition requisition, FleetWorkOrder workOrder, Vehicle vehicle) {
        if (requisition == null || requisition.getCompanyId() == null) {
            return;
        }
        try {
            MaterialRequisitionCreatedEvent event = new MaterialRequisitionCreatedEvent(
                    requisition.getId(),
                    requisition.getCompanyId(),
                    requisition.getRequisitionNumber(),
                    requisition.getWorkOrderId(),
                    workOrder != null ? workOrder.getOsNumber() : null,
                    requisition.getVehicleId(),
                    vehicle != null ? vehicle.getPlate() : null,
                    vehicle != null ? vehicle.getModel() : null,
                    requisition.getItemName(),
                    requisition.getItemCode(),
                    requisition.getQuantity(),
                    requisition.getUnit(),
                    requisition.getUrgency() != null ? requisition.getUrgency().name() : "NORMAL",
                    requisition.getRequesterName(),
                    requisition.getOriginDepartment(),
                    requisition.getJustification(),
                    requisition.getStatus() != null ? requisition.getStatus().name() : null,
                    getStatusDescription(requisition.getStatus()),
                    requisition.getCreatedAt() != null ? requisition.getCreatedAt() : LocalDateTime.now()
            );

            if (requisitionNotificationService != null) {
                requisitionNotificationService.persistInAppNotifications(event);
            }
            if (eventPublisher != null) {
                eventPublisher.publishEvent(event);
            }
        } catch (Exception e) {
            log.warn("Falha ao disparar notificação ao Almoxarifado para requisição {}: {}",
                    requisition.getRequisitionNumber(), e.getMessage());
        }
    }

    private String getStatusDescription(MaterialRequisition.RequisitionStatus s) {
        if (s == null) return "";
        switch (s) {
            case PENDING_CHECK: return "Aguardando Verificação Almoxarifado";
            case RESERVED_STOCK: return "Reservado";
            case WAITING_QUOTES: return "Aguardando Compra de Item";
            case QUOTES_RECEIVED: return "Aguardando Compra de Item (Cotações)";
            case APPROVED_BY_MANAGER: return "Aguardando Compra de Item (Aprovado)";
            case OC_GENERATED: return "Aguardando Entrega do Item pelo Fornecedor";
            case WAITING_DELIVERY: return "Aguardando Entrega do Item pelo Fornecedor";
            case AVAILABLE_FOR_INSTALLATION: return "Disponível para Instalação";
            case INSTALLED_COMPLETED: return "Instalado e Baixado do Estoque";
            case REJECTED: return "Rejeitado";
            case CANCELLED: return "Cancelado";
            default: return s.name();
        }
    }
}
