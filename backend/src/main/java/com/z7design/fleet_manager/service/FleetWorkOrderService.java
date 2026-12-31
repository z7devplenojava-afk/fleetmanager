package com.z7design.fleet_manager.service;

import com.z7design.fleet_manager.dto.FleetWorkOrderDTO;
import com.z7design.fleet_manager.dto.FleetWorkOrderHistoryDTO;
import com.z7design.fleet_manager.dto.PurchaseRequestDTO;
import com.z7design.fleet_manager.dto.PurchaseRequestItemDTO;
import com.z7design.fleet_manager.dto.VehicleMaintenanceRankingDTO;
import com.z7design.fleet_manager.dto.WorkOrderItemDTO;
import com.z7design.fleet_manager.event.WorkOrderCompletedEvent;
import com.z7design.fleet_manager.model.FleetWorkOrder;
import com.z7design.fleet_manager.model.FleetWorkOrderHistory;
import com.z7design.fleet_manager.model.MaintenancePlan;
import com.z7design.fleet_manager.model.User;
import com.z7design.fleet_manager.model.WorkPost;
import com.z7design.fleet_manager.model.Vehicle;
import com.z7design.fleet_manager.model.WorkOrderItem;
import com.z7design.fleet_manager.model.FleetWorkOrderChecklist;
import com.z7design.fleet_manager.model.Invoice;
import com.z7design.fleet_manager.model.enums.ExpenseStatus;
import com.z7design.fleet_manager.model.enums.ExpenseType;
import com.z7design.fleet_manager.repository.FleetWorkOrderHistoryRepository;
import com.z7design.fleet_manager.repository.FleetWorkOrderRepository;
import com.z7design.fleet_manager.repository.FleetWorkOrderExecutionHistoryRepository;
import com.z7design.fleet_manager.model.FleetWorkOrderExecutionHistory;
import com.z7design.fleet_manager.repository.MaintenancePlanRepository;
import com.z7design.fleet_manager.repository.VehicleRepository;
import com.z7design.fleet_manager.repository.DriverRepository;
import com.z7design.fleet_manager.repository.ChecklistItemRepository;
import com.z7design.fleet_manager.repository.ClientRepository;
import com.z7design.fleet_manager.repository.EmployeeRepository;
import com.z7design.fleet_manager.repository.WorkPostRepository;
import com.z7design.fleet_manager.repository.FleetWorkOrderChecklistRepository;
import com.z7design.fleet_manager.repository.InvoiceRepository;
import com.z7design.fleet_manager.exception.ResourceNotFoundException;
import com.z7design.fleet_manager.tenant.TenantContext;
import com.z7design.fleet_manager.model.SystemNotification;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class FleetWorkOrderService {

    private final FleetWorkOrderRepository repository;
    private final FleetWorkOrderHistoryRepository historyRepository;
    private final VehicleRepository vehicleRepository;
    private final MaintenancePlanRepository planRepository;
    private final MaintenancePlanService planService;
    private final ProductService productService;
    private final PurchaseRequestService purchaseRequestService;
    private final ChecklistItemRepository checklistItemRepository;
    private final FleetWorkOrderChecklistRepository checklistRepository;
    private final WorkPostRepository workPostRepository;
    private final GarageService garageService;
    private final com.z7design.fleet_manager.repository.GarageRepository garageRepository;
    private final ClientRepository clientRepository;
    private final EmployeeRepository employeeRepository;
    private final MaterialRequisitionService materialRequisitionService;
    private final com.z7design.fleet_manager.repository.ServiceRepository serviceRepository;
    private final com.z7design.fleet_manager.repository.StockItemRepository stockItemRepository;
    private final InvoiceRepository invoiceRepository;
    private final InvoiceService invoiceService;
    private final FleetWorkOrderExecutionHistoryRepository executionHistoryRepository;
    private final com.z7design.fleet_manager.repository.UserRepository userRepository;
    private final DriverRepository driverRepository;
    private final com.z7design.fleet_manager.repository.VehicleGateChecklistRepository vehicleGateChecklistRepository;
    private final com.z7design.fleet_manager.repository.VehicleInspectionRepository vehicleInspectionRepository;
    private final FleetComponentControlService fleetComponentControlService;
    private final ApplicationEventPublisher eventPublisher;
    private final com.z7design.fleet_manager.security.TenantSecurityValidator tenantSecurityValidator;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private SystemNotificationService systemNotificationService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.z7design.fleet_manager.repository.SupplierRepository supplierRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private UserCompanyResolver userCompanyResolver;

    private boolean isUserDriver(com.z7design.fleet_manager.model.User user) {
        if (user == null || user.getRoles() == null) return false;
        return user.getRoles().stream()
                .anyMatch(r -> r != null && r.getName() != null && r.getName().toUpperCase().contains("MOTORISTA"));
    }

    private String resolvePersonName(UUID id) {
        if (id == null) return null;
        var emp = employeeRepository.findById(id);
        if (emp.isPresent() && emp.get().getName() != null && !emp.get().getName().isBlank()) {
            return emp.get().getName();
        }
        var drv = driverRepository.findById(id);
        if (drv.isPresent() && drv.get().getName() != null && !drv.get().getName().isBlank()) {
            return drv.get().getName() + " (Motorista)";
        }
        var usr = userRepository.findById(id);
        if (usr.isPresent() && usr.get().getName() != null && !usr.get().getName().isBlank()) {
            boolean isDriver = isUserDriver(usr.get());
            return usr.get().getName() + (isDriver ? " (Motorista)" : "");
        }
        if (supplierRepository != null) {
            var sup = supplierRepository.findById(id);
            if (sup.isPresent()) {
                var s = sup.get();
                if (s.getName() != null && !s.getName().isBlank()) {
                    return s.getName();
                }
                if (s.getContactName() != null && !s.getContactName().isBlank()) {
                    return s.getContactName();
                }
            }
        }
        return null;
    }

    private FleetWorkOrderDTO toDTO(FleetWorkOrder entity) {
        FleetWorkOrderDTO dto = FleetWorkOrderDTO.fromEntity(entity);
        if (dto == null) return null;

        // Completa clientName se ainda estiver nulo
        if ((dto.getClientName() == null || dto.getClientName().isBlank()) && dto.getClientId() != null) {
            clientRepository.findById(dto.getClientId())
                    .ifPresent(c -> dto.setClientName(c.getName()));
        }

        // Completa garageName se ainda estiver nulo
        if (dto.getGarageId() != null && (dto.getGarageName() == null || dto.getGarageName().isBlank())) {
            garageRepository.findById(dto.getGarageId())
                    .ifPresent(g -> dto.setGarageName(g.getName()));
        }

        // Completa workPostName se ainda estiver nulo
        if ((dto.getWorkPostName() == null || dto.getWorkPostName().isBlank()) && dto.getWorkPostId() != null) {
            workPostRepository.findById(dto.getWorkPostId())
                    .ifPresent(wp -> dto.setWorkPostName(wp.getName()));
        }

        // Completa mechanicName apenas a partir do mechanicId
        if ((dto.getMechanicName() == null || dto.getMechanicName().isBlank()) && dto.getMechanicId() != null) {
            dto.setMechanicName(resolvePersonName(dto.getMechanicId()));
        }

        // Completa responsibleName apenas quando responsibleId estiver preenchido (nunca copia mechanicName)
        if (dto.getResponsibleId() != null) {
            String resolvedResp = resolvePersonName(dto.getResponsibleId());
            if (resolvedResp != null && !resolvedResp.isBlank()) {
                dto.setResponsibleName(resolvedResp);
            }
        } else {
            dto.setResponsibleName(null);
        }

        // Completa supervisorName quando supervisorId estiver preenchido
        if ((dto.getSupervisorName() == null || dto.getSupervisorName().isBlank()) && dto.getSupervisorId() != null) {
            dto.setSupervisorName(resolvePersonName(dto.getSupervisorId()));
        }

        // Completa requesterName se ainda estiver nulo
        if (dto.getRequesterName() == null || dto.getRequesterName().isBlank()) {
            if (dto.getRequesterId() != null) {
                dto.setRequesterName(resolvePersonName(dto.getRequesterId()));
            }
        }
        if (dto.getRequesterName() == null || dto.getRequesterName().isBlank()) {
            dto.setRequesterName(dto.getMechanicName());
        }

        // Completa stopDate se nulo
        if (dto.getStopDate() == null) {
            if (entity.getStartDate() != null) {
                dto.setStopDate(entity.getStartDate().toLocalDate());
            } else if (entity.getPlannedDate() != null) {
                dto.setStopDate(entity.getPlannedDate());
            } else if (entity.getCreatedAt() != null) {
                dto.setStopDate(entity.getCreatedAt().toLocalDate());
            }
        }

        // Completa odometerIn se nulo
        if (dto.getOdometerIn() == null && entity.getVehicle() != null) {
            dto.setOdometerIn(entity.getVehicle().getCurrentMileage());
        }

        // Completa photoAttachments se vazio usando evidências do Checklist Diário / Laudo / Veículo
        if ((dto.getPhotoAttachments() == null || dto.getPhotoAttachments().isEmpty()) && entity.getVehicle() != null) {
            try {
                java.util.Set<String> fallbackPhotos = new java.util.LinkedHashSet<>();
                LocalDate refDate = dto.getStopDate() != null ? dto.getStopDate() : LocalDate.now();
                UUID vehId = entity.getVehicle().getId();
                if (vehId != null) {
                    var checklists = vehicleGateChecklistRepository.findByVehicleIdOrderByOccurredAtDesc(vehId);
                    if (checklists != null) {
                        for (var chk : checklists) {
                            if (chk.getOccurredAt() != null && Math.abs(java.time.temporal.ChronoUnit.DAYS.between(refDate, chk.getOccurredAt().toLocalDate())) <= 2) {
                                addSplitPhotoUrls(fallbackPhotos, chk.getVehiclePhotos());
                                addSplitPhotoUrls(fallbackPhotos, chk.getOdometerPhotoUrl());
                            }
                            if (fallbackPhotos.size() >= 8) break;
                        }
                        if (fallbackPhotos.isEmpty()) {
                            for (var chk : checklists) {
                                addSplitPhotoUrls(fallbackPhotos, chk.getVehiclePhotos());
                                addSplitPhotoUrls(fallbackPhotos, chk.getOdometerPhotoUrl());
                                if (!fallbackPhotos.isEmpty()) break;
                            }
                        }
                    }
                }
                if (fallbackPhotos.isEmpty() && entity.getVehicle().getPlate() != null) {
                    var inspections = vehicleInspectionRepository.findByVehiclePlateIgnoreCase(entity.getVehicle().getPlate().trim());
                    if (inspections != null) {
                        for (var insp : inspections) {
                            if (insp.getDeletedAt() == null && insp.getEvidencesUrls() != null && !insp.getEvidencesUrls().isBlank()) {
                                addSplitPhotoUrls(fallbackPhotos, insp.getEvidencesUrls());
                                if (!fallbackPhotos.isEmpty()) break;
                            }
                        }
                    }
                }
                if (fallbackPhotos.isEmpty()) {
                    addSplitPhotoUrls(fallbackPhotos, entity.getVehicle().getPhotos());
                }
                if (!fallbackPhotos.isEmpty()) {
                    dto.setPhotoAttachments(new ArrayList<>(fallbackPhotos));
                }
            } catch (Exception ignored) {}
        }

        return dto;
    }

    private void addSplitPhotoUrls(java.util.Set<String> target, String raw) {
        if (raw == null || raw.isBlank()) return;
        String trimmed = raw.trim();
        if (trimmed.startsWith("data:image/")) {
            target.add(trimmed);
            return;
        }
        if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
            trimmed = trimmed.substring(1, trimmed.length() - 1);
        }
        for (String part : trimmed.split(",")) {
            String clean = part.trim().replaceAll("^\"|\"$", "");
            if (!clean.isBlank()) {
                target.add(clean);
            }
        }
    }

    // ── Consultas ─────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<FleetWorkOrderDTO> getAll() {
        UUID tenantId = TenantContext.get();
        if (tenantId == null && userCompanyResolver != null) {
            tenantId = userCompanyResolver.resolveCurrentCompanyId();
        }
        if (tenantId == null) {
            return java.util.Collections.emptyList();
        }
        final UUID effectiveTenantId = tenantId;
        return repository.findAll().stream()
                .filter(o -> effectiveTenantId.equals(o.getCompanyId()))
                .map(this::toDTO)
                .collect(Collectors.toList());
    }

    /** Lista as OSs filtrando por garagem executora (garageId) quando informada. */
    @Transactional(readOnly = true)
    public List<FleetWorkOrderDTO> getAllByGarage(UUID garageId) {
        if (garageId == null) {
            return getAll();
        }
        UUID tenantId = TenantContext.get();
        if (tenantId == null && userCompanyResolver != null) {
            tenantId = userCompanyResolver.resolveCurrentCompanyId();
        }
        if (tenantId == null) {
            return java.util.Collections.emptyList();
        }
        final UUID effectiveTenantId = tenantId;
        return repository.findAll().stream()
                .filter(o -> effectiveTenantId.equals(o.getCompanyId()))
                .filter(o -> o.getGarage() != null && garageId.equals(o.getGarage().getId()))
                .map(this::toDTO)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public FleetWorkOrderDTO getById(UUID id) {
        FleetWorkOrder entity = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("FleetWorkOrder not found: " + id));
        tenantSecurityValidator.validateResourceTenant(entity.getCompanyId());
        return toDTO(entity);
    }

    @Transactional(readOnly = true)
    public List<FleetWorkOrderHistoryDTO> getHistory(UUID workOrderId) {
        FleetWorkOrder entity = repository.findById(workOrderId)
                .orElseThrow(() -> new ResourceNotFoundException("FleetWorkOrder not found: " + workOrderId));
        tenantSecurityValidator.validateResourceTenant(entity.getCompanyId());
        return historyRepository.findByWorkOrderIdOrderByCreatedAtAsc(workOrderId)
                .stream()
                .map(FleetWorkOrderHistoryDTO::fromEntity)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<com.z7design.fleet_manager.dto.ChecklistItemDTO> getChecklistMasterItems() {
        return getChecklistMasterItems(null, null);
    }

    @Transactional(readOnly = true)
    public List<com.z7design.fleet_manager.dto.ChecklistItemDTO> getChecklistMasterItems(String vehicleType) {
        return getChecklistMasterItems(vehicleType, null);
    }

    @Transactional(readOnly = true)
    public List<com.z7design.fleet_manager.dto.ChecklistItemDTO> getChecklistMasterItems(String vehicleType, String model) {
        return getChecklistMasterItems(vehicleType, model, null);
    }

    @Transactional(readOnly = true)
    public List<com.z7design.fleet_manager.dto.ChecklistItemDTO> getChecklistMasterItems(String vehicleType, String model, String templateModel) {
        UUID currentCompanyId = TenantContext.get();
        List<com.z7design.fleet_manager.model.ChecklistItem> allItems = (currentCompanyId != null)
                ? checklistItemRepository.findAllActiveForCompanyOrGlobal(currentCompanyId)
                : checklistItemRepository.findByAtivoTrueOrderByOrdemAsc();

        String targetModel = (templateModel != null && !templateModel.isBlank())
                ? templateModel.trim().toUpperCase()
                : "MODELO_1";

        boolean isVanModel = "MODELO_VAN".equals(targetModel) || "VAN".equals(targetModel);
        boolean isMicroModel = "MODELO_MICRO".equals(targetModel) || "MICRO".equals(targetModel);
        boolean isBusModel = "MODELO_BUS".equals(targetModel) || "BUS".equals(targetModel);
        boolean isFullPreventive = "MODELO_1".equals(targetModel) || isVanModel || isMicroModel || isBusModel;

        List<com.z7design.fleet_manager.model.ChecklistItem> modelFiltered = allItems.stream()
                .filter(i -> {
                    String itemModel = i.getTemplateModel() != null ? i.getTemplateModel().toUpperCase() : "MODELO_1";
                    if ("ALL".equals(targetModel)) {
                        return true;
                    }
                    if (isFullPreventive) {
                        return "MODELO_1".equals(itemModel) || targetModel.equals(itemModel);
                    }
                    return targetModel.equals(itemModel);
                })
                .toList();

        boolean isResumido = "MODELO_RESUMIDO".equals(targetModel) || "MODELO_2".equals(targetModel) || "RESUMIDO".equals(targetModel);
        if (isResumido) {
            List<com.z7design.fleet_manager.model.ChecklistItem> companyResumido = (currentCompanyId != null)
                    ? modelFiltered.stream().filter(i -> currentCompanyId.equals(i.getCompanyId())).toList()
                    : List.of();
            List<com.z7design.fleet_manager.model.ChecklistItem> resolvedResumido = !companyResumido.isEmpty() ? companyResumido : modelFiltered;
            if (resolvedResumido.isEmpty()) {
                return PreventiveResumidoChecklist.getAsDTOs();
            }
            return resolvedResumido.stream()
                    .map(com.z7design.fleet_manager.dto.ChecklistItemDTO::fromEntity)
                    .collect(Collectors.toList());
        }

        // Se houver itens customizados da empresa atual, priorizá-los
        List<com.z7design.fleet_manager.model.ChecklistItem> companySpecific = (currentCompanyId != null)
                ? modelFiltered.stream().filter(i -> currentCompanyId.equals(i.getCompanyId())).toList()
                : List.of();

        List<com.z7design.fleet_manager.model.ChecklistItem> sourceList = !companySpecific.isEmpty() ? companySpecific : modelFiltered;

        String vUpper = vehicleType != null ? vehicleType.toUpperCase().trim() : "";
        String mUpper = model != null ? model.toUpperCase().trim() : "";

        // Detectar se é VAN, MICRO ou ÔNIBUS
        boolean isVan = isVanModel || (!isMicroModel && !isBusModel && (vUpper.contains("VAN") || mUpper.contains("SPRINTER") || mUpper.contains("DUCATO") || mUpper.contains("MASTER") || mUpper.contains("TRANSIT")));
        boolean isMicro = isMicroModel || (!isVanModel && !isBusModel && (vUpper.contains("MINIBUS") || vUpper.contains("MICRO") || mUpper.contains("VOLARE") || mUpper.contains("SENIOR") || mUpper.contains("FLY")));
        if (isBusModel) {
            isVan = false;
            isMicro = false;
        }

        // 1. Filtragem por modelo específico se cadastrado
        if (!mUpper.isBlank() && !isVanModel && !isMicroModel && !isBusModel) {
            List<com.z7design.fleet_manager.model.ChecklistItem> modelMatches = sourceList.stream()
                    .filter(i -> i.getVehicleModelApplicable() != null && mUpper.contains(i.getVehicleModelApplicable().toUpperCase().trim()))
                    .toList();
            if (!modelMatches.isEmpty()) {
                return modelMatches.stream()
                        .map(com.z7design.fleet_manager.dto.ChecklistItemDTO::fromEntity)
                        .collect(Collectors.toList());
            }
        }

        // 2. Filtragem por tipo de veículo:
        // VAN: grupo de itens específicos de VAN (165 itens VSS - sem freio a ar/compressor)
        // MICRO: itens de MICRO-ÔNIBUS / BUS (180 itens VSS - com freio pneumático, catracas e lubrificação completa)
        // BUS: ônibus pesado completo (180 itens VSS)
        List<String> validTypes;
        if (isVan) {
            validTypes = List.of("VAN", "ALL");
        } else if (isMicro) {
            validTypes = List.of("MINIBUS", "MICRO", "BUS", "ALL");
        } else {
            validTypes = List.of("BUS", "ALL");
        }

        List<com.z7design.fleet_manager.model.ChecklistItem> typeMatches = sourceList.stream()
                .filter(i -> i.getVehicleTypeApplicable() == null || validTypes.contains(i.getVehicleTypeApplicable().toUpperCase().trim()))
                .toList();

        if (!typeMatches.isEmpty()) {
            return typeMatches.stream()
                    .map(com.z7design.fleet_manager.dto.ChecklistItemDTO::fromEntity)
                    .collect(Collectors.toList());
        }

        return sourceList.stream()
                .map(com.z7design.fleet_manager.dto.ChecklistItemDTO::fromEntity)
                .collect(Collectors.toList());
    }

    // ── Catálogo de Serviços de Manutenção ───────────────────────────────────

    @Transactional(readOnly = true)
    public List<com.z7design.fleet_manager.dto.ServiceDTO> getServicesCatalog() {
        return serviceRepository.findAllOrderByName().stream()
                .map(com.z7design.fleet_manager.dto.ServiceDTO::fromEntity)
                .collect(Collectors.toList());
    }

    @Transactional
    public com.z7design.fleet_manager.dto.ServiceDTO createQuickService(Map<String, Object> body) {
        String name = (String) body.get("name");
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("Nome do serviço é obrigatório.");
        }

        String description = (String) body.get("description");
        String category = (String) body.getOrDefault("category", "MANUTENCAO");
        BigDecimal unitPrice = BigDecimal.ZERO;
        if (body.get("unitPrice") != null) {
            try {
                unitPrice = new BigDecimal(body.get("unitPrice").toString());
            } catch (Exception ignored) {}
        }

        // Gerar código sequencial do serviço (ex: SRV-0012) sem colisão com serviços existentes
        int nextNum = 1;
        try {
            Integer maxNum = serviceRepository.findMaxServiceCodeNumber();
            if (maxNum != null && maxNum > 0) {
                nextNum = maxNum + 1;
            }
        } catch (Exception e) {
            log.warn("Erro ao buscar maior código sequencial de serviço: {}", e.getMessage());
            nextNum = (int) serviceRepository.count() + 1;
        }

        String generatedCode = String.format("SRV-%04d", nextNum);
        int attempts = 0;
        while (attempts < 1000 && (serviceRepository.existsByCodeNative(generatedCode) || serviceRepository.existsByCode(generatedCode))) {
            attempts++;
            nextNum++;
            generatedCode = String.format("SRV-%04d", nextNum);
        }

        UUID companyId = TenantContext.get();
        com.z7design.fleet_manager.model.Service service = com.z7design.fleet_manager.model.Service.builder()
                .name(name.trim())
                .description(description != null ? description.trim() : null)
                .category(category)
                .code(generatedCode)
                .unitPrice(unitPrice)
                .unit("UN")
                .companyId(companyId)
                .status(com.z7design.fleet_manager.model.Service.ServiceStatus.ACTIVE)
                .isBillable(true)
                .build();

        com.z7design.fleet_manager.model.Service saved = serviceRepository.save(service);
        return com.z7design.fleet_manager.dto.ServiceDTO.fromEntity(saved);
    }

    // ── Criação ───────────────────────────────────────────────────────────────

    @Transactional
    public FleetWorkOrderDTO create(FleetWorkOrderDTO dto) {
        Vehicle vehicle = vehicleRepository.findById(dto.getVehicleId())
                .orElseThrow(() -> new ResourceNotFoundException("Vehicle not found: " + dto.getVehicleId()));
        tenantSecurityValidator.validateResourceTenant(vehicle.getCompanyId());

        MaintenancePlan plan = null;
        if (dto.getPlanId() != null) {
            plan = planRepository.findById(dto.getPlanId()).orElse(null);
        }

        UUID companyId = tenantSecurityValidator.getEffectiveCompanyId(vehicle.getCompanyId());

        // RN08 — Validação de Odômetro (KM)
        if (dto.getOdometerIn() != null && dto.getOdometerIn() < 0) {
            throw new IllegalArgumentException("O KM de parada não pode ser menor que zero.");
        }
        if (dto.getOdometerOut() != null && dto.getOdometerOut() < 0) {
            throw new IllegalArgumentException("O KM de saída não pode ser menor que zero.");
        }

        // ── Alocação: Obra (Cliente) onde o veículo está alocado ─────────────
        // Se a OS não veio com Obra, resolve automaticamente pela alocação atual
        // do veículo (vehicle.workPostId) e deriva o Cliente da Obra.
        WorkPost workPost = null;
        if (dto.getWorkPostId() != null) {
            workPost = workPostRepository.findById(dto.getWorkPostId()).orElse(null);
        } else if (dto.getSectorId() != null) {
            workPost = workPostRepository.findById(dto.getSectorId()).orElse(null);
        } else if (vehicle.getWorkPostId() != null) {
            workPost = workPostRepository.findById(vehicle.getWorkPostId()).orElse(null);
        }
        UUID resolvedClientId = dto.getClientId() != null ? dto.getClientId()
                : (workPost != null && workPost.getClient() != null ? workPost.getClient().getId() : null);

        // ── Garagem: onde o serviço será executado ────────────────────────
        // Prioriza a garagem informada; fallback = garagem atual do veículo.
        com.z7design.fleet_manager.model.Garage garage = null;
        if (dto.getGarageId() != null) {
            garage = garageRepository.findById(dto.getGarageId()).orElse(null);
        }
        if (garage == null) {
            if (dto.getGarageName() != null && !dto.getGarageName().isBlank()) {
                garage = garageService.getOrCreateByName(dto.getGarageName().trim(), companyId);
            } else if (vehicle.getGarageId() != null) {
                garage = garageRepository.findById(vehicle.getGarageId()).orElse(null);
            } else if (vehicle.getGarageName() != null && !vehicle.getGarageName().isBlank()) {
                garage = garageService.getOrCreateByName(vehicle.getGarageName(), companyId);
            }
        }

        // RN01 — Número da OS
        String osNumber = dto.getOsNumber();
        if (osNumber == null || osNumber.isBlank() || repository.existsByOsNumber(osNumber)) {
            osNumber = generateOsNumber();
        }

        FleetWorkOrder.MaintenanceType type = dto.getMaintenanceType() != null
                ? dto.getMaintenanceType()
                : FleetWorkOrder.MaintenanceType.CORRETIVA;

        // Identificar usuário autenticado que está criando a OS
        org.springframework.security.core.Authentication auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        com.z7design.fleet_manager.model.User currentUser = null;
        if (auth != null && auth.isAuthenticated() && !"anonymousUser".equals(auth.getName())) {
            currentUser = userRepository.findByUsername(auth.getName()).orElse(null);
        }

        String resolvedMechanicName = (dto.getMechanicName() != null && !dto.getMechanicName().isBlank())
                ? dto.getMechanicName().trim()
                : (dto.getMechanicId() != null ? resolvePersonName(dto.getMechanicId()) : null);

        boolean creatorIsDriver = currentUser != null && isUserDriver(currentUser);
        UUID resolvedRequesterId = dto.getRequesterId() != null ? dto.getRequesterId() : (currentUser != null ? currentUser.getId() : null);
        // Campo "1. Responsável Técnico / Mecânico" é opcional e só deve ser salvo quando explicitamente selecionado
        UUID resolvedResponsibleId = dto.getResponsibleId();

        String createRespSig = (dto.getResponsibleSignature() != null && !dto.getResponsibleSignature().isBlank())
                ? dto.getResponsibleSignature().trim() : null;
        java.time.LocalDateTime createRespSigDate = createRespSig != null
                ? (dto.getResponsibleSignatureDate() != null ? dto.getResponsibleSignatureDate() : java.time.LocalDateTime.now())
                : null;
        String createSupSig = (dto.getSupervisorSignature() != null && !dto.getSupervisorSignature().isBlank())
                ? dto.getSupervisorSignature().trim() : null;
        java.time.LocalDateTime createSupSigDate = createSupSig != null
                ? (dto.getSupervisorSignatureDate() != null ? dto.getSupervisorSignatureDate() : java.time.LocalDateTime.now())
                : null;
        String createReleaseSig = (dto.getReleaseSignature() != null && !dto.getReleaseSignature().isBlank())
                ? dto.getReleaseSignature().trim() : null;
        java.time.LocalDateTime createReleaseSigDate = createReleaseSig != null
                ? (dto.getReleaseSignatureDate() != null ? dto.getReleaseSignatureDate() : java.time.LocalDateTime.now())
                : null;

        String resolvedDriverName = dto.getDriverName();
        if ((resolvedDriverName == null || resolvedDriverName.isBlank()) && currentUser != null && isUserDriver(currentUser)) {
            resolvedDriverName = currentUser.getName();
        }
        java.time.LocalDate resolvedStopDate = dto.getStopDate() != null ? dto.getStopDate() : java.time.LocalDate.now();
        java.time.LocalDate resolvedRequestDate = dto.getRequestDate() != null ? dto.getRequestDate() : resolvedStopDate;

        FleetWorkOrder entity = FleetWorkOrder.builder()
                .osNumber(osNumber)
                .maintenanceType(type)
                .vehicle(vehicle)
                .plan(plan)
                .status(dto.getStatus() != null ? dto.getStatus() : FleetWorkOrder.WorkOrderStatus.OPEN)
                .priority(dto.getPriority() != null ? dto.getPriority() : FleetWorkOrder.WorkOrderPriority.MEDIUM)
                .mechanicId(dto.getMechanicId())
                .mechanicName(resolvedMechanicName)
                .laborType(dto.getLaborType())
                .plannedDate(dto.getPlannedDate())
                .actualDate(dto.getActualDate())
                .stopDate(resolvedStopDate)
                .stopTime(dto.getStopTime() != null ? dto.getStopTime() : java.time.LocalTime.now().format(java.time.format.DateTimeFormatter.ofPattern("HH:mm")))
                .exitDate(dto.getExitDate())
                .exitTime(dto.getExitTime())
                .aggregateInfo(dto.getAggregateInfo())
                .anomaliesDescription(dto.getAnomaliesDescription())
                .otherDescription(dto.getOtherDescription())
                .maintenancePerformed(dto.getMaintenancePerformed())
                .maintenanceDepartment(dto.getMaintenanceDepartment())
                .workPost(workPost)
                .garage(garage)
                .clientId(resolvedClientId)
                .sectorId(dto.getSectorId())
                .requesterId(resolvedRequesterId)
                .responsibleId(resolvedResponsibleId)
                .supervisorId(dto.getSupervisorId())
                .responsibleSignature(createRespSig)
                .responsibleSignatureDate(createRespSigDate)
                .supervisorSignature(createSupSig)
                .supervisorSignatureDate(createSupSigDate)
                .driverName(resolvedDriverName)
                .requestDate(resolvedRequestDate)
                .servicesVerified(dto.getServicesVerified())
                .releaseDate(dto.getReleaseDate())
                .releaseTime(dto.getReleaseTime())
                .releasedByName(dto.getReleasedByName())
                .releaseSignature(createReleaseSig)
                .releaseSignatureDate(createReleaseSigDate)
                .preventiveControlTypes(dto.getPreventiveControlTypes() != null && !dto.getPreventiveControlTypes().isEmpty()
                        ? String.join(",", dto.getPreventiveControlTypes())
                        : null)
                .oilFilterChanged(Boolean.TRUE.equals(dto.getOilFilterChanged()))
                .dieselFilterChanged(Boolean.TRUE.equals(dto.getDieselFilterChanged()))
                .waterSeparatorFilterChanged(Boolean.TRUE.equals(dto.getWaterSeparatorFilterChanged()))
                .airFilterChanged(Boolean.TRUE.equals(dto.getAirFilterChanged()))
                .preventiveModel(dto.getPreventiveModel() != null && !dto.getPreventiveModel().isBlank()
                        ? dto.getPreventiveModel().trim().toUpperCase()
                        : "MODELO_1")
                .operationProfile(dto.getOperationProfile() != null && !dto.getOperationProfile().isBlank()
                        ? dto.getOperationProfile().trim().toUpperCase()
                        : inferOperationProfile(vehicle))
                .autoGenerated(Boolean.TRUE.equals(dto.getAutoGenerated()))
                .triggeredItemsSummary(dto.getTriggeredItemsSummary())
                .odometerIn(dto.getOdometerIn())
                .odometerOut(dto.getOdometerOut())
                .stopReason(dto.getStopReason())
                .laborCost(nullSafe(dto.getLaborCost()))
                .partsCost(BigDecimal.ZERO)
                .totalCost(BigDecimal.ZERO)
                .executionStartDate(dto.getExecutionStartDate())
                .executionEndDate(dto.getExecutionEndDate())
                .executionStartJustification(dto.getExecutionStartJustification())
                .notes(dto.getNotes())
                .photoAttachments(dto.getPhotoAttachments() != null ? dto.getPhotoAttachments() : new ArrayList<>())
                .companyId(companyId)
                .build();

        if (entity.getExecutionStartDate() != null || entity.getExecutionEndDate() != null) {
            entity.recalculateExecutionDuration();
        }

        if (dto.getItems() != null) {
            for (WorkOrderItemDTO itemDto : dto.getItems()) {
                addItemToEntity(entity, itemDto);
            }
        }

        // RN05 — Auto-carregar Checklist Preventivo se for PREVENTIVA e não informado
        if (type == FleetWorkOrder.MaintenanceType.PREVENTIVA) {
            if (dto.getChecklistItems() != null && !dto.getChecklistItems().isEmpty()) {
                for (com.z7design.fleet_manager.dto.FleetWorkOrderChecklistDTO cDto : dto.getChecklistItems()) {
                    addChecklistItemToEntity(entity, cDto);
                }
            } else {
                String activeModel = entity.getPreventiveModel() != null ? entity.getPreventiveModel() : "MODELO_1";
                String vType = entity.getVehicle() != null && entity.getVehicle().getVehicleType() != null
                        ? entity.getVehicle().getVehicleType().name() : null;
                String vModel = entity.getVehicle() != null ? entity.getVehicle().getModel() : null;
                List<com.z7design.fleet_manager.dto.ChecklistItemDTO> masterDtos = getChecklistMasterItems(vType, vModel, activeModel);
                for (com.z7design.fleet_manager.dto.ChecklistItemDTO masterDto : masterDtos) {
                    com.z7design.fleet_manager.model.ChecklistItem master = masterDto.getId() != null
                            ? checklistItemRepository.findById(masterDto.getId()).orElse(null)
                            : null;
                    com.z7design.fleet_manager.model.FleetWorkOrderChecklist item = com.z7design.fleet_manager.model.FleetWorkOrderChecklist.builder()
                            .workOrder(entity)
                            .checklistItem(master)
                            .situacao(com.z7design.fleet_manager.model.FleetWorkOrderChecklist.ChecklistStatus.OK)
                            .build();
                    entity.getChecklistItems().add(item);
                }
            }
        }

        // Soma custo de mão de obra ao total
        entity.setTotalCost(entity.getPartsCost().add(entity.getLaborCost()));

        FleetWorkOrder saved = repository.save(entity);

        if (saved.getStatus() == FleetWorkOrder.WorkOrderStatus.COMPLETED) {
            syncVehicleOnCompletion(saved);
        }

        // Registra histórico de criação
        String historyPerformedBy = (resolvedMechanicName != null && !resolvedMechanicName.isBlank())
                ? resolvedMechanicName
                : (currentUser != null ? currentUser.getName() : "Usuário");

        addHistory(saved.getId(), "CREATED", "Ordem de Serviço (" + saved.getMaintenanceType() + ") criada com status: "
                + saved.getStatus().name(), historyPerformedBy, null, saved.getStatus().name());

        return toDTO(saved);
    }

    // ── Atualização completa ──────────────────────────────────────────────────

    @Transactional
    public FleetWorkOrderDTO update(UUID id, FleetWorkOrderDTO dto) {
        FleetWorkOrder entity = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("FleetWorkOrder not found: " + id));
        tenantSecurityValidator.validateResourceTenant(entity.getCompanyId());

        if (dto.getVehicleId() != null && !dto.getVehicleId().equals(
                entity.getVehicle() != null ? entity.getVehicle().getId() : null)) {
            Vehicle newVehicle = vehicleRepository.findById(dto.getVehicleId())
                    .orElseThrow(() -> new ResourceNotFoundException("Vehicle not found: " + dto.getVehicleId()));
            tenantSecurityValidator.validateResourceTenant(newVehicle.getCompanyId());
            entity.setVehicle(newVehicle);
        }

        java.util.Set<String> cleared = dto.getClearedFields() != null
                ? new java.util.HashSet<>(dto.getClearedFields())
                : java.util.Collections.emptySet();

        FleetWorkOrder.MaintenanceType previousType = entity.getMaintenanceType();
        if (dto.getMaintenanceType() != null) entity.setMaintenanceType(dto.getMaintenanceType());
        if (dto.getPriority() != null) entity.setPriority(dto.getPriority());
        if (cleared.contains("mechanic")) {
            entity.setMechanicId(null);
            entity.setMechanicName(null);
        } else {
            if (dto.getMechanicName() != null) entity.setMechanicName(dto.getMechanicName());
            if (dto.getMechanicId() != null) entity.setMechanicId(dto.getMechanicId());
        }
        if (dto.getLaborType() != null) entity.setLaborType(dto.getLaborType());
        if (dto.getPlannedDate() != null) entity.setPlannedDate(dto.getPlannedDate());
        if (dto.getActualDate() != null) entity.setActualDate(dto.getActualDate());

        if (dto.getStopDate() != null) entity.setStopDate(dto.getStopDate());
        if (dto.getStopTime() != null) entity.setStopTime(dto.getStopTime());
        if (dto.getExitDate() != null) entity.setExitDate(dto.getExitDate());
        if (dto.getExitTime() != null) entity.setExitTime(dto.getExitTime());
        if (cleared.contains("aggregateInfo")) {
            entity.setAggregateInfo(null);
        } else if (dto.getAggregateInfo() != null) {
            entity.setAggregateInfo(dto.getAggregateInfo());
        }
        if (dto.getAnomaliesDescription() != null) entity.setAnomaliesDescription(dto.getAnomaliesDescription());
        if (dto.getOtherDescription() != null) entity.setOtherDescription(dto.getOtherDescription());
        if (dto.getMaintenancePerformed() != null) entity.setMaintenancePerformed(dto.getMaintenancePerformed());
        if (cleared.contains("maintenanceDepartment")) {
            entity.setMaintenanceDepartment(null);
        } else if (dto.getMaintenanceDepartment() != null) {
            entity.setMaintenanceDepartment(dto.getMaintenanceDepartment().trim().isEmpty() ? null : dto.getMaintenanceDepartment().trim());
        }

        // Garagem: limpa se solicitado ou atualiza quando informada explicitamente
        if (cleared.contains("garage")) {
            entity.setGarage(null);
        } else if (dto.getGarageId() != null) {
            entity.setGarage(garageRepository.findById(dto.getGarageId()).orElse(null));
        } else if (dto.getGarageName() != null && !dto.getGarageName().isBlank()) {
            UUID compId = entity.getCompany() != null ? entity.getCompany().getId() : null;
            entity.setGarage(garageService.getOrCreateByName(dto.getGarageName().trim(), compId));
        }

        // Cliente
        if (cleared.contains("client")) {
            entity.setClientId(null);
        } else if (dto.getClientId() != null) {
            entity.setClientId(dto.getClientId());
        }

        // Alocação: Obra (Cliente) / Setor
        if (cleared.contains("workPost")) {
            entity.setWorkPost(null);
            entity.setSectorId(null);
        } else if (dto.getWorkPostId() != null) {
            entity.setWorkPost(workPostRepository.findById(dto.getWorkPostId()).orElse(null));
            entity.setSectorId(dto.getWorkPostId());
            if (!cleared.contains("client") && entity.getClientId() == null && entity.getWorkPost() != null && entity.getWorkPost().getClient() != null) {
                entity.setClientId(entity.getWorkPost().getClient().getId());
            }
        } else if (dto.getSectorId() != null) {
            entity.setWorkPost(workPostRepository.findById(dto.getSectorId()).orElse(null));
            entity.setSectorId(dto.getSectorId());
            if (!cleared.contains("client") && entity.getClientId() == null && entity.getWorkPost() != null && entity.getWorkPost().getClient() != null) {
                entity.setClientId(entity.getWorkPost().getClient().getId());
            }
        } else if (entity.getVehicle() != null && entity.getVehicle().getWorkPostId() != null
                && entity.getWorkPost() == null) {
            entity.setWorkPost(workPostRepository.findById(entity.getVehicle().getWorkPostId()).orElse(null));
            if (entity.getWorkPost() != null) {
                entity.setSectorId(entity.getWorkPost().getId());
                if (!cleared.contains("client") && entity.getClientId() == null && entity.getWorkPost().getClient() != null) {
                    entity.setClientId(entity.getWorkPost().getClient().getId());
                }
            }
        }
        if (!cleared.contains("workPost") && dto.getSectorId() != null) entity.setSectorId(dto.getSectorId());
        if (cleared.contains("requester")) {
            entity.setRequesterId(null);
        } else if (dto.getRequesterId() != null) {
            entity.setRequesterId(dto.getRequesterId());
        }
        if (cleared.contains("responsible")) {
            entity.setResponsibleId(null);
        } else if (dto.getResponsibleId() != null) {
            entity.setResponsibleId(dto.getResponsibleId());
        }
        if (cleared.contains("supervisor")) {
            entity.setSupervisorId(null);
        } else if (dto.getSupervisorId() != null) {
            entity.setSupervisorId(dto.getSupervisorId());
        }

        if (dto.getResponsibleSignature() != null) {
            String nextRespSig = dto.getResponsibleSignature().trim();
            if (nextRespSig.isEmpty()) {
                entity.setResponsibleSignature(null);
                entity.setResponsibleSignatureDate(null);
            } else if (!nextRespSig.equals(entity.getResponsibleSignature())) {
                entity.setResponsibleSignature(nextRespSig);
                entity.setResponsibleSignatureDate(java.time.LocalDateTime.now());
            } else if (entity.getResponsibleSignatureDate() == null) {
                entity.setResponsibleSignatureDate(java.time.LocalDateTime.now());
            }
        }
        if (dto.getSupervisorSignature() != null) {
            String nextSupSig = dto.getSupervisorSignature().trim();
            if (nextSupSig.isEmpty()) {
                entity.setSupervisorSignature(null);
                entity.setSupervisorSignatureDate(null);
            } else if (!nextSupSig.equals(entity.getSupervisorSignature())) {
                entity.setSupervisorSignature(nextSupSig);
                entity.setSupervisorSignatureDate(java.time.LocalDateTime.now());
            } else if (entity.getSupervisorSignatureDate() == null) {
                entity.setSupervisorSignatureDate(java.time.LocalDateTime.now());
            }
        }
        if (cleared.contains("driver")) {
            entity.setDriverName(null);
        } else if (dto.getDriverName() != null) {
            entity.setDriverName(dto.getDriverName());
        }
        if (dto.getRequestDate() != null) entity.setRequestDate(dto.getRequestDate());
        if (dto.getServicesVerified() != null) entity.setServicesVerified(dto.getServicesVerified());
        if (dto.getReleaseDate() != null) entity.setReleaseDate(dto.getReleaseDate());
        if (dto.getReleaseTime() != null) entity.setReleaseTime(dto.getReleaseTime());
        if (cleared.contains("releasedByName")) {
            entity.setReleasedByName(null);
        } else if (dto.getReleasedByName() != null) {
            entity.setReleasedByName(dto.getReleasedByName());
        }
        if (dto.getPreventiveControlTypes() != null) {
            entity.setPreventiveControlTypes(dto.getPreventiveControlTypes().isEmpty()
                    ? null
                    : String.join(",", dto.getPreventiveControlTypes()));
        }
        if (dto.getOilFilterChanged() != null) entity.setOilFilterChanged(dto.getOilFilterChanged());
        if (dto.getDieselFilterChanged() != null) entity.setDieselFilterChanged(dto.getDieselFilterChanged());
        if (dto.getWaterSeparatorFilterChanged() != null) entity.setWaterSeparatorFilterChanged(dto.getWaterSeparatorFilterChanged());
        if (dto.getAirFilterChanged() != null) entity.setAirFilterChanged(dto.getAirFilterChanged());
        if (dto.getPreventiveModel() != null && !dto.getPreventiveModel().isBlank()) {
            entity.setPreventiveModel(dto.getPreventiveModel().trim().toUpperCase());
        }
        if (dto.getOperationProfile() != null && !dto.getOperationProfile().isBlank()) {
            entity.setOperationProfile(dto.getOperationProfile().trim().toUpperCase());
        }
        if (dto.getTriggeredItemsSummary() != null) {
            entity.setTriggeredItemsSummary(dto.getTriggeredItemsSummary());
        }
        if (dto.getReleaseSignature() != null) {
            String nextRelSig = dto.getReleaseSignature().trim();
            if (nextRelSig.isEmpty()) {
                entity.setReleaseSignature(null);
                entity.setReleaseSignatureDate(null);
            } else if (!nextRelSig.equals(entity.getReleaseSignature())) {
                entity.setReleaseSignature(nextRelSig);
                entity.setReleaseSignatureDate(java.time.LocalDateTime.now());
            } else if (entity.getReleaseSignatureDate() == null) {
                entity.setReleaseSignatureDate(java.time.LocalDateTime.now());
            }
        }

        if (dto.getOdometerIn() != null) entity.setOdometerIn(dto.getOdometerIn());
        if (dto.getOdometerOut() != null) entity.setOdometerOut(dto.getOdometerOut());
        if (dto.getStopReason() != null) entity.setStopReason(dto.getStopReason());
        if (dto.getNotes() != null) entity.setNotes(dto.getNotes());
        if (dto.getLaborCost() != null) entity.setLaborCost(dto.getLaborCost());
        if (dto.getPhotoAttachments() != null) entity.setPhotoAttachments(dto.getPhotoAttachments());

        // ── Execução: Atualiza Datas de Início/Fim e recalcula duração ──────────────────────
        if (cleared.contains("executionStartDate")) {
            entity.setExecutionStartDate(null);
        } else if (dto.getExecutionStartDate() != null) {
            entity.setExecutionStartDate(dto.getExecutionStartDate());
        }
        if (cleared.contains("executionEndDate")) {
            entity.setExecutionEndDate(null);
        } else if (dto.getExecutionEndDate() != null) {
            entity.setExecutionEndDate(dto.getExecutionEndDate());
        }
        if (dto.getExecutionStartJustification() != null) {
            entity.setExecutionStartJustification(dto.getExecutionStartJustification());
        }
        // Auto-calcula a duração toda vez que qualquer data de execução é fornecida ou limpa
        if (dto.getExecutionStartDate() != null || dto.getExecutionEndDate() != null
                || cleared.contains("executionStartDate") || cleared.contains("executionEndDate")) {
            entity.recalculateExecutionDuration();
        }

        // Atualiza itens de peças/serviços com reconciliação in-place (evita conflito de flush/constraint e duplo consumo de estoque)
        if (dto.getItems() != null) {
            updateItems(entity, dto.getItems());
        }

        // Atualiza respostas de checklist e sincroniza conforme o Tipo de Manutenção atual
        if (entity.getMaintenanceType() != FleetWorkOrder.MaintenanceType.PREVENTIVA) {
            // Se a OS deixou de ser PREVENTIVA (ex.: alterada para CORRETIVA), limpa modelo e checklist preventivo
            if (previousType == FleetWorkOrder.MaintenanceType.PREVENTIVA) {
                entity.setPreventiveModel(null);
                entity.getChecklistItems().clear();
            } else if (dto.getChecklistItems() != null) {
                updateChecklistItems(entity, dto.getChecklistItems());
            }
        } else {
            if (dto.getChecklistItems() != null && !dto.getChecklistItems().isEmpty()) {
                updateChecklistItems(entity, dto.getChecklistItems());
            } else if (entity.getChecklistItems().isEmpty()) {
                // Se a OS foi alterada para PREVENTIVA (ex.: de CORRETIVA -> PREVENTIVA), carrega o checklist mestre automaticamente
                String activeModel = entity.getPreventiveModel() != null ? entity.getPreventiveModel() : "MODELO_1";
                String vType = entity.getVehicle() != null && entity.getVehicle().getVehicleType() != null
                        ? entity.getVehicle().getVehicleType().name() : null;
                String vModel = entity.getVehicle() != null ? entity.getVehicle().getModel() : null;
                List<com.z7design.fleet_manager.dto.ChecklistItemDTO> masterDtos = getChecklistMasterItems(vType, vModel, activeModel);
                for (com.z7design.fleet_manager.dto.ChecklistItemDTO mDto : masterDtos) {
                    com.z7design.fleet_manager.model.ChecklistItem master = checklistItemRepository.findById(mDto.getId()).orElse(null);
                    if (master == null) continue;
                    com.z7design.fleet_manager.model.FleetWorkOrderChecklist item = com.z7design.fleet_manager.model.FleetWorkOrderChecklist.builder()
                            .workOrder(entity)
                            .checklistItem(master)
                            .situacao(com.z7design.fleet_manager.model.FleetWorkOrderChecklist.ChecklistStatus.OK)
                            .build();
                    entity.getChecklistItems().add(item);
                }
            }
        }

        // Se o status fornecido for COMPLETED, executa validação RN07
        if (dto.getStatus() == FleetWorkOrder.WorkOrderStatus.COMPLETED) {
            validateCompletion(entity);
            if (entity.getExitDate() == null) entity.setExitDate(java.time.LocalDate.now());
            if (entity.getExitTime() == null) entity.setExitTime(java.time.LocalTime.now().format(java.time.format.DateTimeFormatter.ofPattern("HH:mm")));
            if (entity.getCompletionDate() == null) entity.setCompletionDate(java.time.LocalDateTime.now());
        }

        FleetWorkOrder.WorkOrderStatus oldStatus = entity.getStatus();

        if (dto.getStatus() != null) {
            entity.setStatus(dto.getStatus());
        }

        boolean completedNow = dto.getStatus() == FleetWorkOrder.WorkOrderStatus.COMPLETED
                && oldStatus != FleetWorkOrder.WorkOrderStatus.COMPLETED;

        // Ao concluir (1ª vez), sincroniza o veículo e marca o plano como executado
        if (dto.getStatus() == FleetWorkOrder.WorkOrderStatus.COMPLETED
                && oldStatus != FleetWorkOrder.WorkOrderStatus.COMPLETED) {
            syncVehicleOnCompletion(entity);
            if (entity.getPlan() != null && entity.getVehicle().getCurrentMileage() != null) {
                planService.markAsExecuted(
                        entity.getPlan().getId(),
                        entity.getVehicle().getCurrentMileage(),
                        entity.getCompletionDate().toLocalDate());
            }
        }

        entity.setTotalCost(entity.getPartsCost().add(entity.getLaborCost()));

        FleetWorkOrder saved = repository.save(entity);

        addHistory(saved.getId(), "UPDATED", "OS atualizada pelo usuário.",
                dto.getMechanicName(), null, null);

        if (completedNow) {
            eventPublisher.publishEvent(new WorkOrderCompletedEvent(saved.getId(), saved.getCompanyId()));
        }

        return toDTO(saved);
    }

    // ── Mudança de status ─────────────────────────────────────────────────────

    @Transactional
    public FleetWorkOrderDTO updateStatus(UUID id, FleetWorkOrder.WorkOrderStatus newStatus) {
        FleetWorkOrder entity = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("FleetWorkOrder not found: " + id));
        tenantSecurityValidator.validateResourceTenant(entity.getCompanyId());

        FleetWorkOrder.WorkOrderStatus oldStatus = entity.getStatus();

        if (newStatus == FleetWorkOrder.WorkOrderStatus.COMPLETED) {
            validateCompletion(entity);
            if (entity.getExitDate() == null) entity.setExitDate(java.time.LocalDate.now());
            if (entity.getExitTime() == null) entity.setExitTime(java.time.LocalTime.now().format(java.time.format.DateTimeFormatter.ofPattern("HH:mm")));
            if (entity.getCompletionDate() == null) entity.setCompletionDate(java.time.LocalDateTime.now());
        }

        entity.setStatus(newStatus);

        if (newStatus == FleetWorkOrder.WorkOrderStatus.IN_PROGRESS
                && oldStatus != FleetWorkOrder.WorkOrderStatus.IN_PROGRESS) {
            entity.setStartDate(LocalDateTime.now());
        }

        if (newStatus == FleetWorkOrder.WorkOrderStatus.COMPLETED
                && oldStatus != FleetWorkOrder.WorkOrderStatus.COMPLETED) {
            // Sincroniza o veículo ANTES de marcar o plano, para que o plano
            // seja executado com a quilometragem real de saída (odômetro).
            syncVehicleOnCompletion(entity);
            if (entity.getPlan() != null && entity.getVehicle().getCurrentMileage() != null) {
                planService.markAsExecuted(
                        entity.getPlan().getId(),
                        entity.getVehicle().getCurrentMileage(),
                        entity.getCompletionDate().toLocalDate());
            }
        }

        FleetWorkOrder saved = repository.save(entity);

        addHistory(saved.getId(), "STATUS_CHANGE",
                "Status alterado de " + oldStatus.name() + " para " + newStatus.name(),
                null, oldStatus.name(), newStatus.name());

        if (newStatus == FleetWorkOrder.WorkOrderStatus.COMPLETED
                && oldStatus != FleetWorkOrder.WorkOrderStatus.COMPLETED) {
            eventPublisher.publishEvent(new WorkOrderCompletedEvent(saved.getId(), saved.getCompanyId()));
        }

        return toDTO(saved);
    }

    private boolean canApproveExternalService(User user) {
        if (user == null || user.getRoles() == null) return false;
        Set<String> allowedRoles = Set.of(
                "SUPER_ADMIN", "ROLE_SUPER_ADMIN",
                "ADMIN", "ROLE_ADMIN",
                "COMPANY_ADMIN", "ROLE_COMPANY_ADMIN", "ADMIN_EMPRESA", "ROLE_ADMIN_EMPRESA",
                "GESTOR", "ROLE_GESTOR",
                "GESTOR_MANUTENCAO", "ROLE_GESTOR_MANUTENCAO",
                "ENCARREGADO_MANUTENCAO", "ROLE_ENCARREGADO_MANUTENCAO",
                "GESTOR_OPERACIONAL", "ROLE_GESTOR_OPERACIONAL",
                "ENCARREGADO_OPERACIONAL", "ROLE_ENCARREGADO_OPERACIONAL"
        );
        return user.getRoles().stream()
                .anyMatch(r -> r != null && r.getName() != null && allowedRoles.contains(r.getName().toUpperCase()));
    }

    @Transactional
    public FleetWorkOrderDTO approveExternalService(UUID id, User approver, String notes) {
        FleetWorkOrder entity = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("FleetWorkOrder not found: " + id));
        tenantSecurityValidator.validateResourceTenant(entity.getCompanyId());

        if (!canApproveExternalService(approver)) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Apenas Gestores e Encarregados de Manutenção ou Operacionais podem aprovar serviços externos.");
        }

        entity.setLaborType(FleetWorkOrder.LaborType.EXTERNAL);
        entity.setStatus(FleetWorkOrder.WorkOrderStatus.APPROVED);
        entity.setServicesVerified(true);

        FleetWorkOrder saved = repository.save(entity);

        String approverName = approver != null && approver.getName() != null ? approver.getName() : "Gestor";
        addHistory(saved.getId(), "EXTERNAL_SERVICE_APPROVED",
                "Serviço externo aprovado por " + approverName + (notes != null && !notes.isBlank() ? " (" + notes + ")" : ""),
                approverName, null, null);

        // Notificar Compras e Mecânico
        notifyPurchasesAndMechanic(saved, approverName, true, notes);

        return toDTO(saved);
    }

    @Transactional
    public FleetWorkOrderDTO rejectExternalService(UUID id, User approver, String reason) {
        FleetWorkOrder entity = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("FleetWorkOrder not found: " + id));
        tenantSecurityValidator.validateResourceTenant(entity.getCompanyId());

        if (!canApproveExternalService(approver)) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Apenas Gestores e Encarregados de Manutenção ou Operacionais podem aprovar/recusar serviços externos.");
        }

        entity.setStatus(FleetWorkOrder.WorkOrderStatus.IN_PROGRESS);

        FleetWorkOrder saved = repository.save(entity);

        String approverName = approver != null && approver.getName() != null ? approver.getName() : "Gestor";
        addHistory(saved.getId(), "EXTERNAL_SERVICE_REJECTED",
                "Serviço externo recusado por " + approverName + ". Motivo: " + reason,
                approverName, null, null);

        // Notificar Mecânico sobre a recusa
        notifyPurchasesAndMechanic(saved, approverName, false, reason);

        return toDTO(saved);
    }

    @Transactional
    public FleetWorkOrderDTO assignMechanic(UUID id, User mechanicUser) {
        FleetWorkOrder entity = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("FleetWorkOrder not found: " + id));
        tenantSecurityValidator.validateResourceTenant(entity.getCompanyId());

        String mechanicName = mechanicUser != null && mechanicUser.getName() != null ? mechanicUser.getName() : "Mecânico";
        entity.setMechanicId(mechanicUser != null ? mechanicUser.getId() : null);
        entity.setMechanicName(mechanicName);

        // Mantém a OS no status "A Fazer" (OPEN ou APPROVED) para o mecânico iniciar a execução quando desejar
        if (entity.getStatus() == null || entity.getStatus() == FleetWorkOrder.WorkOrderStatus.DRAFT) {
            entity.setStatus(FleetWorkOrder.WorkOrderStatus.OPEN);
        }

        FleetWorkOrder saved = repository.save(entity);

        addHistory(saved.getId(), "MECHANIC_ASSIGNED",
                "O.S. assumida pelo mecânico " + mechanicName + " (aguardando início de execução)",
                mechanicName, null, null);

        return toDTO(saved);
    }

    private void notifyPurchasesAndMechanic(FleetWorkOrder order, String approverName, boolean approved, String message) {
        if (systemNotificationService == null) return;
        try {
            String plate = order.getVehicle() != null ? order.getVehicle().getPlate() : "Veículo";
            String orderCode = order.getId() != null ? order.getId().toString().substring(0, 8).toUpperCase() : "";

            if (approved) {
                // Notificação para Compras
                SystemNotification comprasNotif = new SystemNotification();
                comprasNotif.setTitle("Cotação Necessária - O.S. #" + orderCode);
                comprasNotif.setDescription("Serviço externo aprovado por " + approverName + " para o veículo " + plate + ". Realizar cotações necessárias.");
                comprasNotif.setType(SystemNotification.NotificationType.COTACOES_COMPRAS);
                comprasNotif.setPriority(SystemNotification.NotificationPriority.ALTA);
                comprasNotif.setDepartment("Compras");
                systemNotificationService.createNotification(comprasNotif);

                // Notificação para o Mecânico (se atribuído)
                if (order.getMechanicId() != null) {
                    userRepository.findById(order.getMechanicId()).ifPresent(mecUser -> {
                        SystemNotification mecNotif = new SystemNotification();
                        mecNotif.setTitle("Serviço Externo Aprovado - O.S. #" + orderCode);
                        mecNotif.setDescription("O serviço externo do veículo " + plate + " foi aprovado por " + approverName + ". O setor de compras foi acionado.");
                        mecNotif.setType(SystemNotification.NotificationType.ALERTA_GERAL);
                        mecNotif.setPriority(SystemNotification.NotificationPriority.MEDIA);
                        mecNotif.setRecipient(mecUser);
                        systemNotificationService.createNotification(mecNotif);
                    });
                }
            } else {
                // Notificação de Recusa para o Mecânico
                if (order.getMechanicId() != null) {
                    userRepository.findById(order.getMechanicId()).ifPresent(mecUser -> {
                        SystemNotification mecNotif = new SystemNotification();
                        mecNotif.setTitle("Serviço Externo Recusado - O.S. #" + orderCode);
                        mecNotif.setDescription("A solicitação de serviço externo do veículo " + plate + " foi recusada por " + approverName + ". Motivo: " + message);
                        mecNotif.setType(SystemNotification.NotificationType.ALERTA_GERAL);
                        mecNotif.setPriority(SystemNotification.NotificationPriority.ALTA);
                        mecNotif.setRecipient(mecUser);
                        systemNotificationService.createNotification(mecNotif);
                    });
                }
            }
        } catch (Exception e) {
            log.warn("Não foi possível disparar notificações para O.S. {}: {}", order.getId(), e.getMessage());
        }
    }

    // RN07 e RN06 — Validação de Conclusão da OS
    private void validateCompletion(FleetWorkOrder entity) {
        if (entity.getMaintenancePerformed() == null || entity.getMaintenancePerformed().isBlank()) {
            throw new IllegalArgumentException("Para concluir a OS, a descrição da manutenção realizada deve estar preenchida.");
        }
        if (entity.getMaintenanceType() == FleetWorkOrder.MaintenanceType.PREVENTIVA) {
            if (entity.getChecklistItems() == null || entity.getChecklistItems().isEmpty()) {
                throw new IllegalArgumentException("Para concluir uma OS Preventiva, o checklist de inspeção deve ser preenchido.");
            }
            boolean anyUnset = entity.getChecklistItems().stream()
                    .anyMatch(item -> item.getSituacao() == null);
            if (anyUnset) {
                throw new IllegalArgumentException("Para concluir uma OS Preventiva, todos os itens do checklist devem ser respondidos.");
            }
        }
    }

    private void addChecklistItemToEntity(FleetWorkOrder workOrder, com.z7design.fleet_manager.dto.FleetWorkOrderChecklistDTO cDto) {
        if (cDto.getChecklistItemId() == null) return;
        com.z7design.fleet_manager.model.ChecklistItem itemMaster = checklistItemRepository.findById(cDto.getChecklistItemId())
                .orElse(null);
        if (itemMaster == null) return;

        com.z7design.fleet_manager.model.FleetWorkOrderChecklist checklist = com.z7design.fleet_manager.model.FleetWorkOrderChecklist.builder()
                .workOrder(workOrder)
                .checklistItem(itemMaster)
                .situacao(cDto.getSituacao() != null ? cDto.getSituacao() : com.z7design.fleet_manager.model.FleetWorkOrderChecklist.ChecklistStatus.BLANK)
                .observacao(cDto.getObservacao())
                .reparoRealizado(cDto.getReparoRealizado())
                .quantidadePecas(cDto.getQuantidadePecas())
                .valorPeca(cDto.getValorPeca())
                .build();

        workOrder.getChecklistItems().add(checklist);
    }

    // ── Adicionar nota manual ao histórico ────────────────────────────────────

    @Transactional
    public FleetWorkOrderHistoryDTO addNote(UUID workOrderId, String note, String performedBy) {
        if (!repository.existsById(workOrderId)) {
            throw new ResourceNotFoundException("FleetWorkOrder not found: " + workOrderId);
        }
        FleetWorkOrderHistory h = addHistory(workOrderId, "NOTE", note, performedBy, null, null);
        return FleetWorkOrderHistoryDTO.fromEntity(h);
    }
    // ── Correção do início da execução com justificativa (auditoria) ──────────

    /**
     * Corrige a data/hora de início da execução da OS, salvando a justificativa
     * no histórico de execução para rastreabilidade.
     */
    @Transactional
    public FleetWorkOrderDTO updateExecutionStart(
            UUID workOrderId,
            LocalDateTime newStartDate,
            String justification,
            String performedBy
    ) {
        FleetWorkOrder entity = repository.findById(workOrderId)
                .orElseThrow(() -> new ResourceNotFoundException("FleetWorkOrder not found: " + workOrderId));

        if (newStartDate == null) {
            throw new IllegalArgumentException("A data de início da execução não pode ser nula.");
        }
        if (justification == null || justification.isBlank()) {
            throw new IllegalArgumentException("A justificativa é obrigatória ao corrigir a data de início da execução.");
        }

        // Salva o registro de auditoria
        FleetWorkOrderExecutionHistory histEntry = FleetWorkOrderExecutionHistory.builder()
                .workOrderId(workOrderId)
                .previousStartDate(entity.getExecutionStartDate())
                .newStartDate(newStartDate)
                .justification(justification.trim())
                .performedBy(performedBy)
                .build();
        executionHistoryRepository.save(histEntry);

        // Atualiza a entidade
        entity.setExecutionStartDate(newStartDate);
        entity.setExecutionStartJustification(justification.trim());
        entity.recalculateExecutionDuration();

        FleetWorkOrder saved = repository.save(entity);

        addHistory(saved.getId(), "EXECUTION_START_CORRECTED",
                "Início de execução corrigido para " + newStartDate
                        + ". Justificativa: " + justification.trim(),
                performedBy, null, null);

        return toDTO(saved);
    }

    /**
     * Retorna o histórico de correções do início da execução de uma OS.
     */
    @Transactional(readOnly = true)
    public List<FleetWorkOrderExecutionHistory> getExecutionHistory(UUID workOrderId) {
        return executionHistoryRepository.findByWorkOrderIdOrderByCreatedAtDesc(workOrderId);
    }

    // ── Lançamento de Despesa no Financeiro (Contas a Pagar) ──────────────────

    /**
     * Lista as despesas (contas a pagar) já lançadas no financeiro para esta O.S.
     * de manutenção.
     */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> getFinancialExpenses(UUID workOrderId) {
        if (!repository.existsById(workOrderId)) {
            throw new ResourceNotFoundException("FleetWorkOrder not found: " + workOrderId);
        }
        return invoiceRepository.findByWorkOrderId(workOrderId).stream()
                .map(this::toExpenseMap)
                .collect(Collectors.toList());
    }

    /**
     * Lança a despesa da O.S. de manutenção no módulo financeiro, criando uma
     * conta a pagar (Invoice) com rastreabilidade da O.S. (Categoria MANUTENCAO).
     */
    @Transactional
    public Map<String, Object> launchFinancialExpense(UUID workOrderId, String performedBy) {
        FleetWorkOrder order = repository.findById(workOrderId)
                .orElseThrow(() -> new ResourceNotFoundException("FleetWorkOrder not found: " + workOrderId));

        BigDecimal totalCost = order.getTotalCost() != null ? order.getTotalCost() : BigDecimal.ZERO;
        if (totalCost.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException(
                    "A O.S. não possui custo total informado. Preencha os custos de mão de obra / peças antes de lançar a despesa no financeiro.");
        }

        // Evita duplicar a conta a pagar para a mesma O.S.
        if (!invoiceRepository.findByWorkOrderId(workOrderId).isEmpty()) {
            throw new IllegalStateException(
                    "Esta O.S. já possui uma despesa lançada no financeiro (Contas a Pagar).");
        }

        String osLabel = order.getOsNumber() != null
                ? order.getOsNumber()
                : workOrderId.toString().substring(0, 8).toUpperCase();

        String vehicleLabel = "";
        if (order.getVehicle() != null) {
            vehicleLabel = order.getVehicle().getPlate() != null ? order.getVehicle().getPlate() : "";
            if (order.getVehicle().getModel() != null) {
                vehicleLabel += " - " + order.getVehicle().getModel();
            }
        }

        // Número único da conta a pagar: MNT-<OS>[-n]
        String baseNumber = "MNT-" + osLabel;
        String invoiceNumber = baseNumber;
        int suffix = 1;
        while (invoiceRepository.existsByInvoiceNumberNativeScoped(invoiceNumber, order.getCompanyId())) {
            suffix++;
            invoiceNumber = baseNumber + "-" + suffix;
        }

        LocalDate refDate = order.getActualDate() != null
                ? order.getActualDate()
                : (order.getPlannedDate() != null ? order.getPlannedDate() : LocalDate.now());

        Invoice invoice = new Invoice();
        invoice.setCompanyId(order.getCompanyId());
        invoice.setInvoiceNumber(invoiceNumber);
        invoice.setDescription("Despesa de Manutenção O.S. " + osLabel
                + (vehicleLabel.isBlank() ? "" : " - Veículo: " + vehicleLabel));
        invoice.setAmount(totalCost);
        invoice.setType(ExpenseType.VARIAVEL);
        invoice.setStatus(ExpenseStatus.PENDENTE);
        invoice.setDueDate(refDate);
        invoice.setIssueDate(refDate);
        invoice.setCategory("MANUTENCAO");
        invoice.setSupplierName(order.getLaborType() == FleetWorkOrder.LaborType.EXTERNAL
                ? (order.getMechanicName() != null ? order.getMechanicName() : "Oficina Externa")
                : (order.getMechanicName() != null ? order.getMechanicName() : "Oficina Interna"));
        invoice.setWorkOrderId(order.getId());
        invoice.setWorkOrderNumber(osLabel);
        invoice.setCentroCusto("MANUTENCAO");
        invoice.setNotes("Gerada automaticamente pela Manutenção a partir da O.S. " + osLabel + ".");

        Invoice saved = invoiceService.save(invoice);

        addHistory(workOrderId, "COST_UPDATE",
                "Despesa de manutenção lançada no Financeiro (Contas a Pagar): " + invoiceNumber
                        + " — " + String.format("R$ %s", totalCost.setScale(2, RoundingMode.HALF_UP))
                        + " (vencimento " + refDate.format(DateTimeFormatter.ofPattern("dd/MM/yyyy")) + ")",
                performedBy != null && !performedBy.isBlank() ? performedBy : "Sistema",
                null, null);

        return toExpenseMap(saved);
    }

    private Map<String, Object> toExpenseMap(Invoice invoice) {
        Map<String, Object> map = new HashMap<>();
        map.put("id", invoice.getId());
        map.put("invoiceNumber", invoice.getInvoiceNumber());
        map.put("description", invoice.getDescription());
        map.put("amount", invoice.getAmount());
        map.put("status", invoice.getStatus() != null ? invoice.getStatus().name() : "PENDENTE");
        map.put("dueDate", invoice.getDueDate());
        map.put("paymentDate", invoice.getPaymentDate());
        map.put("category", invoice.getCategory());
        map.put("workOrderNumber", invoice.getWorkOrderNumber());
        map.put("createdAt", invoice.getCreatedAt());
        return map;
    }

    // ── Notificar Almoxarifado sobre peças sem estoque ───────────────────────

    @Transactional
    public Map<String, Object> notifyAlmoxarifado(UUID workOrderId, User requester) {
        FleetWorkOrder entity = repository.findById(workOrderId)
                .orElseThrow(() -> new ResourceNotFoundException("FleetWorkOrder not found: " + workOrderId));

        Map<String, Object> result = materialRequisitionService.notifyAlmoxarifadoOutOfStock(entity, requester);

        Integer createdCount = (Integer) result.get("createdCount");
        if (createdCount != null && createdCount > 0) {
            String osLabel = entity.getOsNumber() != null ? entity.getOsNumber() : workOrderId.toString().substring(0, 8);
            addHistory(workOrderId, "NOTE",
                    "Almoxarifado notificado sobre " + createdCount + " peça(s) sem estoque para cotação/compra (OS #" + osLabel + ").",
                    requester != null ? requester.getName() : "Oficina / Mecânica", null, null);
        }

        return result;
    }

    // ── Solicitar compra ao almoxarifado ─────────────────────────────────────

    @Transactional
    public PurchaseRequestDTO requestPurchase(UUID workOrderId, User requester) {
        FleetWorkOrder entity = repository.findById(workOrderId)
                .orElseThrow(() -> new ResourceNotFoundException("FleetWorkOrder not found: " + workOrderId));

        // Apenas itens do tipo PEÇA (PART) são enviados para compra
        List<WorkOrderItem> partItems = entity.getItems().stream()
                .filter(i -> i.getType() == WorkOrderItem.ItemType.PART)
                .collect(Collectors.toList());

        if (partItems.isEmpty()) {
            throw new IllegalArgumentException("A O.S. não possui itens de peça (PART) para solicitar compra.");
        }

        String vehicleLabel = entity.getVehicle() != null
                ? entity.getVehicle().getPlate() + (entity.getVehicle().getModel() != null
                        ? " - " + entity.getVehicle().getModel() : "")
                : "Não informado";

        String osLabel = entity.getOsNumber() != null ? entity.getOsNumber() : workOrderId.toString().substring(0, 8);

        List<PurchaseRequestItemDTO> requestItems = partItems.stream().map(item -> {
            PurchaseRequestItemDTO.PurchaseRequestItemDTOBuilder b = PurchaseRequestItemDTO.builder()
                    .itemName(item.getDescription() != null && !item.getDescription().isBlank()
                            ? item.getDescription() : "Peça")
                    .description("Peça da O.S. " + osLabel + " - Veículo: " + vehicleLabel)
                    .specification("O.S. " + osLabel)
                    .quantity(item.getQuantity())
                    .unitPrice(item.getUnitPrice())
                    .totalPrice(item.getTotalPrice())
                    .priority(entity.getPriority() != null ? entity.getPriority().name() : "MEDIUM")
                    .status("PENDING")
                    .urgency(entity.getPriority() == FleetWorkOrder.WorkOrderPriority.URGENT ? "URGENT" : "NORMAL")
                    .productId(item.getProductId());
            return b.build();
        }).collect(Collectors.toList());

        BigDecimal estimatedTotal = partItems.stream()
                .map(WorkOrderItem::getTotalPrice)
                .filter(java.util.Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        PurchaseRequestDTO dto = PurchaseRequestDTO.builder()
                .title("Compra de peças - O.S. " + osLabel)
                .description("Solicitação de compra gerada pela O.S. " + osLabel
                        + " (Veículo: " + vehicleLabel + "). Itens necessários para execução da manutenção.")
                .priority(entity.getPriority() != null ? entity.getPriority().name() : "MEDIUM")
                .status("PENDING")
                .requesterName(requester != null ? requester.getName() : "Operacional")
                .department("Operacional")
                .justification("Falta de peça para executar a Ordem de Serviço " + osLabel)
                .estimatedTotal(estimatedTotal)
                .urgency(entity.getPriority() == FleetWorkOrder.WorkOrderPriority.URGENT ? "URGENT" : "NORMAL")
                .requiredDate(LocalDateTime.now().plusDays(3))
                .requestDate(LocalDateTime.now())
                .requesterId(requester != null ? requester.getId() : null)
                .items(requestItems)
                .build();

        PurchaseRequestDTO created = purchaseRequestService.createPurchaseRequest(dto);

        // Registra no histórico da O.S.
        addHistory(workOrderId, "NOTE",
                "Solicitação de compra enviada ao almoxarifado (" + created.getRequestNumber() + ").",
                requester != null ? requester.getName() : "Operacional", null, null);

        return created;
    }

    // ── Ranking de veículos ───────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<VehicleMaintenanceRankingDTO> getVehicleRanking() {
        List<FleetWorkOrder> orders = repository.findAll();
        java.util.Map<UUID, List<FleetWorkOrder>> byVehicle = orders.stream()
                .filter(o -> o.getVehicle() != null && o.getVehicle().getId() != null)
                .collect(Collectors.groupingBy(o -> o.getVehicle().getId()));

        List<VehicleMaintenanceRankingDTO> result = new ArrayList<>();

        for (java.util.Map.Entry<UUID, List<FleetWorkOrder>> entry : byVehicle.entrySet()) {
            List<FleetWorkOrder> vehicleOrders = entry.getValue();
            FleetWorkOrder first = vehicleOrders.get(0);
            Vehicle v = first.getVehicle();

            UUID vehicleId = v.getId();
            String plate = v.getPlate();
            String model = v.getModel();

            long totalOrders = vehicleOrders.size();
            long completedOrders = vehicleOrders.stream()
                    .filter(o -> o.getStatus() == FleetWorkOrder.WorkOrderStatus.COMPLETED)
                    .count();
            long cancelledOrders = vehicleOrders.stream()
                    .filter(o -> o.getStatus() == FleetWorkOrder.WorkOrderStatus.CANCELLED)
                    .count();

            BigDecimal totalCost = vehicleOrders.stream()
                    .map(o -> o.getTotalCost() != null ? o.getTotalCost() : BigDecimal.ZERO)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            long downtimeHours = vehicleOrders.stream()
                    .mapToLong(o -> {
                        Long dh = o.getDowntimeHours();
                        return dh != null ? dh : 0L;
                    })
                    .sum();

            double completionRate = totalOrders > 0
                    ? BigDecimal.valueOf(completedOrders * 100.0 / totalOrders)
                        .setScale(1, RoundingMode.HALF_UP).doubleValue()
                    : 0.0;

            // Recomendação baseada em custo e frequência
            String recommendation;
            if (totalOrders >= 10 || totalCost.compareTo(BigDecimal.valueOf(50_000)) > 0) {
                recommendation = "RETIRE";
            } else if (totalOrders >= 5 || totalCost.compareTo(BigDecimal.valueOf(20_000)) > 0) {
                recommendation = "REVIEW";
            } else {
                recommendation = "KEEP";
            }

            result.add(VehicleMaintenanceRankingDTO.builder()
                    .vehicleId(vehicleId)
                    .vehiclePlate(plate)
                    .vehicleModel(model)
                    .totalOrders(totalOrders)
                    .completedOrders(completedOrders)
                    .cancelledOrders(cancelledOrders)
                    .totalCost(totalCost)
                    .totalDowntimeHours(downtimeHours)
                    .completionRate(completionRate)
                    .recommendation(recommendation)
                    .build());
        }

        result.sort((a, b) -> {
            int cmp = Long.compare(b.getTotalOrders(), a.getTotalOrders());
            if (cmp != 0) return cmp;
            return b.getTotalCost().compareTo(a.getTotalCost());
        });

        return result;
    }

    // ── Exclusão (soft-delete — RN10) ────────────────────────────────────────

    @Transactional
    public void delete(UUID id) {
        FleetWorkOrder entity = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("FleetWorkOrder not found: " + id));
        tenantSecurityValidator.validateResourceTenant(entity.getCompanyId());

        // RN10: OS Concluída não pode ser excluída — use Cancelar
        if (entity.getStatus() == FleetWorkOrder.WorkOrderStatus.COMPLETED) {
            throw new IllegalStateException(
                    "Ordem de Serviço concluída não pode ser excluída. Utilize a opção Cancelar se necessário.");
        }

        // Soft-delete: mantém o registro com timestamp de inativação
        entity.setDeletedAt(LocalDateTime.now());
        repository.save(entity);

        addHistory(id, "DELETED", "OS inativada (soft-delete).", null, null, null);
    }

    @Transactional
    public Map<String, Object> bulkDelete(List<UUID> ids) {
        if (ids == null || ids.isEmpty()) {
            return Map.of("successCount", 0, "skippedCount", 0, "skippedReasons", List.of());
        }
        int successCount = 0;
        int skippedCount = 0;
        List<String> skippedReasons = new ArrayList<>();

        for (UUID id : ids) {
            try {
                delete(id);
                successCount++;
            } catch (IllegalStateException e) {
                skippedCount++;
                skippedReasons.add("OS " + id + ": " + e.getMessage());
            } catch (Exception e) {
                skippedCount++;
                skippedReasons.add("OS " + id + ": Erro ao excluir.");
            }
        }
        Map<String, Object> res = new HashMap<>();
        res.put("successCount", successCount);
        res.put("skippedCount", skippedCount);
        res.put("skippedReasons", skippedReasons);
        return res;
    }

    @Transactional
    public Map<String, Object> bulkCancel(List<UUID> ids, String reason) {
        if (ids == null || ids.isEmpty()) {
            return Map.of("successCount", 0, "skippedCount", 0);
        }
        int successCount = 0;
        int skippedCount = 0;

        for (UUID id : ids) {
            try {
                updateStatus(id, FleetWorkOrder.WorkOrderStatus.CANCELLED);
                addHistory(id, "CANCELLED", "OS cancelada: " + (reason != null && !reason.isBlank() ? reason : "Cancelamento"), null, null, null);
                successCount++;
            } catch (Exception e) {
                skippedCount++;
            }
        }
        Map<String, Object> res = new HashMap<>();
        res.put("successCount", successCount);
        res.put("skippedCount", skippedCount);
        return res;
    }

    /**
     * Duplica uma OS existente gerando novo número de OS e status OPEN.
     * Copia todos os campos relevantes exceto datas de conclusão e assinaturas.
     */
    @Transactional
    public FleetWorkOrderDTO duplicate(UUID sourceId) {
        FleetWorkOrder source = repository.findById(sourceId)
                .orElseThrow(() -> new ResourceNotFoundException("FleetWorkOrder not found: " + sourceId));

        String newOsNumber = generateOsNumber();

        FleetWorkOrder copy = FleetWorkOrder.builder()
                .osNumber(newOsNumber)
                .vehicle(source.getVehicle())
                .plan(source.getPlan())
                .maintenanceType(source.getMaintenanceType() != null ? source.getMaintenanceType() : FleetWorkOrder.MaintenanceType.CORRETIVA)
                .status(FleetWorkOrder.WorkOrderStatus.OPEN)
                .priority(source.getPriority() != null ? source.getPriority() : FleetWorkOrder.WorkOrderPriority.MEDIUM)
                .mechanicId(source.getMechanicId())
                .mechanicName(source.getMechanicName())
                .laborType(source.getLaborType())
                .plannedDate(java.time.LocalDate.now())
                .workPost(source.getWorkPost())
                .garage(source.getGarage())
                .clientId(source.getClientId())
                .sectorId(source.getSectorId())
                .requesterId(source.getRequesterId())
                .responsibleId(source.getResponsibleId())
                .supervisorId(source.getSupervisorId())
                .aggregateInfo(source.getAggregateInfo())
                .anomaliesDescription(source.getAnomaliesDescription())
                .otherDescription(source.getOtherDescription())
                .stopReason(source.getStopReason())
                .reserveCovered(source.getReserveCovered() != null ? source.getReserveCovered() : false)
                .reserveVehicleId(source.getReserveVehicleId())
                .reserveResponseMinutes(source.getReserveResponseMinutes())
                .notes("Duplicado da OS " + source.getOsNumber())
                .laborCost(source.getLaborCost() != null ? source.getLaborCost() : BigDecimal.ZERO)
                .partsCost(BigDecimal.ZERO)
                .totalCost(BigDecimal.ZERO)
                .items(new ArrayList<>())
                .checklistItems(new ArrayList<>())
                .photoAttachments(new ArrayList<>())
                .companyId(source.getCompanyId())
                .build();

        // Duplicar itens de serviço / peças
        if (source.getItems() != null && !source.getItems().isEmpty()) {
            for (WorkOrderItem srcItem : source.getItems()) {
                WorkOrderItem newItem = WorkOrderItem.builder()
                        .workOrder(copy)
                        .description(srcItem.getDescription())
                        .type(srcItem.getType())
                        .quantity(srcItem.getQuantity())
                        .unitPrice(srcItem.getUnitPrice())
                        .totalPrice(srcItem.getTotalPrice())
                        .productId(srcItem.getProductId())
                        .code(srcItem.getCode())
                        .requiresApproval(srcItem.getRequiresApproval())
                        .approvalReason(srcItem.getApprovalReason())
                        .approved(false) // Ao duplicar, reseta aprovação para que novo gestor aprove se necessário
                        .approvedBy(null)
                        .approvedAt(null)
                        .provider(srcItem.getProvider())
                        .build();
                copy.getItems().add(newItem);
                if (newItem.getTotalPrice() != null) {
                    copy.setPartsCost(copy.getPartsCost().add(newItem.getTotalPrice()));
                }
            }
        }

        // Custo total = mão de obra + peças
        copy.setTotalCost(copy.getLaborCost().add(copy.getPartsCost()));

        // Duplicar checklist
        if (source.getChecklistItems() != null && !source.getChecklistItems().isEmpty()) {
            for (FleetWorkOrderChecklist srcCheck : source.getChecklistItems()) {
                FleetWorkOrderChecklist newCheck = FleetWorkOrderChecklist.builder()
                        .workOrder(copy)
                        .checklistItem(srcCheck.getChecklistItem())
                        .situacao(FleetWorkOrderChecklist.ChecklistStatus.OK)
                        .observacao(srcCheck.getObservacao())
                        .reparoRealizado(srcCheck.getReparoRealizado())
                        .quantidadePecas(srcCheck.getQuantidadePecas())
                        .valorPeca(srcCheck.getValorPeca())
                        .build();
                copy.getChecklistItems().add(newCheck);
            }
        }

        FleetWorkOrder saved = repository.save(copy);

        addHistory(saved.getId(), "CREATED",
                "OS criada por duplicação da " + source.getOsNumber(), null, null, null);

        return toDTO(saved);
    }

    // ── Helpers privados ──────────────────────────────────────────────────────

    /**
     * Sincroniza o veículo ao concluir a OS: atualiza a quilometragem com o
     * odômetro de saída (apenas se for maior que a atual, evitando retrocedo
     * por lançamento errado) e grava a data da última manutenção.
     */
    private void syncVehicleOnCompletion(FleetWorkOrder entity) {
        Vehicle vehicle = entity.getVehicle();
        if (vehicle == null) return;

        if (entity.getOdometerOut() != null
                && (vehicle.getCurrentMileage() == null
                    || entity.getOdometerOut() > vehicle.getCurrentMileage())) {
            vehicle.setCurrentMileage(entity.getOdometerOut());
        }

        java.time.LocalDate completionDate = entity.getCompletionDate() != null
                ? entity.getCompletionDate().toLocalDate()
                : entity.getExitDate();
        if (completionDate != null) {
            vehicle.setLastMaintenanceDate(completionDate);
        }

        vehicleRepository.save(vehicle);

        // Dar baixa definitiva dos itens e peças reservadas no almoxarifado para esta OS
        materialRequisitionService.completeWorkOrderStockDeduction(entity.getId());

        // Sincronizar controles preventivos (Alinhamento, Óleo de Motor, Polia, Arranque, Alternador)
        fleetComponentControlService.syncFromCompletedWorkOrder(entity);
    }

    /**
     * RN01 — Gera o número sequencial legível da OS, ex: OS-2026-000123.
     */
    private String generateOsNumber() {
        int currentYear = java.time.Year.now().getValue();
        long count = repository.count() + 1;
        String osNumber = String.format("OS-%d-%06d", currentYear, count);
        while (repository.existsByOsNumber(osNumber)) {
            count++;
            osNumber = String.format("OS-%d-%06d", currentYear, count);
        }
        return osNumber;
    }

    private String inferOperationProfile(Vehicle vehicle) {
        return PreventiveModel2Service.inferOperationProfile(vehicle);
    }

    private void updateChecklistItems(FleetWorkOrder entity, List<com.z7design.fleet_manager.dto.FleetWorkOrderChecklistDTO> dtoList) {
        if (dtoList == null) return;

        Map<UUID, com.z7design.fleet_manager.model.FleetWorkOrderChecklist> existingByMasterId = new HashMap<>();
        for (com.z7design.fleet_manager.model.FleetWorkOrderChecklist c : entity.getChecklistItems()) {
            if (c.getChecklistItem() != null && c.getChecklistItem().getId() != null) {
                existingByMasterId.put(c.getChecklistItem().getId(), c);
            }
        }

        Set<UUID> receivedMasterIds = new HashSet<>();

        for (com.z7design.fleet_manager.dto.FleetWorkOrderChecklistDTO cDto : dtoList) {
            if (cDto.getChecklistItemId() == null) continue;
            receivedMasterIds.add(cDto.getChecklistItemId());

            com.z7design.fleet_manager.model.FleetWorkOrderChecklist existing = existingByMasterId.get(cDto.getChecklistItemId());
            if (existing != null) {
                existing.setSituacao(cDto.getSituacao() != null ? cDto.getSituacao() : com.z7design.fleet_manager.model.FleetWorkOrderChecklist.ChecklistStatus.BLANK);
                existing.setObservacao(cDto.getObservacao());
                existing.setReparoRealizado(cDto.getReparoRealizado());
                existing.setQuantidadePecas(cDto.getQuantidadePecas());
                existing.setValorPeca(cDto.getValorPeca());
            } else {
                addChecklistItemToEntity(entity, cDto);
            }
        }

        entity.getChecklistItems().removeIf(c ->
                c.getChecklistItem() != null && !receivedMasterIds.contains(c.getChecklistItem().getId())
        );
    }

    private void updateItems(FleetWorkOrder entity, List<WorkOrderItemDTO> dtoList) {
        if (dtoList == null) return;

        Map<UUID, WorkOrderItem> existingById = new HashMap<>();
        for (WorkOrderItem item : entity.getItems()) {
            if (item.getId() != null) {
                existingById.put(item.getId(), item);
            }
        }

        Set<UUID> keptIds = new HashSet<>();
        BigDecimal totalParts = BigDecimal.ZERO;

        for (WorkOrderItemDTO itemDto : dtoList) {
            WorkOrderItem.ItemType itemType = itemDto.getType() != null
                    ? itemDto.getType()
                    : WorkOrderItem.ItemType.PART;

            BigDecimal qty   = itemDto.getQuantity() != null ? itemDto.getQuantity() : BigDecimal.ONE;
            BigDecimal price = itemDto.getUnitPrice() != null ? itemDto.getUnitPrice() : BigDecimal.ZERO;
            BigDecimal total = price.multiply(qty);

            if (itemType == WorkOrderItem.ItemType.PART) {
                totalParts = totalParts.add(total);
            }

            String itemDesc = (itemDto.getDescription() != null && !itemDto.getDescription().isBlank())
                    ? itemDto.getDescription()
                    : (itemDto.getCode() != null && !itemDto.getCode().isBlank() ? "Item " + itemDto.getCode() : "Item de Manutenção");

            if (itemDto.getId() != null && existingById.containsKey(itemDto.getId())) {
                WorkOrderItem existing = existingById.get(itemDto.getId());
                keptIds.add(existing.getId());
                existing.setDescription(itemDesc);
                existing.setType(itemType);
                existing.setQuantity(qty);
                existing.setUnitPrice(price);
                existing.setTotalPrice(total);
                existing.setProductId(itemDto.getProductId());
                existing.setCode(itemDto.getCode());
                existing.setRequiresApproval(itemDto.getRequiresApproval() != null ? itemDto.getRequiresApproval() : false);
                existing.setApprovalReason(itemDto.getApprovalReason());
                existing.setApproved(itemDto.getApproved() != null ? itemDto.getApproved() : false);
                existing.setApprovedBy(itemDto.getApprovedBy());
                existing.setApprovedAt(itemDto.getApprovedAt());
                existing.setProvider(itemDto.getProvider());
            } else {
                consumeItemStock(itemDto.getProductId(), qty);
                WorkOrderItem newItem = WorkOrderItem.builder()
                        .workOrder(entity)
                        .description(itemDesc)
                        .type(itemType)
                        .quantity(qty)
                        .unitPrice(price)
                        .totalPrice(total)
                        .productId(itemDto.getProductId())
                        .code(itemDto.getCode())
                        .requiresApproval(itemDto.getRequiresApproval() != null ? itemDto.getRequiresApproval() : false)
                        .approvalReason(itemDto.getApprovalReason())
                        .approved(itemDto.getApproved() != null ? itemDto.getApproved() : false)
                        .approvedBy(itemDto.getApprovedBy())
                        .approvedAt(itemDto.getApprovedAt())
                        .provider(itemDto.getProvider())
                        .build();
                entity.getItems().add(newItem);
                if (newItem.getId() != null) {
                    keptIds.add(newItem.getId());
                }
            }
        }

        entity.getItems().removeIf(i -> i.getId() != null && !keptIds.contains(i.getId()));
        entity.setPartsCost(totalParts);
    }

    private void addItemToEntity(FleetWorkOrder workOrder, WorkOrderItemDTO itemDto) {
        WorkOrderItem.ItemType itemType = itemDto.getType() != null
                ? itemDto.getType()
                : WorkOrderItem.ItemType.PART;

        BigDecimal qty   = itemDto.getQuantity() != null ? itemDto.getQuantity() : BigDecimal.ONE;
        BigDecimal price = itemDto.getUnitPrice() != null ? itemDto.getUnitPrice() : BigDecimal.ZERO;
        BigDecimal total = price.multiply(qty);

        String itemDesc = (itemDto.getDescription() != null && !itemDto.getDescription().isBlank())
                ? itemDto.getDescription()
                : (itemDto.getCode() != null && !itemDto.getCode().isBlank() ? "Item " + itemDto.getCode() : "Item de Manutenção");

        consumeItemStock(itemDto.getProductId(), qty);

        WorkOrderItem item = WorkOrderItem.builder()
                .workOrder(workOrder)
                .description(itemDesc)
                .type(itemType)
                .quantity(qty)
                .unitPrice(price)
                .totalPrice(total)
                .productId(itemDto.getProductId())
                .code(itemDto.getCode())
                .requiresApproval(itemDto.getRequiresApproval() != null ? itemDto.getRequiresApproval() : false)
                .approvalReason(itemDto.getApprovalReason())
                .approved(itemDto.getApproved() != null ? itemDto.getApproved() : false)
                .approvedBy(itemDto.getApprovedBy())
                .approvedAt(itemDto.getApprovedAt())
                .provider(itemDto.getProvider())
                .build();

        workOrder.getItems().add(item);
        workOrder.setPartsCost(workOrder.getPartsCost().add(total));
    }

    /**
     * Realiza a baixa de estoque tanto para itens do Almoxarifado (StockItem - tabela principal)
     * quanto para produtos legado (Product), evitando erros de "produto não encontrado".
     */
    private void consumeItemStock(UUID itemId, BigDecimal quantity) {
        if (itemId == null || quantity == null || quantity.compareTo(BigDecimal.ZERO) <= 0) return;

        // 1. Tenta encontrar no Almoxarifado (StockItem)
        try {
            var stockItemOpt = stockItemRepository.findById(itemId);
            if (stockItemOpt.isPresent()) {
                var stockItem = stockItemOpt.get();
                int currentQty = stockItem.getCurrentQuantity() != null ? stockItem.getCurrentQuantity() : 0;
                int deduct = quantity.intValue();
                stockItem.setCurrentQuantity(currentQty - deduct);
                stockItemRepository.save(stockItem);
                return;
            }
        } catch (Exception e) {
            org.slf4j.LoggerFactory.getLogger(FleetWorkOrderService.class)
                    .warn("Não foi possível atualizar saldo no Almoxarifado para item {}: {}", itemId, e.getMessage());
        }

        // 2. Fallback para tabela de produtos legado (Product)
        try {
            productService.consumeStock(itemId, quantity);
        } catch (Exception e) {
            org.slf4j.LoggerFactory.getLogger(FleetWorkOrderService.class)
                    .warn("Item/Produto {} não encontrado para baixa de estoque: {}", itemId, e.getMessage());
        }
    }

    private FleetWorkOrderHistory addHistory(UUID workOrderId, String actionType,
            String description, String performedBy, String oldValue, String newValue) {
        FleetWorkOrderHistory h = FleetWorkOrderHistory.builder()
                .workOrderId(workOrderId)
                .actionType(actionType)
                .description(description)
                .performedBy(performedBy)
                .oldValue(oldValue)
                .newValue(newValue)
                .build();
        return historyRepository.save(h);
    }

    private BigDecimal nullSafe(BigDecimal v) {
        return v != null ? v : BigDecimal.ZERO;
    }
}
