package com.z7design.fleet_manager.service;

import com.z7design.fleet_manager.dto.EmployeeDTO;
import com.z7design.fleet_manager.model.Company;
import com.z7design.fleet_manager.model.Department;
import com.z7design.fleet_manager.model.Employee;
import com.z7design.fleet_manager.model.Position;
import com.z7design.fleet_manager.model.Role;
import com.z7design.fleet_manager.model.User;
import com.z7design.fleet_manager.repository.*;
import com.z7design.fleet_manager.tenant.TenantContext;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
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
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.io.ByteArrayOutputStream;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class EmployeeImportMultiCompanyAndCnpjTest {

    @Mock private EmployeeRepository employeeRepository;
    @Mock private CompanyRepository companyRepository;
    @Mock private PositionRepository positionRepository;
    @Mock private DriverRepository driverRepository;
    @Mock private DepartmentRepository departmentRepository;
    @Mock private UserRepository userRepository;
    @Mock private EmployeeService employeeService;

    private UserCompanyResolver userCompanyResolver;
    private EmployeePdfImportService pdfImportService;
    private EmployeeExcelImportService excelImportService;

    private Company companyA;
    private Company companyB;

    @BeforeEach
    void setUp() {
        companyA = new Company();
        companyA.setId(UUID.randomUUID());
        companyA.setName("VIACAO SAO SILVESTRE LTDA");
        companyA.setCnpj("71.055.644/0001-25");
        companyA.setSigla("VSS");

        companyB = new Company();
        companyB.setId(UUID.randomUUID());
        companyB.setName("WEG TURISMO LTDA");
        companyB.setCnpj("12.345.678/0001-99");
        companyB.setSigla("WEG");

        userCompanyResolver = new UserCompanyResolver(employeeRepository, companyRepository, userRepository);
        pdfImportService = new EmployeePdfImportService(
                employeeRepository,
                companyRepository,
                positionRepository,
                driverRepository,
                departmentRepository,
                userRepository,
                userCompanyResolver
        );
        excelImportService = new EmployeeExcelImportService(
                employeeService,
                companyRepository,
                employeeRepository,
                userCompanyResolver,
                positionRepository
        );

        when(companyRepository.findById(companyA.getId())).thenReturn(Optional.of(companyA));
        when(companyRepository.findById(companyB.getId())).thenReturn(Optional.of(companyB));
        when(companyRepository.findByNormalizedCnpj("71055644000125")).thenReturn(List.of(companyA));
        when(companyRepository.findByNormalizedCnpj("12345678000199")).thenReturn(List.of(companyB));
        when(employeeRepository.save(any(Employee.class))).thenAnswer(inv -> {
            Employee e = inv.getArgument(0);
            if (e.getId() == null) e.setId(UUID.randomUUID());
            return e;
        });
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
        SecurityContextHolder.clearContext();
    }

    private void mockUser(String username, String roleName, Company primaryCompany, List<UUID> employeeCompanies) {
        Role role = new Role();
        role.setName(roleName);
        role.setDescription(roleName);
        User user = new User();
        user.setId(UUID.randomUUID());
        user.setUsername(username);
        user.setName(username);
        user.setRoles(Set.of(role));
        if (primaryCompany != null) {
            user.setCompanyId(primaryCompany.getId());
            user.setCompany(primaryCompany);
        }
        when(userRepository.findByUsername(username)).thenReturn(Optional.of(user));
        when(employeeRepository.findCompanyIdsByUserIdNative(user.getId())).thenReturn(employeeCompanies);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        username,
                        "N/A",
                        List.of(new SimpleGrantedAuthority("ROLE_" + roleName))
                )
        );
    }

    private MockMultipartFile createSampleEmployeePdf(String empresaNome, String cnpj, String nome, String cpf) throws Exception {
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            PDPage page = new PDPage();
            doc.addPage(page);
            try (PDPageContentStream cs = new PDPageContentStream(doc, page)) {
                cs.beginText();
                cs.setFont(PDType1Font.HELVETICA, 10);
                cs.setLeading(14f);
                cs.newLineAtOffset(40, 720);
                cs.showText("Empresa: " + empresaNome);
                cs.newLine();
                cs.showText("CNPJ/CEI: " + cnpj);
                cs.newLine();
                cs.showText("Codigo: 000501 Nome: " + nome);
                cs.newLine();
                cs.showText("CPF: " + cpf);
                cs.newLine();
                cs.showText("Admissao: 10/01/2026");
                cs.endText();
            }
            doc.save(baos);
            return new MockMultipartFile("file", "ficha.pdf", "application/pdf", baos.toByteArray());
        }
    }

    private MockMultipartFile createSampleEmployeeExcel(String rowCnpj, String name, String cpf) throws Exception {
        try (Workbook wb = new XSSFWorkbook(); ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            Sheet sheet = wb.createSheet("Funcionarios");
            Row header = sheet.createRow(0);
            header.createCell(0).setCellValue("CNPJ Empresa");
            header.createCell(1).setCellValue("Nome Completo");
            header.createCell(2).setCellValue("CPF");

            Row row = sheet.createRow(1);
            row.createCell(0).setCellValue(rowCnpj);
            row.createCell(1).setCellValue(name);
            row.createCell(2).setCellValue(cpf);

            wb.write(baos);
            return new MockMultipartFile(
                    "file",
                    "funcionarios.xlsx",
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    baos.toByteArray()
            );
        }
    }

    @Test
    @DisplayName("Bloqueia usuário comum de importar para CNPJ/empresa de outro tenant; permite SUPER_ADMIN por CNPJ")
    void enforcesMultiCompanyImportAuthorization() {
        TenantContext.setCurrentTenant(companyA.getId());
        mockUser("elisa.rh", "RECURSOS_HUMANOS", companyA, List.of(companyA.getId()));

        // Usuário da Empresa A tentando informar empresa B por ID ou CNPJ deve falhar
        assertThrows(AccessDeniedException.class,
                () -> userCompanyResolver.resolveAuthorizedTargetCompanyForImport(companyB.getId(), null));
        assertThrows(AccessDeniedException.class,
                () -> userCompanyResolver.resolveAuthorizedTargetCompanyForImport(null, "12.345.678/0001-99"));

        // SUPER_ADMIN resolve qualquer empresa informando apenas o CNPJ
        mockUser("super.admin", "SUPER_ADMIN", companyA, List.of());
        Company resolved = userCompanyResolver.resolveAuthorizedTargetCompanyForImport(null, "12345678000199").orElseThrow();
        assertEquals(companyB.getId(), resolved.getId());
    }

    @Test
    @DisplayName("PDF com CNPJ divergente solicita confirmação antes de gravar e importa na empresa alvo ao confirmar")
    void pdfImportPromptsOnCnpjMismatchAndIsolatesToTargetCompanyAfterConfirm() throws Exception {
        TenantContext.setCurrentTenant(companyA.getId());
        mockUser("super.admin", "SUPER_ADMIN", companyA, List.of());

        MockMultipartFile pdfFile = createSampleEmployeePdf(
                "WEG TURISMO LTDA",
                "12.345.678/0001-99",
                "JOAO PEDRO SOUZA",
                "111.222.333-44"
        );

        // 1. Sem confirmação, detecta divergência (PDF 12.345.678/0001-99 vs empresaA 71.055.644/0001-25) e NÃO grava nada
        EmployeePdfImportService.PdfImportResult preCheck = pdfImportService.importEmployeeFromPdf(
                pdfFile, companyA.getId(), null, false);
        assertTrue(preCheck.isRequiresCnpjConfirmation());
        assertEquals(companyA.getId().toString(), preCheck.getTargetCompanyId());
        assertEquals(List.of("12.345.678/0001-99"), preCheck.getDetectedCnpjs());
        assertEquals(1, preCheck.getPendingRecordsCount());
        verify(employeeRepository, never()).save(any());

        // 2. Com confirmCnpjMismatch=true, busca/cria estritamente dentro de companyA (sem findByCpfGlobal)
        when(employeeRepository.findByCpfAndCompanyId("11122233344", companyA.getId())).thenReturn(Optional.empty());
        when(employeeRepository.findByCompanyId(companyA.getId())).thenReturn(List.of());

        EmployeePdfImportService.PdfImportResult confirmed = pdfImportService.importEmployeeFromPdf(
                pdfFile, companyA.getId(), null, true);

        assertFalse(confirmed.isRequiresCnpjConfirmation());
        assertEquals(1, confirmed.getTotalProcessed());
        assertEquals(1, confirmed.getCreatedCount());

        ArgumentCaptor<Employee> empCaptor = ArgumentCaptor.forClass(Employee.class);
        verify(employeeRepository).save(empCaptor.capture());
        assertEquals(companyA.getId(), empCaptor.getValue().getCompanyId());
        assertEquals("71.055.644/0001-25", empCaptor.getValue().getEmpresaCnpj());
        verify(employeeRepository, never()).findByCpfGlobal(any());
    }

    @Test
    @DisplayName("Excel com CNPJ divergente solicita confirmação antes de gravar e importa na empresa alvo ao confirmar")
    void excelImportPromptsOnCnpjMismatchAndImportsAfterConfirm() throws Exception {
        TenantContext.setCurrentTenant(companyA.getId());
        mockUser("elisa.rh", "COMPANY_ADMIN", companyA, List.of(companyA.getId()));

        MockMultipartFile excelFile = createSampleEmployeeExcel(
                "12.345.678/0001-99",
                "MARIA CLARA SILVA",
                "555.666.777-88"
        );

        EmployeeExcelImportService.ImportResult preCheck = excelImportService.importEmployees(
                excelFile, companyA.getId(), null, false);
        assertTrue(preCheck.isRequiresCnpjConfirmation());
        assertEquals(List.of("12.345.678/0001-99"), preCheck.getDetectedCnpjs());
        assertEquals(1, preCheck.getPendingRecordsCount());
        verify(employeeService, never()).create(any());

        when(employeeRepository.findByCpfAndCompanyId("55566677788", companyA.getId())).thenReturn(Optional.empty());
        when(employeeRepository.findByNameExactAndCompanyId("MARIA CLARA SILVA", companyA.getId())).thenReturn(Optional.empty());

        EmployeeExcelImportService.ImportResult confirmed = excelImportService.importEmployees(
                excelFile, companyA.getId(), null, true);

        assertFalse(confirmed.isRequiresCnpjConfirmation());
        assertEquals(1, confirmed.getCreated());
        assertEquals(0, confirmed.getErrors().size());

        ArgumentCaptor<EmployeeDTO> dtoCaptor = ArgumentCaptor.forClass(EmployeeDTO.class);
        verify(employeeService).create(dtoCaptor.capture());
        assertEquals(companyA.getId(), dtoCaptor.getValue().getCompany().getId());
        verify(employeeRepository, never()).findByCpfGlobal(any());
    }

    @Test
    @DisplayName("Preserva Grau de Instrução acima de 50 caracteres e separa Nacionalidade de Naturalidade no bloco PDF")
    void pdfImportPreservesLongGrauInstrucaoAndSeparatesNationality() {
        TenantContext.setCurrentTenant(companyA.getId());
        mockUser("elisa.rh", "RECURSOS_HUMANOS", companyA, List.of(companyA.getId()));
        when(employeeRepository.findByCpfAndCompanyId("05637891664", companyA.getId())).thenReturn(Optional.empty());
        when(employeeRepository.findByCompanyId(companyA.getId())).thenReturn(List.of());

        String longEducation = "Do 6º ao 9º ano do Ensino Fundamental incompleto (antiga 5ª a 8ª série)";
        String block = String.join("\n",
                "Empresa : VIACAO SAO SILVESTRE LTDA   CNPJ : 71.055.644/0001-25",
                "Empregado : VAGNER SABINO   Código : 000210",
                "CPF : 056.378.916-64",
                "DADOS PESSOAIS",
                "Nacionalidade : Brasileira   Naturalidade : Moeda",
                "Grau de Instrução : " + longEducation,
                "DADOS EMPREGATÍCIOS",
                "Data de Admissão : 08/05/2024"
        );

        EmployeePdfImportService.EmployeeSavedStatus savedStatus =
                pdfImportService.parseAndSaveSingleEmployeeBlock(block, companyA);

        assertNotNull(savedStatus);
        assertEquals(longEducation, savedStatus.getEmployee().getGrauInstrucao());
        assertEquals("Brasileira", savedStatus.getEmployee().getNationality());
        assertEquals("Moeda", savedStatus.getEmployee().getLocalNascimento());
    }

    @Test
    @DisplayName("Identifica Cargo/Setor/Escala/Horário/Admissão/Demissão em layout alternativo e importa como ACTIVE se não houver admissão nem demissão")
    void pdfImportExtractsAlternativeLayoutAndActivatesWhenNoTermination() {
        TenantContext.setCurrentTenant(companyA.getId());
        mockUser("elisa.rh", "RECURSOS_HUMANOS", companyA, List.of(companyA.getId()));

        // Simula colaborador já existente como INACTIVE sendo atualizado por ficha sem admissão e sem demissão
        Employee legacyInactive = new Employee();
        legacyInactive.setId(UUID.randomUUID());
        legacyInactive.setCompanyId(companyA.getId());
        legacyInactive.setDocument("01169026630");
        legacyInactive.setName("DILSON VENTURA SANTOS");
        legacyInactive.setStatus(com.z7design.fleet_manager.model.enums.EmploymentStatus.INACTIVE);

        when(employeeRepository.findByCpfAndCompanyId("01169026630", companyA.getId()))
                .thenReturn(Optional.of(legacyInactive));
        when(employeeRepository.findByCompanyId(companyA.getId())).thenReturn(List.of(legacyInactive));

        Position pos = new Position();
        pos.setId(UUID.randomUUID());
        pos.setName("Auxiliar Administrativo");
        when(positionRepository.findAllByNameIgnoreCase("Auxiliar Administrativo")).thenReturn(List.of(pos));

        Department dep = new Department();
        dep.setId(UUID.randomUUID());
        dep.setName("RECURSOS HUMANOS");
        when(departmentRepository.findByNameIgnoreCaseNative("RECURSOS HUMANOS")).thenReturn(Optional.of(dep));

        String blockNoDates = String.join("\n",
                "FICHA DE REGISTRO DE EMPREGADO",
                "Empregador: OUTRA EMPRESA CNPJ: 12.345.678/0001-99",
                "Empregado: DILSON VENTURA SANTOS   Matrícula: 001206",
                "CPF: 011.690.266-30",
                "CONTRATO DE TRABALHO",
                "Cargo: Auxiliar Administrativo   CBO: 4110-10",
                "Setor: RECURSOS HUMANOS",
                "Escala de Trabalho: 5x2",
                "Horário de Trabalho: 08:00 às 12:00 / 13:00 às 17:48"
        );

        EmployeePdfImportService.EmployeeSavedStatus activeResult =
                pdfImportService.parseAndSaveSingleEmployeeBlock(blockNoDates, companyA);

        assertEquals(companyA.getId(), activeResult.getEmployee().getCompanyId());
        assertEquals("Auxiliar Administrativo", activeResult.getEmployee().getPosition().getName());
        assertEquals("RECURSOS HUMANOS", activeResult.getEmployee().getDepartment().getName());
        assertEquals("5x2", activeResult.getEmployee().getEscalaTrabalho());
        assertEquals("08:00 às 12:00 / 13:00 às 17:48", activeResult.getEmployee().getHorarioTrabalho());
        assertEquals(com.z7design.fleet_manager.model.enums.EmploymentStatus.ACTIVE, activeResult.getEmployee().getStatus());
        assertNull(activeResult.getEmployee().getHireDate());
        assertNull(activeResult.getEmployee().getTerminationDate());

        // Agora testa colaborador com CBO apenas (sem rótulo de cargo) e Data de Rescisão
        when(employeeRepository.findByCpfAndCompanyId("08319123674", companyA.getId())).thenReturn(Optional.empty());
        Position driverPos = new Position();
        driverPos.setId(UUID.randomUUID());
        driverPos.setName("Motorista de Ônibus Urbano");
        when(positionRepository.findAllByNameIgnoreCase("Motorista de Ônibus Urbano")).thenReturn(List.of(driverPos));

        String blockTerminated = String.join("\n",
                "FICHA DE REGISTRO DE EMPREGADO",
                "Código: 001181   Nome: EDIMILSON JOSE DE OLIVEIRA",
                "CPF: 083.191.236-74",
                "CONTRATO DE TRABALHO",
                "Admissão: 15/03/2023",
                "Data de Rescisão: 10/11/2026",
                "CBO: 782405",
                "Lotação: TRAFEGO",
                "Horário: 06:00 às 14:20"
        );

        EmployeePdfImportService.EmployeeSavedStatus terminatedResult =
                pdfImportService.parseAndSaveSingleEmployeeBlock(blockTerminated, companyA);

        assertEquals("Motorista de Ônibus Urbano", terminatedResult.getEmployee().getPosition().getName());
        assertEquals(java.time.LocalDate.of(2023, 3, 15), terminatedResult.getEmployee().getHireDate());
        assertEquals(java.time.LocalDate.of(2026, 11, 10), terminatedResult.getEmployee().getTerminationDate());
        assertEquals(com.z7design.fleet_manager.model.enums.EmploymentStatus.TERMINATED, terminatedResult.getEmployee().getStatus());
        assertEquals("06:00 às 14:20", terminatedResult.getEmployee().getHorarioTrabalho());
    }
}
