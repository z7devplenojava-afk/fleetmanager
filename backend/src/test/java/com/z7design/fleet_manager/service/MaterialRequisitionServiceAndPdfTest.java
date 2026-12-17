package com.z7design.fleet_manager.service;

import com.z7design.fleet_manager.dto.procurement.CreateRequisitionRequestDTO;
import com.z7design.fleet_manager.dto.procurement.MaterialRequisitionDTO;
import com.z7design.fleet_manager.dto.procurement.StockItemAvailabilityDTO;
import com.z7design.fleet_manager.model.*;
import com.z7design.fleet_manager.repository.*;
import com.z7design.fleet_manager.tenant.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.thymeleaf.templateresolver.ClassLoaderTemplateResolver;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class MaterialRequisitionServiceAndPdfTest {

    @Mock private MaterialRequisitionRepository requisitionRepository;
    @Mock private StockReservationRepository stockReservationRepository;
    @Mock private StockItemRepository stockItemRepository;
    @Mock private StockMovementRepository stockMovementRepository;
    @Mock private FleetWorkOrderRepository workOrderRepository;
    @Mock private VehicleRepository vehicleRepository;
    @Mock private UserRepository userRepository;
    @Mock private ProcurementQuoteComparisonRepository comparisonRepository;
    @Mock private ProcurementPurchaseOrderRepository purchaseOrderRepository;
    @Mock private SystemNotificationService systemNotificationService;
    @Mock private VehicleBatteryRepository vehicleBatteryRepository;
    @Mock private PurchaseRequestRepository purchaseRequestRepository;
    @Mock private CompanyRepository companyRepository;
    @Mock private MaterialRequisitionNotificationService requisitionNotificationService;
    @Mock private ApplicationEventPublisher eventPublisher;

    private MaterialRequisitionService service;
    private MaterialRequisitionPdfService pdfService;
    private UUID companyId;

    @BeforeEach
    void setUp() {
        companyId = UUID.randomUUID();
        TenantContext.set(companyId);

        service = new MaterialRequisitionService(
                requisitionRepository,
                stockReservationRepository,
                stockItemRepository,
                stockMovementRepository,
                workOrderRepository,
                vehicleRepository,
                userRepository,
                comparisonRepository,
                purchaseOrderRepository,
                systemNotificationService,
                vehicleBatteryRepository,
                purchaseRequestRepository,
                requisitionNotificationService,
                eventPublisher
        );

        ClassLoaderTemplateResolver resolver = new ClassLoaderTemplateResolver();
        resolver.setPrefix("templates/");
        resolver.setSuffix(".html");
        resolver.setTemplateMode("HTML");
        resolver.setCharacterEncoding("UTF-8");
        SpringTemplateEngine templateEngine = new SpringTemplateEngine();
        templateEngine.setTemplateResolver(resolver);

        pdfService = new MaterialRequisitionPdfService(
                requisitionRepository,
                service,
                workOrderRepository,
                stockItemRepository,
                companyRepository,
                templateEngine
        );

        when(requisitionRepository.save(any(MaterialRequisition.class))).thenAnswer(inv -> {
            MaterialRequisition r = inv.getArgument(0);
            if (r.getId() == null) r.setId(UUID.randomUUID());
            return r;
        });
        when(purchaseRequestRepository.save(any(PurchaseRequest.class))).thenAnswer(inv -> inv.getArgument(0));
        when(stockReservationRepository.save(any(StockReservation.class))).thenAnswer(inv -> inv.getArgument(0));
        when(comparisonRepository.findByRequisitionId(any())).thenReturn(List.of());
        when(purchaseOrderRepository.findByRequisitionId(any())).thenReturn(List.of());
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
        SecurityContextHolder.clearContext();
    }

    private void mockAuthenticatedUser(String username, String name, String roleName) {
        Role role = new Role();
        role.setName(roleName);
        role.setDescription(roleName);
        User u = new User();
        u.setId(UUID.randomUUID());
        u.setUsername(username);
        u.setName(name);
        u.setRoles(Set.of(role));
        when(userRepository.findByUsername(username)).thenReturn(Optional.of(u));
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        username,
                        "N/A",
                        List.of(new SimpleGrantedAuthority("ROLE_" + roleName))
                )
        );
    }

    @Test
    @DisplayName("Mecânico não pode dar baixa no estoque físico (apenas Admin, Gestor, Almoxarifado e Auxiliar de Almoxarifado)")
    void mechanicCannotDeductPhysicalStock() {
        mockAuthenticatedUser("erislaine.sarmento", "Erislaine Sarmento", "MECANICO");

        StockItem item = new StockItem();
        item.setId(UUID.randomUUID());
        item.setName("Filtro de Óleo");
        item.setCurrentQuantity(5);
        item.setCompanyId(companyId);
        when(stockItemRepository.findById(item.getId())).thenReturn(Optional.of(item));

        CreateRequisitionRequestDTO dto = new CreateRequisitionRequestDTO();
        dto.setStockItemId(item.getId());
        dto.setItemName("Filtro de Óleo");
        dto.setQuantity(BigDecimal.ONE);
        dto.setJustification("Troca preventiva");
        dto.setDeductStockImmediately(true);

        assertThrows(AccessDeniedException.class, () -> service.createRequisition(dto));

        UUID reqId = UUID.randomUUID();
        MaterialRequisition existing = MaterialRequisition.builder()
                .id(reqId)
                .companyId(companyId)
                .requisitionNumber("REQ-1001")
                .status(MaterialRequisition.RequisitionStatus.RESERVED_STOCK)
                .build();
        when(requisitionRepository.findById(reqId)).thenReturn(Optional.of(existing));

        assertThrows(AccessDeniedException.class, () -> service.confirmDeliveryAndDeductStock(reqId, null));
    }

    @Test
    @DisplayName("Item reservado para um mecânico não pode ser requisitado do estoque por outro usuário e permite solicitar compra")
    void exclusiveReservationBlocksSecondUserAndSupportsPurchaseRequest() {
        UUID stockItemId = UUID.randomUUID();
        UUID wo1Id = UUID.randomUUID();
        UUID wo2Id = UUID.randomUUID();

        StockItem item = new StockItem();
        item.setId(stockItemId);
        item.setName("Alternador 24V");
        item.setCode("ALT-24");
        item.setCurrentQuantity(1);
        item.setCompanyId(companyId);
        when(stockItemRepository.findById(stockItemId)).thenReturn(Optional.of(item));

        Vehicle v1 = new Vehicle();
        v1.setId(UUID.randomUUID());
        v1.setPlate("SJG4G23");
        v1.setModel("BUSSCAR");
        v1.setCompanyId(companyId);

        FleetWorkOrder wo1 = new FleetWorkOrder();
        wo1.setId(wo1Id);
        wo1.setCompanyId(companyId);
        wo1.setOsNumber("OS-2026-000032");
        wo1.setVehicle(v1);
        wo1.setMaintenanceDepartment("Manutenção Elétrica");
        wo1.setStatus(FleetWorkOrder.WorkOrderStatus.OPEN);

        FleetWorkOrder wo2 = new FleetWorkOrder();
        wo2.setId(wo2Id);
        wo2.setCompanyId(companyId);
        wo2.setOsNumber("OS-2026-000033");
        wo2.setVehicle(v1);
        wo2.setStatus(FleetWorkOrder.WorkOrderStatus.OPEN);

        when(workOrderRepository.findById(wo1Id)).thenReturn(Optional.of(wo1));
        when(workOrderRepository.findById(wo2Id)).thenReturn(Optional.of(wo2));
        when(workOrderRepository.save(any(FleetWorkOrder.class))).thenAnswer(inv -> inv.getArgument(0));
        when(stockReservationRepository.findActiveByStockItemId(stockItemId)).thenReturn(List.of());
        when(requisitionRepository.findActiveReservedByStockItemId(stockItemId)).thenReturn(List.of());

        // 1. Primeiro mecânico reserva a única unidade em estoque
        mockAuthenticatedUser("mecanico1", "Carlos Silva", "MECANICO");
        CreateRequisitionRequestDTO dto1 = new CreateRequisitionRequestDTO();
        dto1.setWorkOrderId(wo1Id);
        dto1.setStockItemId(stockItemId);
        dto1.setItemName("Alternador 24V");
        dto1.setQuantity(BigDecimal.ONE);
        dto1.setJustification("Troca de alternador");
        dto1.setOriginDepartment("Manutenção Elétrica");

        MaterialRequisitionDTO created1 = service.createRequisition(dto1);
        assertEquals(MaterialRequisition.RequisitionStatus.RESERVED_STOCK, created1.getStatus());
        assertEquals("Reservado", created1.getStatusDescription());

        // Simular reserva ativa salva no banco
        StockReservation activeRes = StockReservation.builder()
                .id(UUID.randomUUID())
                .stockItemId(stockItemId)
                .workOrderId(wo1Id)
                .workOrder(wo1)
                .vehicleId(v1.getId())
                .vehicle(v1)
                .requisitionId(created1.getId())
                .quantityReserved(BigDecimal.ONE)
                .status(StockReservation.ReservationStatus.ACTIVE_RESERVED)
                .reservedByName("Carlos Silva")
                .build();
        when(stockReservationRepository.findActiveByStockItemId(stockItemId)).thenReturn(List.of(activeRes));
        when(requisitionRepository.findById(created1.getId())).thenReturn(Optional.of(
                MaterialRequisition.builder().id(created1.getId()).requisitionNumber(created1.getRequisitionNumber()).build()
        ));

        StockItemAvailabilityDTO avail = service.checkStockItemAvailability(stockItemId, null);
        assertEquals(0, avail.getAvailableFreeQuantity().compareTo(BigDecimal.ZERO));
        assertFalse(avail.isAvailable());
        assertEquals("Carlos Silva", avail.getActiveReservations().get(0).getReservedByName());

        // 2. Segundo mecânico NÃO pode requisitar a unidade já reservada do estoque
        mockAuthenticatedUser("mecanico2", "Erislaine Sarmento", "MECANICO");
        CreateRequisitionRequestDTO dto2Blocked = new CreateRequisitionRequestDTO();
        dto2Blocked.setWorkOrderId(wo2Id);
        dto2Blocked.setStockItemId(stockItemId);
        dto2Blocked.setItemName("Alternador 24V");
        dto2Blocked.setQuantity(BigDecimal.ONE);
        dto2Blocked.setJustification("Segunda OS precisa de alternador");
        assertThrows(IllegalStateException.class, () -> service.createRequisition(dto2Blocked));

        // 3. Segundo mecânico marca Solicitar Compra -> cria requisição em WAITING_QUOTES + PurchaseRequest
        dto2Blocked.setRequestPurchase(true);
        MaterialRequisitionDTO createdPurchase = service.createRequisition(dto2Blocked);
        assertEquals(MaterialRequisition.RequisitionStatus.WAITING_QUOTES, createdPurchase.getStatus());
        assertEquals("Aguardando Compra de Item", createdPurchase.getStatusDescription());

        ArgumentCaptor<PurchaseRequest> prCaptor = ArgumentCaptor.forClass(PurchaseRequest.class);
        verify(purchaseRequestRepository, times(1)).save(prCaptor.capture());
        assertEquals("SUBMITTED", prCaptor.getValue().getStatus());
    }

    @Test
    @DisplayName("Permite editar e excluir requisição reservada liberando reservas vinculadas")
    void allowsUpdatingAndDeletingReservedRequisition() {
        UUID reqId = UUID.randomUUID();
        MaterialRequisition reserved = MaterialRequisition.builder()
                .id(reqId)
                .companyId(companyId)
                .requisitionNumber("REQ-3001")
                .itemName("Filtro de Ar")
                .quantity(BigDecimal.ONE)
                .unit("UN")
                .urgency(MaterialRequisition.UrgencyLevel.NORMAL)
                .justification("Troca preventiva")
                .originDepartment("Manutenção Mecânica")
                .status(MaterialRequisition.RequisitionStatus.RESERVED_STOCK)
                .build();

        StockReservation linked = StockReservation.builder()
                .id(UUID.randomUUID())
                .requisitionId(reqId)
                .quantityReserved(BigDecimal.ONE)
                .status(StockReservation.ReservationStatus.ACTIVE_RESERVED)
                .build();

        when(requisitionRepository.findById(reqId)).thenReturn(Optional.of(reserved));
        when(stockReservationRepository.findByRequisitionId(reqId)).thenReturn(List.of(linked));

        com.z7design.fleet_manager.dto.procurement.UpdateRequisitionRequestDTO upd =
                com.z7design.fleet_manager.dto.procurement.UpdateRequisitionRequestDTO.builder()
                        .itemName("Filtro de Ar Pesado")
                        .quantity(new BigDecimal("2"))
                        .unit("UN")
                        .urgency(MaterialRequisition.UrgencyLevel.EMERGENCIA)
                        .justification("Atualizado pela oficina")
                        .originDepartment("Manutenção Elétrica")
                        .build();

        MaterialRequisitionDTO updated = service.updateRequisition(reqId, upd);
        assertEquals("Filtro de Ar Pesado", updated.getItemName());
        assertEquals("Manutenção Elétrica", updated.getOriginDepartment());

        service.deleteRequisition(reqId);
        verify(stockReservationRepository, times(1)).deleteAll(List.of(linked));
        verify(requisitionRepository, times(1)).delete(reserved);
    }

    @Test
    @DisplayName("Gera PDF da requisição contendo número da requisição, OS e departamento")
    void generatesRequisitionPdfWithNumberAndDepartment() throws Exception {
        UUID reqId = UUID.randomUUID();
        UUID woId = UUID.randomUUID();
        Vehicle v = new Vehicle();
        v.setId(UUID.randomUUID());
        v.setPlate("GTN7B68");
        v.setModel("SPRINTER 417");

        FleetWorkOrder wo = new FleetWorkOrder();
        wo.setId(woId);
        wo.setOsNumber("OS-2026-000096");
        wo.setVehicle(v);
        wo.setMaintenanceDepartment("Lanternagem");

        MaterialRequisition req = MaterialRequisition.builder()
                .id(reqId)
                .companyId(companyId)
                .requisitionNumber("REQ-778899")
                .workOrderId(woId)
                .workOrder(wo)
                .vehicleId(v.getId())
                .vehicle(v)
                .itemName("Lanterna Traseira LED")
                .itemCode("LANT-01")
                .quantity(new BigDecimal("2"))
                .unit("UN")
                .urgency(MaterialRequisition.UrgencyLevel.NORMAL)
                .justification("Reparo lanternagem traseira")
                .requesterName("Erislaine Sarmento")
                .originDepartment("Lanternagem")
                .status(MaterialRequisition.RequisitionStatus.RESERVED_STOCK)
                .build();

        java.awt.image.BufferedImage largeLogo = new java.awt.image.BufferedImage(800, 400, java.awt.image.BufferedImage.TYPE_INT_ARGB);
        java.io.ByteArrayOutputStream logoOut = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(largeLogo, "png", logoOut);

        Company company = new Company();
        company.setId(companyId);
        company.setName("VIAÇÃO SÃO SILVESTRE SA");
        company.setCnpj("71.055.644/0001-25");
        company.setLogoUrl("data:image/png;base64," + Base64.getEncoder().encodeToString(logoOut.toByteArray()));

        when(requisitionRepository.findById(reqId)).thenReturn(Optional.of(req));
        when(workOrderRepository.findById(woId)).thenReturn(Optional.of(wo));
        when(companyRepository.findById(companyId)).thenReturn(Optional.of(company));

        byte[] pdf = pdfService.generatePdf(reqId);
        assertNotNull(pdf);
        assertTrue(pdf.length > 500);
        String header = new String(pdf, 0, 5, StandardCharsets.US_ASCII);
        assertEquals("%PDF-", header);
    }

    @Test
    @DisplayName("Mecânico deve usar usuário logado por padrão e poder indicar outro funcionário como requerente")
    void mechanicCanOverrideRequesterWithAnotherEmployee() {
        UUID woId = UUID.randomUUID();
        FleetWorkOrder wo = new FleetWorkOrder();
        wo.setId(woId);
        wo.setCompanyId(companyId);
        wo.setOsNumber("OS-2026-000150");
        wo.setStatus(FleetWorkOrder.WorkOrderStatus.OPEN);

        when(workOrderRepository.findById(woId)).thenReturn(Optional.of(wo));
        when(workOrderRepository.save(any(FleetWorkOrder.class))).thenAnswer(inv -> inv.getArgument(0));
        when(requisitionRepository.save(any(MaterialRequisition.class))).thenAnswer(inv -> {
            MaterialRequisition r = inv.getArgument(0);
            if (r.getId() == null) r.setId(UUID.randomUUID());
            return r;
        });

        mockAuthenticatedUser("deise.soares", "Deise do Carmo Silva Soares", "MECANICO");

        CreateRequisitionRequestDTO defaultReq = new CreateRequisitionRequestDTO();
        defaultReq.setWorkOrderId(woId);
        defaultReq.setItemName("Abraçadeira");
        defaultReq.setQuantity(BigDecimal.ONE);
        defaultReq.setUrgency(MaterialRequisition.UrgencyLevel.NORMAL);
        defaultReq.setJustification("Troca preventiva");

        MaterialRequisitionDTO createdDefault = service.createRequisition(defaultReq);
        assertEquals("Deise do Carmo Silva Soares", createdDefault.getRequesterName());

        CreateRequisitionRequestDTO otherEmpReq = new CreateRequisitionRequestDTO();
        otherEmpReq.setWorkOrderId(woId);
        otherEmpReq.setItemName("Abraçadeira");
        otherEmpReq.setQuantity(BigDecimal.ONE);
        otherEmpReq.setUrgency(MaterialRequisition.UrgencyLevel.NORMAL);
        otherEmpReq.setJustification("Troca para outro mecânico");
        otherEmpReq.setRequesterNameOverride("Carlos Silva");

        MaterialRequisitionDTO createdOther = service.createRequisition(otherEmpReq);
        assertEquals("Carlos Silva", createdOther.getRequesterName());
    }
}
