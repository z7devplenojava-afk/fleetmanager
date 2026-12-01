package com.z7design.fleet_manager.service;

import com.z7design.fleet_manager.dto.FuelNfeImportRequestDTO;
import com.z7design.fleet_manager.dto.FuelPumpDTO;
import com.z7design.fleet_manager.dto.FuelTankDTO;
import com.z7design.fleet_manager.dto.MovePumpRequestDTO;
import com.z7design.fleet_manager.dto.MoveTankRequestDTO;
import com.z7design.fleet_manager.model.*;
import com.z7design.fleet_manager.model.enums.ExpenseStatus;
import com.z7design.fleet_manager.model.enums.ExpenseType;
import com.z7design.fleet_manager.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class FuelPumpService {

    private final FuelTankRepository fuelTankRepository;
    private final FuelPumpRepository fuelPumpRepository;
    private final FuelDeliveryRepository fuelDeliveryRepository;
    private final FuelPumpReadingRepository fuelPumpReadingRepository;
    private final FuelTankAlertService fuelTankAlertService;
    private final FuelTankAlertLogRepository fuelTankAlertLogRepository;
    private final GarageRepository garageRepository;
    private final InvoiceRepository invoiceRepository;
    private final InvoiceService invoiceService;
    private final SupplierRepository supplierRepository;

    // --- Tank Management ---

    @Transactional(readOnly = true)
    public List<FuelTank> getTanks(UUID companyId) {
        return fuelTankRepository.findByCompanyId(companyId);
    }

    public FuelTank saveTank(FuelTank tank, UUID companyId) {
        tank.setCompanyId(companyId);
        if (tank.getCurrentLevel() == null) {
            tank.setCurrentLevel(BigDecimal.ZERO);
        }
        return fuelTankRepository.save(tank);
    }

    @Transactional
    public FuelTank updateTank(UUID id, FuelTankDTO dto, UUID companyId) {
        FuelTank tank = fuelTankRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Tanque não encontrado"));
        if (dto.getName() != null && !dto.getName().isBlank()) tank.setName(dto.getName());
        if (dto.getCapacity() != null) tank.setCapacity(dto.getCapacity());
        if (dto.getCurrentLevel() != null) tank.setCurrentLevel(dto.getCurrentLevel());
        if (dto.getFuelType() != null) tank.setFuelType(dto.getFuelType());
        if (dto.getGarageId() != null) {
            Garage garage = garageRepository.findById(dto.getGarageId()).orElse(null);
            tank.setGarage(garage);
        }
        return fuelTankRepository.save(tank);
    }

    @Transactional
    public void deleteTank(UUID id, UUID companyId) {
        FuelTank tank = fuelTankRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Tanque não encontrado"));
        List<FuelPump> linkedPumps = fuelPumpRepository.findByFuelTankId(id);
        if (linkedPumps != null && !linkedPumps.isEmpty()) {
            throw new RuntimeException("Não é possível excluir o tanque pois existem " + linkedPumps.size()
                    + " bomba(s) vinculada(s) a ele. Remova ou transfira as bombas primeiro.");
        }
        fuelTankRepository.delete(tank);
    }

    @Transactional
    public FuelTank moveTank(UUID id, MoveTankRequestDTO request, UUID companyId) {
        FuelTank tank = fuelTankRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Tanque não encontrado"));
        Garage targetGarage = garageRepository.findById(request.getTargetGarageId())
                .orElseThrow(() -> new RuntimeException("Garagem de destino não encontrada"));

        tank.setGarage(targetGarage);
        FuelTank savedTank = fuelTankRepository.save(tank);

        if (Boolean.TRUE.equals(request.getMoveLinkedPumps())) {
            List<FuelPump> pumps = fuelPumpRepository.findByFuelTankId(id);
            if (pumps != null) {
                for (FuelPump pump : pumps) {
                    pump.setGarage(targetGarage);
                    fuelPumpRepository.save(pump);
                }
            }
        }
        log.info("Tanque '{}' ({}) movido para a garagem '{}'", savedTank.getName(), id, targetGarage.getName());
        return savedTank;
    }

    // --- Pump Management ---

    @Transactional(readOnly = true)
    public List<FuelPump> getPumps(UUID companyId) {
        return fuelPumpRepository.findByCompanyId(companyId);
    }

    public FuelPump savePump(FuelPump pump, UUID companyId) {
        pump.setCompanyId(companyId);
        if (pump.getLastMeterReading() == null) {
            pump.setLastMeterReading(BigDecimal.ZERO);
        }
        return fuelPumpRepository.save(pump);
    }

    @Transactional
    public FuelPump updatePump(UUID id, FuelPumpDTO dto, UUID companyId) {
        FuelPump pump = fuelPumpRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Bomba não encontrada"));
        if (dto.getName() != null && !dto.getName().isBlank()) pump.setName(dto.getName());
        if (dto.getLastMeterReading() != null) pump.setLastMeterReading(dto.getLastMeterReading());
        if (dto.getFuelTankId() != null) {
            FuelTank tank = fuelTankRepository.findById(dto.getFuelTankId()).orElse(null);
            if (tank != null) pump.setFuelTank(tank);
        }
        if (dto.getGarageId() != null) {
            Garage garage = garageRepository.findById(dto.getGarageId()).orElse(null);
            pump.setGarage(garage);
        }
        return fuelPumpRepository.save(pump);
    }

    @Transactional
    public void deletePump(UUID id, UUID companyId) {
        FuelPump pump = fuelPumpRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Bomba não encontrada"));
        fuelPumpRepository.delete(pump);
    }

    @Transactional
    public FuelPump movePump(UUID id, MovePumpRequestDTO request, UUID companyId) {
        FuelPump pump = fuelPumpRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Bomba não encontrada"));
        Garage targetGarage = garageRepository.findById(request.getTargetGarageId())
                .orElseThrow(() -> new RuntimeException("Garagem de destino não encontrada"));

        pump.setGarage(targetGarage);
        if (request.getTargetFuelTankId() != null) {
            FuelTank newTank = fuelTankRepository.findById(request.getTargetFuelTankId()).orElse(null);
            if (newTank != null) {
                pump.setFuelTank(newTank);
            }
        }
        log.info("Bomba '{}' ({}) movida para a garagem '{}'", pump.getName(), id, targetGarage.getName());
        return fuelPumpRepository.save(pump);
    }

    // --- Deliveries (Input) ---

    @Transactional(readOnly = true)
    public List<FuelDelivery> getDeliveries(UUID companyId) {
        return fuelDeliveryRepository.findByCompanyId(companyId);
    }

    @Transactional
    public FuelDelivery recordDelivery(FuelDelivery delivery, UUID companyId) {
        delivery.setCompanyId(companyId);

        // Update Tank Level
        FuelTank tank = fuelTankRepository.findById(delivery.getFuelTank().getId())
                .orElseThrow(() -> new RuntimeException("Tanque não encontrado"));

        tank.setCurrentLevel(tank.getCurrentLevel().add(delivery.getLiters()));
        fuelTankRepository.save(tank);

        // Notificar reabastecimento para resetar patamares de alerta se nível subiu
        fuelTankAlertService.onTankRefill(tank);

        return fuelDeliveryRepository.save(delivery);
    }

    /**
     * Importa Nota Fiscal de Abastecimento Interno (DANFE/XML), soma a quantidade ao nível do(s) tanque(s) selecionado(s)
     * e cria automaticamente o lançamento correspondente no Contas a Pagar com linha digitável/código de barras.
     */
    @Transactional
    public Map<String, Object> importFuelNfe(FuelNfeImportRequestDTO request, UUID companyId) {
        if (request == null) {
            throw new IllegalArgumentException("Dados da NF não fornecidos.");
        }
        if (request.getAllocations() == null || request.getAllocations().isEmpty()) {
            throw new IllegalArgumentException("Selecione pelo menos um tanque de destino para alocar o combustível.");
        }

        BigDecimal totalLitersProcessed = BigDecimal.ZERO;
        List<FuelDelivery> savedDeliveries = new ArrayList<>();

        LocalDate deliveryDate = request.getDeliveryDate() != null ? request.getDeliveryDate()
                : (request.getIssueDate() != null ? request.getIssueDate() : LocalDate.now());

        for (FuelNfeImportRequestDTO.TankAllocationDTO alloc : request.getAllocations()) {
            if (alloc.getFuelTankId() == null || alloc.getLiters() == null || alloc.getLiters().compareTo(BigDecimal.ZERO) <= 0) {
                continue;
            }
            FuelTank tank = fuelTankRepository.findById(alloc.getFuelTankId())
                    .orElseThrow(() -> new RuntimeException("Tanque não encontrado: " + alloc.getFuelTankId()));

            BigDecimal current = tank.getCurrentLevel() != null ? tank.getCurrentLevel() : BigDecimal.ZERO;
            tank.setCurrentLevel(current.add(alloc.getLiters()));
            fuelTankRepository.save(tank);

            fuelTankAlertService.onTankRefill(tank);

            BigDecimal unitPrice = alloc.getPricePerLiter() != null ? alloc.getPricePerLiter() : request.getPricePerLiter();
            BigDecimal totalAllocPrice = alloc.getTotalPrice() != null ? alloc.getTotalPrice()
                    : (unitPrice != null ? unitPrice.multiply(alloc.getLiters()) : BigDecimal.ZERO);

            String deliveryInvNum = request.getInvoiceNumber() != null && !request.getInvoiceNumber().isBlank()
                    ? truncate(request.getInvoiceNumber().trim(), 255)
                    : "S/N";
            String deliverySupplier = request.getSupplierName() != null && !request.getSupplierName().isBlank()
                    ? truncate(request.getSupplierName().trim(), 255)
                    : "Fornecedor de Combustível";

            FuelDelivery delivery = FuelDelivery.builder()
                    .deliveryDate(deliveryDate)
                    .invoiceNumber(deliveryInvNum)
                    .supplier(deliverySupplier)
                    .liters(alloc.getLiters())
                    .pricePerLiter(unitPrice != null ? unitPrice : BigDecimal.ZERO)
                    .totalPrice(totalAllocPrice)
                    .fuelTank(tank)
                    .companyId(companyId)
                    .build();

            savedDeliveries.add(fuelDeliveryRepository.save(delivery));
            totalLitersProcessed = totalLitersProcessed.add(alloc.getLiters());
        }

        // Localizar ou registrar Fornecedor (prioriza empresa atual, evita qualquer colisão de CNPJ único)
        Supplier supplier = null;
        String trimmedSupplierName = request.getSupplierName() != null && !request.getSupplierName().isBlank()
                ? truncate(request.getSupplierName().trim(), 255)
                : null;
        String trimmedCnpj = request.getSupplierCnpj() != null && !request.getSupplierCnpj().isBlank()
                ? truncate(request.getSupplierCnpj().trim(), 20)
                : null;
        String trimmedAddress = request.getSupplierAddress() != null && !request.getSupplierAddress().isBlank()
                ? truncate(request.getSupplierAddress().trim(), 255)
                : null;

        if (trimmedCnpj != null) {
            String rawCnpj = trimmedCnpj.replaceAll("[^0-9]", "");
            if (!rawCnpj.isBlank()) {
                supplier = supplierRepository.findByCleanCnpjNativeScoped(rawCnpj, companyId)
                        .or(() -> companyId != null ? supplierRepository.findFirstByCompanyIdAndCnpj(companyId, trimmedCnpj) : Optional.empty())
                        .or(() -> supplierRepository.findByCleanCnpjGlobalNative(rawCnpj))
                        .or(() -> supplierRepository.findByCnpj(trimmedCnpj))
                        .orElse(null);
            } else {
                supplier = supplierRepository.findByCnpj(trimmedCnpj).orElse(null);
            }

            if (supplier == null && trimmedSupplierName != null) {
                supplier = supplierRepository.findFirstByNameIgnoreCase(trimmedSupplierName).orElse(null);
            }

            if (supplier == null && trimmedSupplierName != null) {
                Supplier newSupplier = new Supplier();
                newSupplier.setName(trimmedSupplierName);
                newSupplier.setTradeName(trimmedSupplierName);
                newSupplier.setCnpj(trimmedCnpj);
                newSupplier.setAddress(trimmedAddress);
                newSupplier.setCompanyId(companyId);
                supplier = supplierRepository.save(newSupplier);
            }
        } else if (trimmedSupplierName != null) {
            supplier = supplierRepository.findFirstByNameIgnoreCase(trimmedSupplierName).orElse(null);
        }

        // Gerar Título no Contas a Pagar (Invoice)
        Invoice createdInvoice = null;
        BigDecimal invoiceAmount = request.getTotalInvoiceAmount() != null && request.getTotalInvoiceAmount().compareTo(BigDecimal.ZERO) > 0
                ? request.getTotalInvoiceAmount()
                : savedDeliveries.stream().map(FuelDelivery::getTotalPrice).reduce(BigDecimal.ZERO, BigDecimal::add);

        if (invoiceAmount != null && invoiceAmount.compareTo(BigDecimal.ZERO) > 0) {
            String baseInvNum = request.getInvoiceNumber() != null && !request.getInvoiceNumber().isBlank()
                    ? request.getInvoiceNumber().trim()
                    : "COMB-" + System.currentTimeMillis();

            // Garantir número único GLOBALMENTE (invoices.invoice_number possui UNIQUE global) e dentro de 50 caracteres
            String uniqueInvNumber = truncate(baseInvNum, 50);
            int attempt = 1;
            while (invoiceRepository.existsByInvoiceNumberGlobalNative(uniqueInvNumber)) {
                String suffix = "-" + (attempt == 1 ? "NF" : "NF" + attempt) + "-" + UUID.randomUUID().toString().substring(0, 4).toUpperCase();
                int maxBaseLen = Math.max(1, 50 - suffix.length());
                uniqueInvNumber = truncate(baseInvNum, maxBaseLen) + suffix;
                attempt++;
            }

            LocalDate dueDate = request.getDueDate() != null ? request.getDueDate()
                    : (request.getIssueDate() != null ? request.getIssueDate().plusDays(30) : LocalDate.now().plusDays(30));

            String desc = "Combustível - NF " + (request.getInvoiceNumber() != null ? request.getInvoiceNumber().trim() : uniqueInvNumber) +
                    (trimmedSupplierName != null ? " - " + trimmedSupplierName : "");
            desc = truncate(desc.trim(), 500);

            String notes = "Entrada de combustível no tanque próprio via NF-e de Abastecimento Interno." +
                    (request.getAccessKey() != null && !request.getAccessKey().isBlank() ? " Chave: " + request.getAccessKey().trim() : "") +
                    (request.getNotes() != null && !request.getNotes().isBlank() ? " " + request.getNotes().trim() : "");

            Invoice invoice = new Invoice();
            invoice.setCompanyId(companyId);
            invoice.setInvoiceNumber(uniqueInvNumber);
            invoice.setDescription(desc);
            invoice.setAmount(invoiceAmount);
            invoice.setType(ExpenseType.VARIAVEL);
            invoice.setStatus(ExpenseStatus.PENDENTE);
            invoice.setIssueDate(request.getIssueDate() != null ? request.getIssueDate() : LocalDate.now());
            invoice.setDueDate(dueDate);
            invoice.setCategory("Combustível");
            invoice.setNotes(notes);
            invoice.setSupplier(supplier);
            if (trimmedSupplierName != null) {
                invoice.setSupplierName(trimmedSupplierName);
            }
            if (request.getAccessKey() != null && !request.getAccessKey().isBlank()) {
                invoice.setNfeKey(truncate(request.getAccessKey().trim(), 100));
            }
            if (request.getBarcode() != null && !request.getBarcode().isBlank()) {
                String cleanBarcode = request.getBarcode().trim();
                invoice.setBarcode(truncate(cleanBarcode, 255));
                invoice.setLinhaDigitavel(truncate(cleanBarcode, 60));
            }

            // Usa InvoiceService para garantir a unidade padrão obrigatória (invoices.unit_id NOT NULL).
            createdInvoice = invoiceService.save(invoice);
        }

        Map<String, Object> result = new HashMap<>();
        result.put("success", true);
        result.put("totalLiters", totalLitersProcessed);
        result.put("deliveriesCount", savedDeliveries.size());
        result.put("invoiceCreated", createdInvoice != null);
        result.put("invoiceId", createdInvoice != null ? createdInvoice.getId() : null);
        result.put("invoiceNumber", createdInvoice != null ? createdInvoice.getInvoiceNumber() : null);
        result.put("barcode", createdInvoice != null ? createdInvoice.getBarcode() : null);

        return result;
    }

    // --- Readings (Output) ---

    @Transactional(readOnly = true)
    public List<FuelPumpReading> getReadings(UUID companyId) {
        return fuelPumpReadingRepository.findByCompanyId(companyId);
    }

    @Transactional
    public FuelPumpReading recordReading(FuelPumpReading reading, UUID companyId) {
        reading.setCompanyId(companyId);

        FuelPump pump = fuelPumpRepository.findById(reading.getFuelPump().getId())
                .orElseThrow(() -> new RuntimeException("Bomba não encontrada"));

        if (reading.getTotalLiters() == null) {
            reading.setTotalLiters(reading.getFinalValue().subtract(reading.getInitialValue()));
        }

        pump.setLastMeterReading(reading.getFinalValue());
        fuelPumpRepository.save(pump);

        FuelTank tank = pump.getFuelTank();
        tank.setCurrentLevel(tank.getCurrentLevel().subtract(reading.getTotalLiters()));
        fuelTankRepository.save(tank);

        fuelTankAlertService.checkAndTriggerTankAlert(tank);

        return fuelPumpReadingRepository.save(reading);
    }

    /**
     * Deduz combustível do tanque no abastecimento interno e verifica patamar de alerta (5000, 3000, 2000 L).
     */
    @Transactional
    public void deductFromTank(UUID tankId, BigDecimal liters, UUID companyId) {
        if (tankId == null || liters == null || liters.compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }
        FuelTank tank = fuelTankRepository.findById(tankId).orElse(null);
        if (tank == null) {
            return;
        }
        BigDecimal current = tank.getCurrentLevel() != null ? tank.getCurrentLevel() : BigDecimal.ZERO;
        tank.setCurrentLevel(current.subtract(liters));
        fuelTankRepository.save(tank);

        fuelTankAlertService.checkAndTriggerTankAlert(tank);
    }

    @Transactional(readOnly = true)
    public List<FuelTankAlertLog> getTankAlertLogs(UUID companyId, UUID tankId) {
        if (tankId != null) {
            return fuelTankAlertLogRepository.findByFuelTankIdOrderByAlertDateDesc(tankId);
        }
        if (companyId != null) {
            return fuelTankAlertLogRepository.findByCompanyIdOrderByAlertDateDesc(companyId);
        }
        return fuelTankAlertLogRepository.findAll();
    }

    private String truncate(String value, int maxLength) {
        if (value == null) {
            return null;
        }
        return value.length() <= maxLength ? value : value.substring(0, maxLength);
    }
}

