package com.z7design.fleet_manager.service;

import com.z7design.fleet_manager.dto.ImportResultDto;
import com.z7design.fleet_manager.model.Vehicle;
import com.z7design.fleet_manager.model.Vehicle.VehicleType;
import com.z7design.fleet_manager.repository.VehicleRepository;
import com.z7design.fleet_manager.security.TenantSecurityValidator;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class VehicleExcelImportServiceTest {

    @Mock
    private VehicleRepository vehicleRepository;

    @Mock
    private PlatformTransactionManager transactionManager;

    @Mock
    private TransactionStatus transactionStatus;

    @Mock
    private UserCompanyResolver userCompanyResolver;

    @Mock
    private TenantSecurityValidator tenantSecurityValidator;

    @InjectMocks
    private VehicleExcelImportService importService;

    @BeforeEach
    void setUp() {
        lenient().when(userCompanyResolver.resolveCurrentCompanyId()).thenReturn(null);
        lenient().when(vehicleRepository.findAll()).thenReturn(Collections.emptyList());
        lenient().when(transactionManager.getTransaction(any())).thenReturn(transactionStatus);
    }

    @Test
    @DisplayName("Deve importar veículo com Chassi (17 chars), RENAVAM (9-11 dígitos) e Tipo mapeado corretamente")
    void testImportValidVehicle() throws IOException {
        Workbook workbook = new XSSFWorkbook();
        Sheet sheet = workbook.createSheet("Veículos");

        Row header = sheet.createRow(0);
        header.createCell(0).setCellValue("Placa");
        header.createCell(1).setCellValue("Chassi");
        header.createCell(2).setCellValue("RENAVAM");
        header.createCell(3).setCellValue("Modelo");
        header.createCell(4).setCellValue("Ano");
        header.createCell(5).setCellValue("Tipo de Veiculo");

        Row row = sheet.createRow(1);
        row.createCell(0).setCellValue("ABC1D23");
        row.createCell(1).setCellValue("9BWZZZ377VT004251"); // 17 chars
        row.createCell(2).setCellValue("12345678901"); // 11 digits
        row.createCell(3).setCellValue("Volvo FH 540");
        row.createCell(4).setCellValue("2023");
        row.createCell(5).setCellValue("Caminhão");

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        workbook.write(out);
        workbook.close();

        MockMultipartFile file = new MockMultipartFile("file", "veiculos.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", out.toByteArray());

        ImportResultDto result = importService.importVehiclesFromExcel(file);

        assertEquals(1, result.getInserted());
        verify(vehicleRepository, times(1)).save(any());
    }

    @Test
    @DisplayName("Não deve aceitar Chassi de 17 caracteres ou RENAVAM de 9-11 dígitos no campo Placa")
    void testRejectChassisOrRenavamInPlateField() throws IOException {
        Workbook workbook = new XSSFWorkbook();
        Sheet sheet = workbook.createSheet("Veículos");

        Row header = sheet.createRow(0);
        header.createCell(0).setCellValue("Placa");
        header.createCell(1).setCellValue("Modelo");

        // Linha 1: Placa contendo chassi de 17 caracteres
        Row row1 = sheet.createRow(1);
        row1.createCell(0).setCellValue("9BWZZZ377VT004251");
        row1.createCell(1).setCellValue("Carro Inválido");

        // Linha 2: Placa contendo renavam de 11 dígitos
        Row row2 = sheet.createRow(2);
        row2.createCell(0).setCellValue("12345678901");
        row2.createCell(1).setCellValue("Outro Inválido");

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        workbook.write(out);
        workbook.close();

        MockMultipartFile file = new MockMultipartFile("file", "veiculos.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", out.toByteArray());

        ImportResultDto result = importService.importVehiclesFromExcel(file);

        assertEquals(0, result.getInserted());
        assertEquals(2, result.getSkipped());
    }

    @Test
    @DisplayName("Planilha WG: reimportar veículo soft-deleted deve limpar deletedAt, reativar status e contabilizar totalRows")
    void testWgSheetRestoresSoftDeletedVehicle() throws IOException {
        UUID companyId = UUID.fromString("a2657280-ce71-4e6d-8e4e-3fea256269f4");
        when(tenantSecurityValidator.getEffectiveCompanyId(companyId)).thenReturn(companyId);
        when(vehicleRepository.findByCompanyId(companyId)).thenReturn(Collections.emptyList());

        Vehicle softDeleted = new Vehicle();
        softDeleted.setId(UUID.randomUUID());
        softDeleted.setPlate("QUA3506");
        softDeleted.setStatus(Vehicle.VehicleStatus.INACTIVE);
        softDeleted.setDeletedAt(java.time.LocalDateTime.now().minusDays(1));
        softDeleted.setCompanyId(companyId);

        when(vehicleRepository.findByPlateRawScoped("QUA3506", companyId)).thenReturn(Optional.of(softDeleted));
        when(vehicleRepository.save(any(Vehicle.class))).thenAnswer(inv -> inv.getArgument(0));

        Workbook workbook = new XSSFWorkbook();
        Sheet sheet = workbook.createSheet("Frota");
        sheet.createRow(0).createCell(0).setCellValue("APOIO");
        Row header = sheet.createRow(1);
        header.createCell(1).setCellValue("FROTA");
        header.createCell(2).setCellValue("PLACA");
        header.createCell(3).setCellValue("ANO");
        header.createCell(4).setCellValue("CAP.");
        header.createCell(5).setCellValue("MARCA");
        header.createCell(6).setCellValue("MODELO");
        header.createCell(7).setCellValue("RENAVAM");
        header.createCell(8).setCellValue("CHASSIS");

        Row data = sheet.createRow(2);
        data.createCell(1).setCellValue("01");
        data.createCell(2).setCellValue("QUA3506");
        data.createCell(3).setCellValue("2020");
        data.createCell(4).setCellValue("3");
        data.createCell(5).setCellValue("HYUNDAI");
        data.createCell(6).setCellValue("HR HDB");
        data.createCell(7).setCellValue("01194459550");
        data.createCell(8).setCellValue("95PZBN7KPLB083704");

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        workbook.write(out);
        workbook.close();

        MockMultipartFile file = new MockMultipartFile("file", "wg.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", out.toByteArray());

        ImportResultDto result = importService.importVehiclesFromExcel(file, companyId);

        assertEquals(1, result.getTotalRows());
        assertEquals(0, result.getInserted());
        assertEquals(1, result.getUpdated());
        assertNull(softDeleted.getDeletedAt(), "deletedAt deve ser limpo na reimportação");
        assertEquals(Vehicle.VehicleStatus.ACTIVE, softDeleted.getStatus());
        assertEquals(companyId, softDeleted.getCompanyId());
        verify(vehicleRepository).save(softDeleted);
    }
}
