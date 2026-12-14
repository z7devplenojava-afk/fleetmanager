package com.z7design.fleet_manager.service;

import com.z7design.fleet_manager.dto.FleetWorkOrderDTO;
import com.z7design.fleet_manager.dto.FineDTO;
import com.z7design.fleet_manager.dto.KmControlDTO;
import com.z7design.fleet_manager.model.Client;
import com.z7design.fleet_manager.model.Company;
import com.z7design.fleet_manager.model.Contract;
import com.z7design.fleet_manager.model.Employee;
import com.z7design.fleet_manager.model.EscalaOperacional;
import com.z7design.fleet_manager.model.Fine;
import com.z7design.fleet_manager.model.FleetWorkOrder;
import com.z7design.fleet_manager.model.KmControl;
import com.z7design.fleet_manager.model.Payroll;
import com.z7design.fleet_manager.model.Role;
import com.z7design.fleet_manager.model.Route;
import com.z7design.fleet_manager.model.Trip;
import com.z7design.fleet_manager.model.User;
import com.z7design.fleet_manager.model.Vacation;
import com.z7design.fleet_manager.model.Vehicle;
import com.z7design.fleet_manager.repository.ClientRepository;
import com.z7design.fleet_manager.repository.CompanyRepository;
import com.z7design.fleet_manager.repository.ContractRepository;
import com.z7design.fleet_manager.repository.DriverRepository;
import com.z7design.fleet_manager.repository.EmployeeRepository;
import com.z7design.fleet_manager.repository.EscalaOperacionalRepository;
import com.z7design.fleet_manager.repository.FineRepository;
import com.z7design.fleet_manager.repository.FleetWorkOrderRepository;
import com.z7design.fleet_manager.repository.KmControlRepository;
import com.z7design.fleet_manager.repository.PayrollRepository;
import com.z7design.fleet_manager.repository.RouteRepository;
import com.z7design.fleet_manager.repository.TripRepository;
import com.z7design.fleet_manager.repository.UserRepository;
import com.z7design.fleet_manager.repository.VacationRepository;
import com.z7design.fleet_manager.repository.VehicleRepository;
import com.z7design.fleet_manager.security.TenantSecurityValidator;
import com.z7design.fleet_manager.tenant.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/**
 * Garante isolamento multi-empresa (VSS vs WEG) em todos os módulos principais:
 * Global (UserCompanyResolver), Frota (Multas, KM, OS), RH/DP (Folha, Férias),
 * Financeiro/Contratos e Viagens/Escalas.
 */
class MultiModuleTenantIsolationTest {

    private final UUID companyWeg = UUID.fromString("a2657280-ce71-4e6d-8e4e-3fea256269f4");
    private final UUID companyVss = UUID.fromString("13b4ae39-d332-46a3-8c40-8b9a2978356d");
    private final TenantSecurityValidator validator = new TenantSecurityValidator();

    @BeforeEach
    void setUp() {
        TenantContext.set(companyWeg);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        "wagner.silva", "n/a", List.of(new SimpleGrantedAuthority("ROLE_COMPANY_ADMIN"))));
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("Global: usuário comum sem empresa NÃO recebe fallback para FluxBus")
    void commonUserWithoutCompanyMustNotFallbackToFluxBus() {
        TenantContext.clear();
        EmployeeRepository empRepo = mock(EmployeeRepository.class);
        CompanyRepository compRepo = mock(CompanyRepository.class);
        UserRepository userRepo = mock(UserRepository.class);

        User commonUser = new User();
        commonUser.setId(UUID.randomUUID());
        commonUser.setUsername("sem.empresa");
        Role role = new Role();
        role.setName("COMPANY_ADMIN");
        commonUser.setRoles(Set.of(role));

        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        "sem.empresa", "n/a", List.of(new SimpleGrantedAuthority("ROLE_COMPANY_ADMIN"))));
        when(userRepo.findByUsername("sem.empresa")).thenReturn(Optional.of(commonUser));
        when(empRepo.findCompanyIdByUserIdNative(commonUser.getId())).thenReturn(Optional.empty());

        UserCompanyResolver resolver = new UserCompanyResolver(empRepo, compRepo, userRepo);
        assertNull(resolver.resolveCurrentCompanyId());
        verify(compRepo, never()).findFirstBySiglaIgnoreCase(any());
    }

    @Test
    @DisplayName("Multas (FineService): WEG lista somente multas da WEG e não acessa/apaga multas da VSS")
    void finesAreStrictlyIsolatedBetweenWegAndVss() {
        FineRepository fineRepo = mock(FineRepository.class);
        VehicleRepository vehicleRepo = mock(VehicleRepository.class);
        DriverRepository driverRepo = mock(DriverRepository.class);
        FineService service = new FineService(
                fineRepo, vehicleRepo, driverRepo, null, null, null, null, validator);

        Vehicle wegVehicle = vehicle(companyWeg, "QUA3506");
        Fine wegFine = fine(wegVehicle);
        Vehicle vssVehicle = vehicle(companyVss, "VSS1A23");
        Fine vssFine = fine(vssVehicle);

        when(fineRepo.findByVehicleCompanyId(companyWeg)).thenReturn(List.of(wegFine));
        List<FineDTO> list = service.getAllFines();
        assertEquals(1, list.size());
        verify(fineRepo, never()).findAll();

        when(fineRepo.findById(vssFine.getId())).thenReturn(Optional.of(vssFine));
        assertThrows(AccessDeniedException.class, () -> service.getFineById(vssFine.getId()));
        assertThrows(AccessDeniedException.class, () -> service.deleteFine(vssFine.getId()));

        when(fineRepo.findAllById(List.of(vssFine.getId()))).thenReturn(List.of(vssFine));
        assertThrows(AccessDeniedException.class, () -> service.deleteFinesBatch(List.of(vssFine.getId())));
        verify(fineRepo, never()).deleteAllInBatch(any());
    }

    @Test
    @DisplayName("Controle de KM (KmControlService): bloqueia leitura e listagem cruzada entre empresas")
    void kmControlIsStrictlyIsolated() {
        KmControlRepository kmRepo = mock(KmControlRepository.class);
        VehicleRepository vehicleRepo = mock(VehicleRepository.class);
        UserRepository userRepo = mock(UserRepository.class);
        KmControlService service = new KmControlService(kmRepo, vehicleRepo, userRepo, validator);

        Vehicle wegVehicle = vehicle(companyWeg, "QUA3506");
        KmControl wegKm = new KmControl();
        wegKm.setId(UUID.randomUUID());
        wegKm.setVehicle(wegVehicle);
        wegKm.setDate(LocalDate.now());

        Vehicle vssVehicle = vehicle(companyVss, "VSS9Z99");
        KmControl vssKm = new KmControl();
        vssKm.setId(UUID.randomUUID());
        vssKm.setVehicle(vssVehicle);

        when(kmRepo.findByCompanyIdOrderByDateDesc(companyWeg)).thenReturn(List.of(wegKm));
        List<KmControlDTO> list = service.getAllKmControls();
        assertEquals(1, list.size());
        verify(kmRepo, never()).findAll();

        when(kmRepo.findById(vssKm.getId())).thenReturn(Optional.of(vssKm));
        assertThrows(AccessDeniedException.class, () -> service.getKmControlById(vssKm.getId().toString()));
        assertThrows(AccessDeniedException.class, () -> service.deleteKmControl(vssKm.getId().toString()));
    }

    @Test
    @DisplayName("RH/DP (PayrollService e VacationService): WEG não acessa folha nem férias da VSS")
    void payrollAndVacationAreStrictlyIsolated() {
        PayrollRepository payrollRepo = mock(PayrollRepository.class);
        PayrollService payrollService = new PayrollService(payrollRepo, validator);

        Employee vssEmp = new Employee();
        vssEmp.setId(UUID.randomUUID());
        vssEmp.setCompanyId(companyVss);
        Payroll vssPayroll = new Payroll();
        vssPayroll.setId(UUID.randomUUID());
        vssPayroll.setEmployee(vssEmp);

        when(payrollRepo.findByCompanyId(companyWeg)).thenReturn(List.of());
        assertTrue(payrollService.findAll().isEmpty());
        verify(payrollRepo, never()).findAll();

        when(payrollRepo.findById(vssPayroll.getId())).thenReturn(Optional.of(vssPayroll));
        assertThrows(AccessDeniedException.class, () -> payrollService.findById(vssPayroll.getId()));
        assertThrows(AccessDeniedException.class, () -> payrollService.delete(vssPayroll.getId()));

        VacationRepository vacationRepo = mock(VacationRepository.class);
        VacationService vacationService = new VacationService(vacationRepo, null, null, null, validator);

        Vacation vssVac = new Vacation();
        vssVac.setId(UUID.randomUUID());
        vssVac.setEmployee(vssEmp);

        when(vacationRepo.findAllWithEmployeeByCompanyId(companyWeg)).thenReturn(List.of());
        assertTrue(vacationService.findAll().isEmpty());
        verify(vacationRepo, never()).findAllWithEmployee();

        when(vacationRepo.findById(vssVac.getId())).thenReturn(Optional.of(vssVac));
        assertThrows(AccessDeniedException.class, () -> vacationService.findById(vssVac.getId()));
        assertThrows(AccessDeniedException.class, () -> vacationService.delete(vssVac.getId()));
    }

    @Test
    @DisplayName("Contratos (ContractService): WEG usa query por companyId e não acessa contrato da VSS")
    void contractsAreStrictlyIsolated() {
        ContractRepository contractRepo = mock(ContractRepository.class);
        ClientRepository clientRepo = mock(ClientRepository.class);
        ContractService service = new ContractService(contractRepo, clientRepo, null, null, null, validator);

        Client vssClient = new Client();
        vssClient.setId(UUID.randomUUID());
        vssClient.setCompanyId(companyVss);
        Contract vssContract = new Contract();
        vssContract.setId(UUID.randomUUID());
        vssContract.setClient(vssClient);

        when(contractRepo.findByCompanyId(companyWeg)).thenReturn(List.of());
        assertTrue(service.findAll().isEmpty());
        verify(contractRepo, never()).findAll();

        when(contractRepo.findById(vssContract.getId())).thenReturn(Optional.of(vssContract));
        assertThrows(AccessDeniedException.class, () -> service.getById(vssContract.getId()));
        assertThrows(AccessDeniedException.class, () -> service.deleteContract(vssContract.getId()));
    }

    @Test
    @DisplayName("Viagens e Escalas (TripService e EscalaOperacionalService): bloqueia acesso entre empresas")
    void tripsAndEscalasAreStrictlyIsolated() {
        TripRepository tripRepo = mock(TripRepository.class);
        TripService tripService = new TripService(tripRepo, null, null, null, null, validator);

        Route vssRoute = new Route();
        vssRoute.setId(UUID.randomUUID());
        vssRoute.setCompanyId(companyVss);
        Trip vssTrip = new Trip();
        vssTrip.setId(UUID.randomUUID());
        vssTrip.setRoute(vssRoute);

        when(tripRepo.findByCompanyId(companyWeg)).thenReturn(List.of());
        assertTrue(tripService.findAll(null, null).isEmpty());
        verify(tripRepo, never()).findAll();

        when(tripRepo.findById(vssTrip.getId())).thenReturn(Optional.of(vssTrip));
        assertThrows(AccessDeniedException.class, () -> tripService.findById(vssTrip.getId()));

        EscalaOperacionalRepository escalaRepo = mock(EscalaOperacionalRepository.class);
        EscalaOperacionalService escalaService = new EscalaOperacionalService(
                escalaRepo, mock(RouteRepository.class), mock(VehicleRepository.class), mock(DriverRepository.class), null, validator);

        EscalaOperacional vssEscala = new EscalaOperacional();
        vssEscala.setId(UUID.randomUUID());
        vssEscala.setCompanyId(companyVss);

        when(escalaRepo.findById(vssEscala.getId())).thenReturn(Optional.of(vssEscala));
        assertThrows(AccessDeniedException.class, () -> escalaService.findById(vssEscala.getId()));
    }

    @Test
    @DisplayName("Ordens de Serviço (FleetWorkOrderService): bloqueia leitura, edição e exclusão entre empresas")
    void workOrdersAreStrictlyIsolated() {
        FleetWorkOrderRepository woRepo = mock(FleetWorkOrderRepository.class);
        FleetWorkOrderService service = new FleetWorkOrderService(
                woRepo, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null,
                null, null, null, null, null, null, null, null, null, null, validator);

        FleetWorkOrder vssWo = new FleetWorkOrder();
        vssWo.setId(UUID.randomUUID());
        vssWo.setCompanyId(companyVss);

        when(woRepo.findById(vssWo.getId())).thenReturn(Optional.of(vssWo));
        assertThrows(AccessDeniedException.class, () -> service.getById(vssWo.getId()));
        assertThrows(AccessDeniedException.class, () -> service.update(vssWo.getId(), new FleetWorkOrderDTO()));
        assertThrows(AccessDeniedException.class, () -> service.delete(vssWo.getId()));
    }

    private Vehicle vehicle(UUID companyId, String plate) {
        Vehicle v = new Vehicle();
        v.setId(UUID.randomUUID());
        v.setCompanyId(companyId);
        v.setPlate(plate);
        return v;
    }

    private Fine fine(Vehicle v) {
        Fine f = new Fine();
        f.setId(UUID.randomUUID());
        f.setVehicle(v);
        f.setDate(LocalDate.now());
        f.setAmount(BigDecimal.TEN);
        f.setDescription("Infração teste");
        f.setLocation("BR-040");
        f.setStatus(Fine.FineStatus.PENDING);
        return f;
    }
}
