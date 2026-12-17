package com.z7design.fleet_manager.service;

import com.z7design.fleet_manager.dto.FleetWorkOrderDTO;
import com.z7design.fleet_manager.model.ChecklistItem;
import com.z7design.fleet_manager.model.FleetWorkOrder;
import com.z7design.fleet_manager.model.FleetWorkOrderChecklist;
import com.z7design.fleet_manager.model.Garage;
import com.z7design.fleet_manager.model.Supplier;
import com.z7design.fleet_manager.model.Vehicle;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import com.z7design.fleet_manager.repository.ChecklistItemRepository;
import com.z7design.fleet_manager.repository.ClientRepository;
import com.z7design.fleet_manager.repository.CompanyRepository;
import com.z7design.fleet_manager.repository.EmployeeRepository;
import com.z7design.fleet_manager.repository.FleetWorkOrderRepository;
import com.z7design.fleet_manager.repository.GarageRepository;
import com.z7design.fleet_manager.repository.SupplierRepository;
import com.z7design.fleet_manager.repository.UserRepository;
import com.z7design.fleet_manager.repository.WorkPostRepository;
import com.z7design.fleet_manager.repository.VehicleGateChecklistRepository;
import com.z7design.fleet_manager.repository.VehicleInspectionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.thymeleaf.templateresolver.ClassLoaderTemplateResolver;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class FleetWorkOrderPdfServiceDriverTest {

    @Mock
    private FleetWorkOrderRepository repository;

    @Mock
    private CompanyRepository companyRepository;

    @Mock
    private ChecklistItemRepository checklistItemRepository;

    @Mock
    private EmployeeRepository employeeRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private VehicleGateChecklistRepository vehicleGateChecklistRepository;

    @Mock
    private VehicleInspectionRepository vehicleInspectionRepository;

    @Mock
    private StoredUploadService storedUploadService;

    @Mock
    private ClientRepository clientRepository;

    @Mock
    private WorkPostRepository workPostRepository;

    @Mock
    private GarageRepository garageRepository;

    @Mock
    private SupplierRepository supplierRepository;

    private FleetWorkOrderPdfService service;

    @BeforeEach
    void setUp() {
        ClassLoaderTemplateResolver resolver = new ClassLoaderTemplateResolver();
        resolver.setPrefix("templates/");
        resolver.setSuffix(".html");
        resolver.setTemplateMode("HTML");
        resolver.setCharacterEncoding(StandardCharsets.UTF_8.name());

        SpringTemplateEngine templateEngine = new SpringTemplateEngine();
        templateEngine.setTemplateResolver(resolver);

        service = new FleetWorkOrderPdfService(
                repository,
                companyRepository,
                checklistItemRepository,
                employeeRepository,
                userRepository,
                vehicleGateChecklistRepository,
                vehicleInspectionRepository,
                storedUploadService,
                templateEngine,
                clientRepository,
                workPostRepository,
                garageRepository);
        ReflectionTestUtils.setField(service, "uploadDir", "uploads");
        ReflectionTestUtils.setField(service, "supplierRepository", supplierRepository);
    }

    @Test
    @DisplayName("gera PDF do motorista sem dados financeiros")
    void generatesDriverPdf() {
        UUID companyId = UUID.randomUUID();
        UUID workOrderId = UUID.randomUUID();

        Vehicle vehicle = new Vehicle();
        vehicle.setCompanyId(companyId);
        vehicle.setPlate("ABC1D23");
        vehicle.setBrand("Mercedes");
        vehicle.setModel("Sprinter");

        FleetWorkOrder order = FleetWorkOrder.builder()
                .id(workOrderId)
                .companyId(companyId)
                .osNumber("OS-1")
                .vehicle(vehicle)
                .status(FleetWorkOrder.WorkOrderStatus.COMPLETED)
                .maintenanceType(FleetWorkOrder.MaintenanceType.CORRETIVA)
                .maintenancePerformed("Troca de óleo e filtros")
                .completionDate(LocalDateTime.now())
                .odometerIn(120000)
                .odometerOut(120010)
                .build();

        when(repository.findById(workOrderId)).thenReturn(Optional.of(order));
        when(companyRepository.findById(companyId)).thenReturn(Optional.empty());

        byte[] pdf = service.generateDriverPdf(workOrderId);

        assertNotNull(pdf);
        assertTrue(pdf.length > 1000);
        assertTrue(new String(pdf, 0, 4, StandardCharsets.US_ASCII).startsWith("%PDF"));
    }

    @Test
    @DisplayName("gera PDF da OS com endereço completo da garagem no campo Garagem Execução")
    void generatesWorkOrderPdfWithFullGarageAddress() throws Exception {
        UUID companyId = UUID.randomUUID();
        UUID workOrderId = UUID.randomUUID();
        UUID garageId = UUID.randomUUID();

        Garage garage = Garage.builder()
                .id(garageId)
                .companyId(companyId)
                .name("Bairro Canada")
                .address("Rua Yuri, 365, Jardim Canadá, Nova Lima - MG - CEP 34007-808")
                .build();

        Vehicle vehicle = new Vehicle();
        vehicle.setCompanyId(companyId);
        vehicle.setPlate("GTN7B68");
        vehicle.setBrand("I/M.BENZ");
        vehicle.setModel("417 SPRINTER M");

        FleetWorkOrder order = FleetWorkOrder.builder()
                .id(workOrderId)
                .companyId(companyId)
                .osNumber("OS-2026-000096")
                .vehicle(vehicle)
                .garage(garage)
                .status(FleetWorkOrder.WorkOrderStatus.OPEN)
                .maintenanceType(FleetWorkOrder.MaintenanceType.PREVENTIVA)
                .laborType(FleetWorkOrder.LaborType.INTERNAL)
                .build();

        when(repository.findById(workOrderId)).thenReturn(Optional.of(order));
        when(companyRepository.findById(companyId)).thenReturn(Optional.empty());

        byte[] pdf = service.generatePdf(workOrderId, false, "MODELO_1");
        assertNotNull(pdf);

        try (PDDocument doc = PDDocument.load(pdf)) {
            String text = new PDFTextStripper().getText(doc).replaceAll("\\s+", " ");
            assertTrue(text.contains("Bairro Canada — Rua Yuri, 365, Jardim Canadá, Nova Lima - MG - CEP 34007-808"),
                    () -> "PDF text did not contain expected garage address: " + text);
        }

        byte[] pdfModel2 = service.generatePdf(workOrderId, false, "MODELO_2");
        assertNotNull(pdfModel2);
        try (PDDocument doc2 = PDDocument.load(pdfModel2)) {
            String text2 = new PDFTextStripper().getText(doc2).replaceAll("\\s+", " ");
            assertTrue(text2.contains("Bairro Canada — Rua Yuri, 365, Jardim Canadá, Nova Lima - MG - CEP 34007-808"),
                    () -> "PDF MODELO_2 text did not contain expected garage address: " + text2);
        }
    }

    @Test
    @DisplayName("resolve endereço completo da garagem via vehicle.garageId quando order.garage está ausente")
    void resolvesFullGarageAddressFromVehicleGarageIdFallback() throws Exception {
        UUID companyId = UUID.randomUUID();
        UUID workOrderId = UUID.randomUUID();
        UUID garageId = UUID.randomUUID();

        Garage garage = Garage.builder()
                .id(garageId)
                .companyId(companyId)
                .name("Unidade Moeda - Sede")
                .address("Rua dos Esportes, 45, Centro, Moeda - MG - CEP 35470-000")
                .build();

        Vehicle vehicle = new Vehicle();
        vehicle.setCompanyId(companyId);
        vehicle.setPlate("XYZ9K99");
        vehicle.setBrand("MBB");
        vehicle.setModel("SPRINTER");
        vehicle.setGarageId(garageId);

        FleetWorkOrder order = FleetWorkOrder.builder()
                .id(workOrderId)
                .companyId(companyId)
                .osNumber("OS-2026-000097")
                .vehicle(vehicle)
                .status(FleetWorkOrder.WorkOrderStatus.OPEN)
                .maintenanceType(FleetWorkOrder.MaintenanceType.CORRETIVA)
                .build();

        when(repository.findById(workOrderId)).thenReturn(Optional.of(order));
        when(companyRepository.findById(companyId)).thenReturn(Optional.empty());
        when(garageRepository.findById(garageId)).thenReturn(Optional.of(garage));

        byte[] pdf = service.generatePdf(workOrderId, false, "MODELO_1");
        try (PDDocument doc = PDDocument.load(pdf)) {
            String text = new PDFTextStripper().getText(doc).replaceAll("\\s+", " ");
            assertTrue(text.contains("Unidade Moeda - Sede — Rua dos Esportes, 45, Centro, Moeda - MG - CEP 35470-000"),
                    () -> "PDF text did not contain expected fallback garage address: " + text);
        }
    }

    @Test
    @DisplayName("exibe OK em vez de X quando checklist preenchido e card DESCRIÇÃO DOS REPAROS REALIZADOS logo após checklist")
    void rendersOkTextAndRepairsCardAfterChecklist() throws Exception {
        UUID companyId = UUID.randomUUID();
        UUID workOrderId = UUID.randomUUID();

        Vehicle vehicle = new Vehicle();
        vehicle.setCompanyId(companyId);
        vehicle.setPlate("GTN7B68");
        vehicle.setBrand("MBB");
        vehicle.setModel("SPRINTER");

        ChecklistItem masterItem = ChecklistItem.builder()
                .id(UUID.randomUUID())
                .categoria("GRUPO 18 – GERAL")
                .descricao("LAVAR E LIMPAR - Lavar internamente, externamente e chassi por baixo.")
                .vehicleTypeApplicable("VAN")
                .ativo(true)
                .build();

        FleetWorkOrder order = FleetWorkOrder.builder()
                .id(workOrderId)
                .companyId(companyId)
                .osNumber("OS-2026-000098")
                .vehicle(vehicle)
                .status(FleetWorkOrder.WorkOrderStatus.OPEN)
                .maintenanceType(FleetWorkOrder.MaintenanceType.PREVENTIVA)
                .preventiveModel("MODELO_VAN")
                .maintenancePerformed("TROCOU ÓLEO MOTOR;\nTROCOU FILTRO LUBRIFICANTE;")
                .build();

        FleetWorkOrderChecklist item = FleetWorkOrderChecklist.builder()
                .id(UUID.randomUUID())
                .workOrder(order)
                .checklistItem(masterItem)
                .situacao(FleetWorkOrderChecklist.ChecklistStatus.OK)
                .build();
        order.setChecklistItems(List.of(item));

        when(repository.findById(workOrderId)).thenReturn(Optional.of(order));
        when(companyRepository.findById(companyId)).thenReturn(Optional.empty());

        byte[] pdf = service.generatePdf(workOrderId, false, "MODELO_VAN");
        assertNotNull(pdf);
        try (PDDocument doc = PDDocument.load(pdf)) {
            String text = new PDFTextStripper().getText(doc).replaceAll("\\s+", " ");
            assertTrue(text.contains("LAVAR E LIMPAR"), () -> "Missing checklist item: " + text);
            assertTrue(text.contains("OK"), () -> "Expected OK text in checklist: " + text);
            assertFalse(text.contains("Situação X"), () -> "Unexpected X mark in filled OK checklist: " + text);
            assertTrue(text.contains("DESCRIÇÃO DOS REPAROS REALIZADOS"), () -> "Missing repairs card title: " + text);
            assertTrue(text.contains("TROCOU ÓLEO MOTOR;"), () -> "Missing repair line 1: " + text);
            assertTrue(text.contains("TROCOU FILTRO LUBRIFICANTE;"), () -> "Missing repair line 2: " + text);
            assertFalse(text.contains("RESUMO DE CUSTOS"), () -> "Zero-cost summary should be hidden: " + text);
            assertFalse(text.contains("R$ 0,00"), () -> "Zero cost R$ 0,00 should be hidden: " + text);
        }
    }

    @Test
    @DisplayName("exibe no Resumo de Custos apenas os campos de valor maiores que zero")
    void rendersOnlyNonZeroCostFieldsInPdf() throws Exception {
        UUID companyId = UUID.randomUUID();
        UUID workOrderId = UUID.randomUUID();

        Vehicle vehicle = new Vehicle();
        vehicle.setCompanyId(companyId);
        vehicle.setPlate("GTN7B68");
        vehicle.setBrand("MBB");
        vehicle.setModel("SPRINTER");

        FleetWorkOrder order = FleetWorkOrder.builder()
                .id(workOrderId)
                .companyId(companyId)
                .osNumber("OS-2026-000099")
                .vehicle(vehicle)
                .status(FleetWorkOrder.WorkOrderStatus.OPEN)
                .maintenanceType(FleetWorkOrder.MaintenanceType.CORRETIVA)
                .laborCost(BigDecimal.ZERO)
                .partsCost(new BigDecimal("4600.00"))
                .totalCost(new BigDecimal("4600.00"))
                .build();

        when(repository.findById(workOrderId)).thenReturn(Optional.of(order));
        when(companyRepository.findById(companyId)).thenReturn(Optional.empty());

        byte[] pdf = service.generatePdf(workOrderId, false, "MODELO_1");
        assertNotNull(pdf);
        try (PDDocument doc = PDDocument.load(pdf)) {
            String text = new PDFTextStripper().getText(doc).replaceAll("\\s+", " ");
            assertTrue(text.contains("RESUMO DE CUSTOS"), () -> "Expected cost summary section: " + text);
            assertFalse(text.contains("Mão de Obra:"), () -> "Zero labor cost row should be hidden: " + text);
            assertTrue(text.contains("Peças / Materiais:"), () -> "Expected non-zero parts cost row: " + text);
            assertTrue(text.contains("4.600,00"), () -> "Expected formatted parts cost: " + text);
            assertTrue(text.contains("TOTAL GERAL:"), () -> "Expected non-zero total row: " + text);
        }
    }

    @Test
    @DisplayName("mantém Engenheiro Mecânico / Resp. Técnico vazio quando responsibleId é nulo e resolve Prestador de Serviço quando selecionado")
    void keepsEngineerBlankWhenClearedAndResolvesSupplierEngineer() throws Exception {
        UUID companyId = UUID.randomUUID();
        UUID clearedOrderId = UUID.randomUUID();

        Vehicle vehicle = new Vehicle();
        vehicle.setCompanyId(companyId);
        vehicle.setPlate("SJG4G23");
        vehicle.setBrand("MBB");
        vehicle.setModel("BUSSCAR");

        FleetWorkOrder clearedOrder = FleetWorkOrder.builder()
                .id(clearedOrderId)
                .companyId(companyId)
                .osNumber("OS-2026-000105")
                .vehicle(vehicle)
                .status(FleetWorkOrder.WorkOrderStatus.OPEN)
                .maintenanceType(FleetWorkOrder.MaintenanceType.CORRETIVA)
                .mechanicId(UUID.randomUUID())
                .mechanicName("DANILO OLIVEIRA ARAUJO")
                .responsibleId(null)
                .build();

        // 1. DTO nunca deve copiar mechanicName para responsibleName quando responsibleId é null
        FleetWorkOrderDTO dto = FleetWorkOrderDTO.fromEntity(clearedOrder);
        org.junit.jupiter.api.Assertions.assertNull(dto.getResponsibleName());
        org.junit.jupiter.api.Assertions.assertNull(dto.getResponsibleId());

        // 2. PDF MODELO_1 deve exibir linha em branco em ENGENHEIRO MECÂNICO / RESP. TÉCNICO
        when(repository.findById(clearedOrderId)).thenReturn(Optional.of(clearedOrder));
        when(companyRepository.findById(companyId)).thenReturn(Optional.empty());
        byte[] blankPdf = service.generatePdf(clearedOrderId, false, "MODELO_1");
        try (PDDocument doc = PDDocument.load(blankPdf)) {
            String text = new PDFTextStripper().getText(doc).replaceAll("\\s+", " ");
            assertFalse(text.contains("DANILO OLIVEIRA ARAUJO ENGENHEIRO"), () -> "Cleared engineer must not fallback to mechanic: " + text);
        }

        // 3. Quando prestador de serviço (Supplier) é selecionado como Engenheiro Mecânico, resolve nome + registro CREA
        UUID supplierId = UUID.randomUUID();
        UUID engOrderId = UUID.randomUUID();
        Supplier engineerSupplier = new Supplier();
        engineerSupplier.setId(supplierId);
        engineerSupplier.setName("ENGENHARIA ROBERTO MENDES LTDA");
        engineerSupplier.setContactName("ROBERTO MENDES");
        engineerSupplier.setRegistrationNumber("CREA-MG 98765/D");

        FleetWorkOrder engOrder = FleetWorkOrder.builder()
                .id(engOrderId)
                .companyId(companyId)
                .osNumber("OS-2026-000106")
                .vehicle(vehicle)
                .status(FleetWorkOrder.WorkOrderStatus.OPEN)
                .maintenanceType(FleetWorkOrder.MaintenanceType.CORRETIVA)
                .responsibleId(supplierId)
                .build();

        when(repository.findById(engOrderId)).thenReturn(Optional.of(engOrder));
        when(employeeRepository.findById(supplierId)).thenReturn(Optional.empty());
        when(userRepository.findById(supplierId)).thenReturn(Optional.empty());
        when(supplierRepository.findById(supplierId)).thenReturn(Optional.of(engineerSupplier));

        byte[] engPdf = service.generatePdf(engOrderId, false, "MODELO_1");
        try (PDDocument doc = PDDocument.load(engPdf)) {
            String text = new PDFTextStripper().getText(doc).replaceAll("\\s+", " ");
            assertTrue(text.contains("ROBERTO MENDES"), () -> "Missing supplier engineer contact name: " + text);
            assertTrue(text.contains("CREA-MG 98765/D"), () -> "Missing supplier registration number: " + text);
        }
    }
}
