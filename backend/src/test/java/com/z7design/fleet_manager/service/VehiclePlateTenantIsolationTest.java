package com.z7design.fleet_manager.service;

import com.z7design.fleet_manager.dto.VehicleDTO;
import com.z7design.fleet_manager.model.Vehicle;
import com.z7design.fleet_manager.repository.ClientRepository;
import com.z7design.fleet_manager.repository.EmployeeRepository;
import com.z7design.fleet_manager.repository.FleetComponentControlRepository;
import com.z7design.fleet_manager.repository.FleetWorkOrderRepository;
import com.z7design.fleet_manager.repository.FuelRecordRepository;
import com.z7design.fleet_manager.repository.GarageRepository;
import com.z7design.fleet_manager.repository.TripRepository;
import com.z7design.fleet_manager.repository.VehicleRepository;
import com.z7design.fleet_manager.repository.WorkPostRepository;
import com.z7design.fleet_manager.security.TenantSecurityValidator;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.verify;

/**
 * Regressão: a placa era única GLOBALMENTE (constraint vehicles_plate_key),
 * impedindo que duas empresas tivessem veículos com a mesma placa — o que
 * quebrava a importação da WGTURIMOS quando a placa já existia na base (VSS).
 *
 * A unicidade agora é por empresa (company_id + placa normalizada).
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class VehiclePlateTenantIsolationTest {

    @Mock
    private VehicleRepository vehicleRepository;
    @Mock
    private FleetWorkOrderRepository fleetWorkOrderRepository;
    @Mock
    private EmployeeRepository employeeRepository;
    @Mock
    private WorkPostRepository workPostRepository;
    @Mock
    private ClientRepository clientRepository;
    @Mock
    private GarageRepository garageRepository;
    @Mock
    private GarageService garageService;
    @Mock
    private TenantSecurityValidator tenantSecurityValidator;
    @Mock
    private PreventiveModel2Service preventiveModel2Service;
    @Mock
    private FuelRecordRepository fuelRecordRepository;
    @Mock
    private TripRepository tripRepository;
    @Mock
    private FleetComponentControlRepository fleetComponentControlRepository;
    @Mock
    private UserCompanyResolver userCompanyResolver;

    @InjectMocks
    private VehicleService vehicleService;

    private VehicleDTO newVehicleDTO(String plate, UUID companyId) {
        VehicleDTO dto = new VehicleDTO();
        dto.setPlate(plate);
        dto.setModel("M.BENZ/MPOLO IDEALE R");
        dto.setBrand("M.BENZ");
        dto.setYear(2025);
        dto.setStatus(Vehicle.VehicleStatus.ACTIVE);
        dto.setFuelType(Vehicle.FuelType.DIESEL);
        dto.setCapacity(0);
        dto.setCurrentMileage(0);
        dto.setCompanyId(companyId);
        return dto;
    }

    @Test
    @DisplayName("Permite cadastrar a mesma placa em outra empresa (isolamento multi-tenant)")
    void allowsSamePlateInDifferentCompanies() {
        UUID companyA = UUID.randomUUID();
        UUID companyB = UUID.randomUUID();
        VehicleDTO dto = newVehicleDTO("TYH6H46", companyB);

        // A placa existe na empresa A, mas não na empresa B
        when(tenantSecurityValidator.getEffectiveCompanyId(companyB)).thenReturn(companyB);
        when(vehicleRepository.existsActiveByPlateAndCompanyId("TYH6H46", companyA)).thenReturn(true);
        when(vehicleRepository.existsActiveByPlateAndCompanyId("TYH6H46", companyB)).thenReturn(false);
        when(vehicleRepository.save(any(Vehicle.class))).thenAnswer(inv -> inv.getArgument(0));

        VehicleDTO saved = vehicleService.createVehicle(dto);

        assertNotNull(saved);
        org.junit.jupiter.api.Assertions.assertEquals(companyB, saved.getCompanyId(),
                "O veículo deve ser gravado na empresa efetiva do contexto");
        verify(vehicleRepository).existsActiveByPlateAndCompanyId("TYH6H46", companyB);
    }

    @Test
    @DisplayName("Bloqueia placa duplicada dentro da mesma empresa")
    void rejectsDuplicatePlateInSameCompany() {
        UUID company = UUID.randomUUID();
        VehicleDTO dto = newVehicleDTO("TYH6H46", company);

        when(tenantSecurityValidator.getEffectiveCompanyId(company)).thenReturn(company);
        when(vehicleRepository.existsActiveByPlateAndCompanyId("TYH6H46", company)).thenReturn(true);

        RuntimeException ex = assertThrows(RuntimeException.class, () -> vehicleService.createVehicle(dto));
        assertTrue(ex.getMessage().toLowerCase().contains("placa"));
    }

    @Test
    @DisplayName("Sem companyId no DTO, usa a empresa do tenant (JWT) para validar a placa")
    void usesTenantCompanyWhenDtoHasNoCompany() {
        UUID tenantCompany = UUID.randomUUID();
        VehicleDTO dto = newVehicleDTO("ZZT9T99", null);

        when(tenantSecurityValidator.getEffectiveCompanyId(null)).thenReturn(tenantCompany);
        when(vehicleRepository.existsActiveByPlateAndCompanyId("ZZT9T99", tenantCompany)).thenReturn(false);
        when(vehicleRepository.save(any(Vehicle.class))).thenAnswer(inv -> inv.getArgument(0));

        VehicleDTO saved = vehicleService.createVehicle(dto);

        assertNotNull(saved);
        org.junit.jupiter.api.Assertions.assertEquals(tenantCompany, saved.getCompanyId());
        verify(vehicleRepository).existsActiveByPlateAndCompanyId("ZZT9T99", tenantCompany);
    }
}
