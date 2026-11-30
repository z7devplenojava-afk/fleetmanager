package com.z7design.fleet_manager.service;

import com.z7design.fleet_manager.dto.FleetInspectionControlDTO;
import com.z7design.fleet_manager.exception.ResourceNotFoundException;
import com.z7design.fleet_manager.model.FleetInspectionControl;
import com.z7design.fleet_manager.model.Vehicle;
import com.z7design.fleet_manager.repository.FleetInspectionControlRepository;
import com.z7design.fleet_manager.repository.VehicleRepository;
import com.z7design.fleet_manager.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional
public class FleetInspectionControlService {

    private final FleetInspectionControlRepository repository;
    private final VehicleRepository vehicleRepository;

    @Transactional(readOnly = true)
    public Page<FleetInspectionControlDTO> list(String category, String clientName, String overallStatus, String searchTerm, Pageable pageable) {
        UUID companyId = TenantContext.get();
        Page<FleetInspectionControl> page = repository.findByFilters(
                companyId,
                (category != null && !category.isBlank()) ? category : null,
                (clientName != null && !clientName.isBlank()) ? clientName : null,
                (overallStatus != null && !overallStatus.isBlank()) ? overallStatus : null,
                (searchTerm != null && !searchTerm.isBlank()) ? searchTerm.trim() : null,
                pageable
        );
        return page.map(FleetInspectionControlDTO::fromEntity);
    }

    @Transactional(readOnly = true)
    public FleetInspectionControlDTO getById(UUID id) {
        UUID companyId = TenantContext.get();
        FleetInspectionControl control = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Registro de inspeção não encontrado com ID: " + id));

        if (companyId != null && control.getCompanyId() != null && !companyId.equals(control.getCompanyId())) {
            throw new ResourceNotFoundException("Registro de inspeção não encontrado com ID: " + id);
        }
        return FleetInspectionControlDTO.fromEntity(control);
    }

    public FleetInspectionControlDTO create(FleetInspectionControlDTO dto) {
        UUID companyId = TenantContext.get();
        if (companyId == null && dto.getCompanyId() != null) {
            companyId = dto.getCompanyId();
        }

        FleetInspectionControl control = new FleetInspectionControl();
        control.setCompanyId(companyId);
        updateEntityFromDTO(control, dto);

        // Se houver veículo cadastrado com a placa, associar e obter KM atual se não informado
        if (control.getPlate() != null) {
            String cleanPlate = control.getPlate().trim().toUpperCase().replace("-", "");
            control.setPlate(control.getPlate().trim().toUpperCase());
            Optional<Vehicle> vOpt = vehicleRepository.findByPlate(control.getPlate());
            if (vOpt.isEmpty()) {
                vOpt = vehicleRepository.findByPlate(cleanPlate);
            }
            if (vOpt.isPresent()) {
                Vehicle v = vOpt.get();
                control.setVehicleId(v.getId());
                if (control.getCurrentKm() == null && v.getCurrentMileage() != null) {
                    control.setCurrentKm(v.getCurrentMileage());
                }
                if (control.getVehicleEquipment() == null && v.getVehicleType() != null) {
                    control.setVehicleEquipment(v.getVehicleType().name());
                }
            }
        }

        control.calculateStatuses();
        FleetInspectionControl saved = repository.save(control);
        log.info("Novo controle de inspeção criado (ID={}, placa={}, categoria={})", saved.getId(), saved.getPlate(), saved.getCategory());
        return FleetInspectionControlDTO.fromEntity(saved);
    }

    public FleetInspectionControlDTO update(UUID id, FleetInspectionControlDTO dto) {
        UUID companyId = TenantContext.get();
        FleetInspectionControl control = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Registro de inspeção não encontrado com ID: " + id));

        if (companyId != null && control.getCompanyId() != null && !companyId.equals(control.getCompanyId())) {
            throw new ResourceNotFoundException("Registro de inspeção não encontrado com ID: " + id);
        }

        updateEntityFromDTO(control, dto);
        control.calculateStatuses();
        FleetInspectionControl saved = repository.save(control);
        log.info("Controle de inspeção atualizado (ID={}, placa={})", saved.getId(), saved.getPlate());
        return FleetInspectionControlDTO.fromEntity(saved);
    }

    public void delete(UUID id) {
        UUID companyId = TenantContext.get();
        FleetInspectionControl control = repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Registro de inspeção não encontrado com ID: " + id));

        if (companyId != null && control.getCompanyId() != null && !companyId.equals(control.getCompanyId())) {
            throw new ResourceNotFoundException("Registro de inspeção não encontrado com ID: " + id);
        }

        repository.delete(control);
        log.info("Controle de inspeção excluído (ID={})", id);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getSummary(String category) {
        UUID companyId = TenantContext.get();
        String cat = (category != null && !category.isBlank()) ? category : null;

        long total = repository.countTotal(companyId, cat);
        long ok = repository.countByStatus(companyId, cat, "OK");
        long atencao = repository.countByStatus(companyId, cat, "ATENCAO");
        long vencidos = repository.countByStatus(companyId, cat, "VENCIDO");

        Map<String, Object> summary = new HashMap<>();
        summary.put("total", total);
        summary.put("ok", ok);
        summary.put("atencao", atencao);
        summary.put("vencidos", vencidos);
        return summary;
    }

    @Transactional(readOnly = true)
    public List<String> getDistinctClients() {
        UUID companyId = TenantContext.get();
        return repository.findDistinctClientNames(companyId);
    }

    @Transactional(readOnly = true)
    public List<String> getDistinctCategories() {
        UUID companyId = TenantContext.get();
        return repository.findDistinctCategories(companyId);
    }

    /**
     * Sincroniza a quilometragem atual dos veículos do tenant nos controles de inspeção
     */
    public int syncWithVehicles() {
        UUID companyId = TenantContext.get();
        List<FleetInspectionControl> controls = repository.findByCompanyId(companyId);
        int updatedCount = 0;

        for (FleetInspectionControl control : controls) {
            if (control.getPlate() == null) continue;
            String plate = control.getPlate().trim().toUpperCase();
            Optional<Vehicle> vOpt = vehicleRepository.findByPlate(plate);
            if (vOpt.isEmpty()) {
                vOpt = vehicleRepository.findByPlate(plate.replace("-", ""));
            }
            if (vOpt.isPresent()) {
                Vehicle v = vOpt.get();
                if (v.getCurrentMileage() != null && !v.getCurrentMileage().equals(control.getCurrentKm())) {
                    control.setCurrentKm(v.getCurrentMileage());
                    control.calculateStatuses();
                    updatedCount++;
                }
            }
        }

        if (updatedCount > 0) {
            repository.saveAll(controls);
            log.info("Sincronizados {} registros de controle de inspeção com a frota ativa", updatedCount);
        }
        return updatedCount;
    }

    /**
     * Atualização automática disparada ao concluir ou atualizar uma OS preventiva
     */
    public void recordCompletedInspection(String plate, String category, LocalDate inspectionDate, Integer inspectionKm, UUID workOrderId) {
        if (plate == null || plate.isBlank()) return;
        UUID companyId = TenantContext.get();

        String normCategory = (category != null && !category.isBlank()) ? category : "REVISAO_OLEO_FILTROS";
        Optional<FleetInspectionControl> opt = repository.findFirstByPlateAndCategoryAndCompanyId(plate.trim().toUpperCase(), normCategory, companyId);

        FleetInspectionControl control = opt.orElseGet(() -> {
            FleetInspectionControl c = new FleetInspectionControl();
            c.setCompanyId(companyId);
            c.setPlate(plate.trim().toUpperCase());
            c.setCategory(normCategory);
            return c;
        });

        control.setLastInspectionDate(inspectionDate != null ? inspectionDate : LocalDate.now());
        if (control.getIntervalDays() != null && control.getIntervalDays() > 0) {
            control.setNextInspectionDate(control.getLastInspectionDate().plusDays(control.getIntervalDays()));
        }

        if (inspectionKm != null && inspectionKm > 0) {
            control.setLastInspectionKm(inspectionKm);
            control.setCurrentKm(inspectionKm);
            int interval = control.getIntervalKm() != null ? control.getIntervalKm() : 20000;
            control.setNextInspectionKm(inspectionKm + interval);
        }

        if (workOrderId != null) {
            control.setLastWorkOrderId(workOrderId);
        }

        control.calculateStatuses();
        repository.save(control);
        log.info("Inspeção gravada automaticamente a partir de O.S. (placa={}, cat={}, km={})", plate, normCategory, inspectionKm);
    }

    /**
     * Importação em lote dos dados de uma planilha/aba
     */
    public int importBatch(List<FleetInspectionControlDTO> dtos) {
        UUID companyId = TenantContext.get();
        if (dtos == null || dtos.isEmpty()) return 0;

        int savedCount = 0;
        for (FleetInspectionControlDTO dto : dtos) {
            if (dto.getPlate() == null || dto.getPlate().isBlank()) continue;

            String plate = dto.getPlate().trim().toUpperCase();
            String category = (dto.getCategory() != null && !dto.getCategory().isBlank()) ? dto.getCategory() : "REVISAO_OLEO_FILTROS";

            Optional<FleetInspectionControl> existingOpt = repository.findFirstByPlateAndCategoryAndCompanyId(plate, category, companyId);
            FleetInspectionControl control = existingOpt.orElse(new FleetInspectionControl());

            control.setCompanyId(companyId);
            updateEntityFromDTO(control, dto);
            control.setPlate(plate);
            control.setCategory(category);

            // Associar veículo se existir
            Optional<Vehicle> vOpt = vehicleRepository.findByPlate(plate);
            if (vOpt.isEmpty()) {
                vOpt = vehicleRepository.findByPlate(plate.replace("-", ""));
            }
            if (vOpt.isPresent()) {
                control.setVehicleId(vOpt.get().getId());
                if (control.getCurrentKm() == null && vOpt.get().getCurrentMileage() != null) {
                    control.setCurrentKm(vOpt.get().getCurrentMileage());
                }
            }

            control.calculateStatuses();
            repository.save(control);
            savedCount++;
        }

        log.info("Importados com sucesso {} registros de controle de inspeção para o tenant {}", savedCount, companyId);
        return savedCount;
    }

    private void updateEntityFromDTO(FleetInspectionControl entity, FleetInspectionControlDTO dto) {
        if (dto.getPlate() != null) entity.setPlate(dto.getPlate().trim().toUpperCase());
        if (dto.getVehicleEquipment() != null) entity.setVehicleEquipment(dto.getVehicleEquipment());
        if (dto.getCategory() != null) entity.setCategory(dto.getCategory());
        if (dto.getClientId() != null) entity.setClientId(dto.getClientId());
        if (dto.getClientName() != null) entity.setClientName(dto.getClientName());
        if (dto.getLocationCity() != null) entity.setLocationCity(dto.getLocationCity());
        if (dto.getContractId() != null) entity.setContractId(dto.getContractId());
        if (dto.getContractInfo() != null) entity.setContractInfo(dto.getContractInfo());
        if (dto.getIsAggregated() != null) entity.setIsAggregated(dto.getIsAggregated());
        if (dto.getAggregatedOwner() != null) entity.setAggregatedOwner(dto.getAggregatedOwner());
        if (dto.getLaborType() != null) entity.setLaborType(dto.getLaborType());
        if (dto.getLastInspectionDate() != null) entity.setLastInspectionDate(dto.getLastInspectionDate());
        if (dto.getNextInspectionDate() != null) entity.setNextInspectionDate(dto.getNextInspectionDate());
        if (dto.getIntervalDays() != null) entity.setIntervalDays(dto.getIntervalDays());
        if (dto.getLastInspectionKm() != null) entity.setLastInspectionKm(dto.getLastInspectionKm());
        if (dto.getCurrentKm() != null) entity.setCurrentKm(dto.getCurrentKm());
        if (dto.getNextInspectionKm() != null) entity.setNextInspectionKm(dto.getNextInspectionKm());
        if (dto.getIntervalKm() != null) entity.setIntervalKm(dto.getIntervalKm());
        if (dto.getSituationNotes() != null) entity.setSituationNotes(dto.getSituationNotes());
        if (dto.getActive() != null) entity.setActive(dto.getActive());
    }
}
