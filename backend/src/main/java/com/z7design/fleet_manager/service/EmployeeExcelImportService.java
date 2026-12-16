package com.z7design.fleet_manager.service;

import com.z7design.fleet_manager.dto.EmployeeDTO;
import com.z7design.fleet_manager.model.Company;
import com.z7design.fleet_manager.model.Employee;
import com.z7design.fleet_manager.model.Position;
import com.z7design.fleet_manager.repository.CompanyRepository;
import com.z7design.fleet_manager.repository.PositionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class EmployeeExcelImportService {

    private final EmployeeService employeeService;
    private final CompanyRepository companyRepository;
    private final com.z7design.fleet_manager.repository.EmployeeRepository employeeRepository;
    private final UserCompanyResolver userCompanyResolver;
    private final PositionRepository positionRepository;

    // Mapeamento de colunas possíveis da planilha para campos da entidade
    private static final Map<String, String> COLUMN_MAPPING = new HashMap<>();

    static {
        // Informações básicas
        COLUMN_MAPPING.put("nome", "name");
        COLUMN_MAPPING.put("nome completo", "name");
        COLUMN_MAPPING.put("name", "name");
        COLUMN_MAPPING.put("cpf", "cpf");
        COLUMN_MAPPING.put("documento", "cpf");
        COLUMN_MAPPING.put("rg", "rg");
        COLUMN_MAPPING.put("carteira identidade", "rg");
        COLUMN_MAPPING.put("email", "email");
        COLUMN_MAPPING.put("e-mail", "email");
        COLUMN_MAPPING.put("telefone", "phone");
        COLUMN_MAPPING.put("whatsapp", "phone");
        COLUMN_MAPPING.put("celular", "phone");
        COLUMN_MAPPING.put("data nascimento", "birthDate");
        COLUMN_MAPPING.put("data de nascimento", "birthDate");
        COLUMN_MAPPING.put("nascimento", "birthDate");
        COLUMN_MAPPING.put("birthdate", "birthDate");
        COLUMN_MAPPING.put("sexo", "sexo");
        COLUMN_MAPPING.put("genero", "sexo");
        COLUMN_MAPPING.put("municipio nascimento", "municipioNascimento");
        COLUMN_MAPPING.put("município nascimento", "municipioNascimento");
        COLUMN_MAPPING.put("cidade nascimento", "municipioNascimento");
        COLUMN_MAPPING.put("estado nascimento", "estadoNascimento");
        COLUMN_MAPPING.put("uf nascimento", "estadoNascimento");
        COLUMN_MAPPING.put("grau instrucao", "grauInstrucao");
        COLUMN_MAPPING.put("escolaridade", "grauInstrucao");
        COLUMN_MAPPING.put("matricula esocial", "matriculaEsocial");
        COLUMN_MAPPING.put("matrícula esocial", "matriculaEsocial");
        COLUMN_MAPPING.put("matricula e social", "matriculaEsocial");
        COLUMN_MAPPING.put("matrícula e social", "matriculaEsocial");
        COLUMN_MAPPING.put("matricula", "matriculaEsocial");

        // Endereço
        COLUMN_MAPPING.put("endereco", "enderecoRua");
        COLUMN_MAPPING.put("endereço", "enderecoRua");
        COLUMN_MAPPING.put("rua", "enderecoRua");
        COLUMN_MAPPING.put("logradouro", "enderecoRua");
        COLUMN_MAPPING.put("numero", "enderecoNumero");
        COLUMN_MAPPING.put("número", "enderecoNumero");
        COLUMN_MAPPING.put("complemento", "enderecoComplemento");
        COLUMN_MAPPING.put("bairro", "enderecoBairro");
        COLUMN_MAPPING.put("cidade", "enderecoCidade");
        COLUMN_MAPPING.put("municipio", "enderecoCidade");
        COLUMN_MAPPING.put("estado", "enderecoEstado");
        COLUMN_MAPPING.put("uf", "enderecoEstado");
        COLUMN_MAPPING.put("cep", "enderecoCep");

        // Dados profissionais
        COLUMN_MAPPING.put("data admissao", "hireDate");
        COLUMN_MAPPING.put("data de admissão", "hireDate");
        COLUMN_MAPPING.put("admissao", "hireDate");
        COLUMN_MAPPING.put("matricula", "registrationNumber");
        COLUMN_MAPPING.put("matrícula", "registrationNumber");

        // Cargo / função (planilha WG usa "FUNÇÃO")
        COLUMN_MAPPING.put("funcao", "positionName");
        COLUMN_MAPPING.put("função", "positionName");
        COLUMN_MAPPING.put("cargo", "positionName");
        COLUMN_MAPPING.put("position", "positionName");

        // CNH
        COLUMN_MAPPING.put("cnh", "cnhNumber");
        COLUMN_MAPPING.put("cnh numero", "cnhNumber");
        COLUMN_MAPPING.put("cnh número", "cnhNumber");
        COLUMN_MAPPING.put("carteira nacional habilitacao", "cnhNumber");
        COLUMN_MAPPING.put("carteira nacional habilitação", "cnhNumber");

        COLUMN_MAPPING.put("status", "status");
        COLUMN_MAPPING.put("situacao", "status");

        // Dados familiares
        COLUMN_MAPPING.put("nome pai", "nomePai");
        COLUMN_MAPPING.put("pai", "nomePai");
        COLUMN_MAPPING.put("nome mae", "nomeMae");
        COLUMN_MAPPING.put("mae", "nomeMae");
        COLUMN_MAPPING.put("mãe", "nomeMae");

        // Estado civil
        COLUMN_MAPPING.put("estado civil", "maritalStatus");
        COLUMN_MAPPING.put("nacionalidade", "nationality");

        // Benefícios
        COLUMN_MAPPING.put("mensalidade do plano de saude", "mensalidadePlanoSaude");
        COLUMN_MAPPING.put("mensalidade plano saude", "mensalidadePlanoSaude");
        COLUMN_MAPPING.put("plano de saude", "mensalidadePlanoSaude");
        COLUMN_MAPPING.put("coparticipacao", "coparticipacaoSaude");
        COLUMN_MAPPING.put("co-participacao", "coparticipacaoSaude");
        COLUMN_MAPPING.put("plano odontologico", "planoOdontologico");
        COLUMN_MAPPING.put("odontologico", "planoOdontologico");
        COLUMN_MAPPING.put("odonto", "planoOdontologico");
        COLUMN_MAPPING.put("vale transporte", "valeTransporte");
        COLUMN_MAPPING.put("vt", "valeTransporte");

        // Descontos
        COLUMN_MAPPING.put("desconto de multas", "descontoMultas");
        COLUMN_MAPPING.put("desconto multas", "descontoMultas");
        COLUMN_MAPPING.put("multas", "descontoMultas");
        COLUMN_MAPPING.put("desconto de avarias", "descontoAvarias");
        COLUMN_MAPPING.put("desconto avarias", "descontoAvarias");
        COLUMN_MAPPING.put("avarias", "descontoAvarias");
        COLUMN_MAPPING.put("vale", "valeAdiantamento");
        COLUMN_MAPPING.put("adiantamento", "valeAdiantamento");

        // Horas extras e adicional noturno
        COLUMN_MAPPING.put("adicional noturno", "adicionalNoturno");
        COLUMN_MAPPING.put("noturno", "adicionalNoturno");
        COLUMN_MAPPING.put("horas extras 50", "horasExtras50");
        COLUMN_MAPPING.put("he 50", "horasExtras50");
        COLUMN_MAPPING.put("horas extras 60", "horasExtras60");
        COLUMN_MAPPING.put("he 60", "horasExtras60");
        COLUMN_MAPPING.put("horas extras 100", "horasExtras100");
        COLUMN_MAPPING.put("he 100", "horasExtras100");

        // Status / afastamento / demissão
        COLUMN_MAPPING.put("afastamento", "afastamento");
        COLUMN_MAPPING.put("demissao", "demissao");
        COLUMN_MAPPING.put("demissão", "demissao");
        COLUMN_MAPPING.put("data demissao", "demissao");
        COLUMN_MAPPING.put("data desligamento", "demissao");
        COLUMN_MAPPING.put("data rescisao", "demissao");
    }

    @Transactional
    public ImportResult importEmployees(MultipartFile file) {
        return importEmployees(file, null, null, false);
    }

    @Transactional
    public ImportResult importEmployees(MultipartFile file, UUID explicitCompanyId) {
        return importEmployees(file, explicitCompanyId, null, false);
    }

    @Transactional
    public ImportResult importEmployees(
            MultipartFile file,
            UUID explicitCompanyId,
            String explicitCnpj,
            boolean confirmCnpjMismatch) {
        log.info("📥 Iniciando importação de funcionários do Excel: {}", file.getOriginalFilename());

        ImportResult result = new ImportResult();

        try {
            // Validar arquivo
            if (file.isEmpty()) {
                result.addError("Arquivo vazio");
                return result;
            }

            if (!file.getOriginalFilename().endsWith(".xlsx") &&
                    !file.getOriginalFilename().endsWith(".xls")) {
                result.addError("Apenas arquivos Excel (.xlsx ou .xls) são aceitos");
                return result;
            }

            // Resolver empresa autorizada pelo ID, CNPJ digitado ou contexto atual
            Optional<Company> currentTenantCompany = Optional.empty();
            if (explicitCompanyId != null || (explicitCnpj != null && !explicitCnpj.isBlank())) {
                currentTenantCompany = userCompanyResolver.resolveAuthorizedTargetCompanyForImport(explicitCompanyId, explicitCnpj);
                if (currentTenantCompany.isPresent()) {
                    log.info("📋 Empresa de destino resolvida/autorizada: {} (ID: {})",
                            currentTenantCompany.get().getName(), currentTenantCompany.get().getId());
                }
            } else {
                currentTenantCompany = userCompanyResolver.resolveCurrentCompany();
            }

            // Ler planilha
            Workbook workbook = WorkbookFactory.create(file.getInputStream());
            Sheet sheet = workbook.getSheetAt(0); // Primeira aba

            if (sheet == null || sheet.getPhysicalNumberOfRows() < 2) {
                result.addError("Planilha vazia ou sem dados");
                workbook.close();
                return result;
            }

            // Encontrar linha do cabeçalho (nem sempre é a primeira linha)
            int headerRowIndex = findHeaderRow(sheet);
            if (headerRowIndex < 0) {
                result.addError(
                        "Cabeçalho não encontrado na planilha. Verifique se a linha contém os nomes das colunas.");
                workbook.close();
                return result;
            }

            Row headerRow = sheet.getRow(headerRowIndex);
            if (headerRow == null) {
                result.addError("Cabeçalho não encontrado na planilha");
                workbook.close();
                return result;
            }

            Map<String, Integer> columnIndexMap = new HashMap<>();
            int companyCnpjColumnIndex = -1;
            String fixedCompanyCnpj = null;

            // Mapear colunas do cabeçalho
            for (int i = 0; i < headerRow.getLastCellNum(); i++) {
                Cell cell = headerRow.getCell(i);
                if (cell != null) {
                    String columnName = getCellValueAsString(cell).toLowerCase().trim();

                    // Verificar se é coluna de empresa (CNPJ)
                    if (columnName.contains("cnpj") && columnName.contains("empresa")) {
                        companyCnpjColumnIndex = i;
                        log.info("📋 Coluna CNPJ da empresa encontrada na coluna: {}", i);
                    }

                    // Mapear colunas de funcionário
                    for (Map.Entry<String, String> entry : COLUMN_MAPPING.entrySet()) {
                        if (columnName.contains(entry.getKey())) {
                            columnIndexMap.put(entry.getValue(), i);
                            log.debug("📋 Coluna '{}' mapeada para campo '{}' na posição {}",
                                    columnName, entry.getValue(), i);
                        }
                    }
                }
            }

            // Pré-escanear todos os CNPJs presentes na planilha e contar linhas válidas antes de gravar no banco
            fixedCompanyCnpj = findCompanyCnpjInSheet(sheet, headerRowIndex);
            Set<String> detectedFileCnpjs = new LinkedHashSet<>();
            if (fixedCompanyCnpj != null && !fixedCompanyCnpj.isBlank()) {
                detectedFileCnpjs.add(fixedCompanyCnpj);
            }
            int nonEmptyDataRows = 0;
            int totalRowsScan = sheet.getPhysicalNumberOfRows();
            for (int rIdx = headerRowIndex + 1; rIdx < totalRowsScan; rIdx++) {
                Row r = sheet.getRow(rIdx);
                if (r == null || isRowEmpty(r)) continue;
                nonEmptyDataRows++;
                if (companyCnpjColumnIndex != -1) {
                    String rowCnpjVal = getCellValueAsString(r.getCell(companyCnpjColumnIndex));
                    if (rowCnpjVal != null && !rowCnpjVal.isBlank() && extractDigits(rowCnpjVal).length() >= 11) {
                        detectedFileCnpjs.add(rowCnpjVal.trim());
                    }
                }
            }

            Company company = currentTenantCompany.orElse(null);

            if (company != null && !confirmCnpjMismatch && !detectedFileCnpjs.isEmpty()) {
                List<String> mismatches = UserCompanyResolver.findCnpjMismatches(company, detectedFileCnpjs);
                if (!mismatches.isEmpty()) {
                    workbook.close();
                    result.setRequiresCnpjConfirmation(true);
                    result.setTargetCompanyId(company.getId().toString());
                    result.setTargetCompanyName(company.getName());
                    result.setTargetCompanyCnpj(company.getCnpj());
                    result.setDetectedCnpjs(mismatches);
                    result.setPendingRecordsCount(nonEmptyDataRows);
                    result.addWarning(String.format(
                            "O CNPJ encontrado na planilha (%s) é diferente do CNPJ cadastrado para %s (%s). Confirme para importar na base selecionada.",
                            String.join(", ", mismatches),
                            company.getName(),
                            company.getCnpj() != null && !company.getCnpj().isBlank() ? company.getCnpj() : "sem CNPJ cadastrado"));
                    return result;
                }
            }

            if (company == null) {
                if (companyCnpjColumnIndex == -1 && (fixedCompanyCnpj == null || fixedCompanyCnpj.isEmpty())) {
                    result.addError(
                            "Coluna 'CNPJ Empresa' não encontrada na planilha. É necessário selecionar a empresa de destino ou informar uma coluna com o CNPJ da empresa.");
                    workbook.close();
                    return result;
                }
                Row firstDataRow = sheet.getRow(headerRowIndex + 1);
                if (firstDataRow == null) {
                    result.addError("Nenhum dado encontrado na planilha");
                    workbook.close();
                    return result;
                }
                String companyCnpj = (fixedCompanyCnpj != null && !fixedCompanyCnpj.isBlank())
                        ? fixedCompanyCnpj
                        : getCellValueAsString(firstDataRow.getCell(companyCnpjColumnIndex));
                if (companyCnpj == null || companyCnpj.trim().isEmpty()) {
                    result.addError("CNPJ da empresa não encontrado na primeira linha de dados");
                    workbook.close();
                    return result;
                }
                String normalizedCnpjLookup = companyCnpj.replaceAll("[^0-9]", "");
                List<Company> companies = companyRepository.findByNormalizedCnpj(normalizedCnpjLookup);
                if (companies.isEmpty()) {
                    result.addError("Empresa não encontrada no banco de dados com o CNPJ: " + companyCnpj +
                            " (Normalizado: " + normalizedCnpjLookup + ").");
                    workbook.close();
                    return result;
                }
                company = companies.get(0);
            }

            log.info("✅ Empresa selecionada para importação: {} (ID: {}, Sigla: {})",
                    company.getName(), company.getId(), company.getSigla());

            UUID previousTenant = com.z7design.fleet_manager.tenant.TenantContext.getCurrentTenant();
            if (company.getId() != null) {
                com.z7design.fleet_manager.tenant.TenantContext.setCurrentTenant(company.getId());
            }

            try {

            // Processar linhas de dados
            int totalRows = sheet.getPhysicalNumberOfRows();
            log.info("📊 Processando {} linhas de dados", totalRows - (headerRowIndex + 1));

            for (int rowIndex = headerRowIndex + 1; rowIndex < totalRows; rowIndex++) {
                Row row = sheet.getRow(rowIndex);
                if (row == null)
                    continue;

                try {
                    // Verificar se a linha tem dados
                    if (isRowEmpty(row))
                        continue;

                    // Criar DTO do funcionário a partir da linha vinculado estritamente à empresa selecionada
                    EmployeeDTO employeeDTO = createEmployeeDTOFromRow(row, columnIndexMap, company);

                    // Validar campos obrigatórios
                    if (employeeDTO.getName() == null || employeeDTO.getName().trim().isEmpty()) {
                        result.addWarning("Linha " + (rowIndex + 1) + ": Nome não informado. Ignorando linha.");
                        continue;
                    }

                    // Busca estritamente escopada pela empresa selecionada (isolamento multiempresa)
                    Optional<Employee> existingEmployee = Optional.empty();
                    UUID targetCompId = company.getId();
                    if (employeeDTO.getCpf() != null && !employeeDTO.getCpf().isBlank()) {
                        String normalizedCpf = employeeDTO.getCpf().replaceAll("[^0-9]", "");
                        existingEmployee = employeeRepository.findByCpfAndCompanyId(normalizedCpf, targetCompId);
                    }
                    if (existingEmployee.isEmpty() && employeeDTO.getEmail() != null && !employeeDTO.getEmail().isBlank()) {
                        existingEmployee = employeeRepository.findByEmail(employeeDTO.getEmail().trim())
                                .filter(e -> targetCompId == null || targetCompId.equals(e.getCompanyId()));
                    }
                    if (existingEmployee.isEmpty() && employeeDTO.getName() != null && !employeeDTO.getName().isBlank()) {
                        existingEmployee = employeeRepository.findByNameExactAndCompanyId(
                                employeeDTO.getName().trim(), targetCompId);
                    }

                    if (existingEmployee.isPresent()) {
                        log.info("⚠️ Funcionário já existe (id={}). Atualizando...", existingEmployee.get().getId());
                        employeeDTO.setId(existingEmployee.get().getId());
                        employeeService.update(existingEmployee.get().getId(), employeeDTO);
                        result.incrementUpdated();
                    } else {
                        // Criar novo funcionário
                        employeeService.create(employeeDTO);
                        result.incrementCreated();
                    }

                } catch (Exception e) {
                    log.error("âŒ Erro ao processar linha {}: {}", rowIndex + 1, e.getMessage(), e);
                    result.addError("Linha " + (rowIndex + 1) + ": " + e.getMessage());
                }
            }
            } finally {
                if (previousTenant != null) {
                    com.z7design.fleet_manager.tenant.TenantContext.setCurrentTenant(previousTenant);
                } else {
                    com.z7design.fleet_manager.tenant.TenantContext.clear();
                }
            }

            workbook.close();

            log.info("âœ… ImportaÃ§Ã£o concluÃ­da: {} criados, {} atualizados, {} erros",
                    result.getCreated(), result.getUpdated(), result.getErrors().size());

        } catch (org.springframework.security.access.AccessDeniedException ade) {
            throw ade;
        } catch (IOException e) {
            log.error("âŒ Erro ao ler arquivo Excel: {}", e.getMessage(), e);
            result.addError("Erro ao ler arquivo: " + e.getMessage());
        } catch (Exception e) {
            log.error("âŒ Erro inesperado na importaÃ§Ã£o: {}", e.getMessage(), e);
            result.addError("Erro inesperado: " + e.getMessage());
        }

        return result;
    }

    private EmployeeDTO createEmployeeDTOFromRow(Row row, Map<String, Integer> columnIndexMap, Company company) {
        EmployeeDTO dto = new EmployeeDTO();

        // Vincular empresa
        if (company != null) {
            EmployeeDTO.IdOnlyDTO companyDTO = new EmployeeDTO.IdOnlyDTO();
            companyDTO.setId(company.getId());
            companyDTO.setName(company.getName());
            dto.setCompany(companyDTO);
        }

        // Mapear campos da planilha
        for (Map.Entry<String, Integer> entry : columnIndexMap.entrySet()) {
            String fieldName = entry.getKey();
            int columnIndex = entry.getValue();

            Cell cell = row.getCell(columnIndex);
            if (cell == null)
                continue;

            String cellValue = getCellValueAsString(cell);
            if (cellValue == null || cellValue.trim().isEmpty())
                continue;

            try {
                switch (fieldName) {
                    case "name":
                        dto.setName(cellValue.trim());
                        break;
                    case "cpf": {
                        String rawCpf = cellValue.replaceAll("[^0-9]", "");
                        if (!rawCpf.isEmpty() && rawCpf.length() < 11) {
                            rawCpf = String.format("%011d", Long.parseLong(rawCpf));
                        }
                        dto.setCpf(rawCpf);
                        break;
                    }
                    case "rg":
                        dto.setRg(cellValue.trim());
                        break;
                    case "email":
                        dto.setEmail(cellValue.trim().toLowerCase());
                        break;
                    case "phone": {
                        String rawPhone = cellValue.replaceAll("[^0-9]", "");
                        dto.setPhone(rawPhone);
                        // dto.setPossuiWhatsapp(true);
                        break;
                    }
                    case "birthDate":
                        dto.setBirthDate(parseDate(cellValue));
                        break;
                    case "sexo":
                        dto.setSexo(normalizeSexo(cellValue));
                        break;
                    case "municipioNascimento":
                        dto.setMunicipioNascimento(cellValue.trim());
                        break;
                    case "estadoNascimento":
                        dto.setEstadoNascimento(
                                cellValue.trim().toUpperCase().substring(0, Math.min(2, cellValue.length())));
                        break;
                    case "grauInstrucao":
                        dto.setGrauInstrucao(cellValue.trim());
                        break;
                    case "matriculaEsocial":
                        dto.setMatriculaEsocial(cellValue.trim());
                        break;
                    case "enderecoRua": {
                        String street = cellValue.trim();
                        dto.setEnderecoRua(street);
                        if (dto.getAddress() == null) {
                            EmployeeDTO.AddressDTO addressDTO = new EmployeeDTO.AddressDTO();
                            addressDTO.setStreet(street);
                            dto.setAddress(addressDTO);
                        } else {
                            dto.getAddress().setStreet(street);
                        }
                        break;
                    }
                    case "enderecoNumero":
                        dto.setEnderecoNumero(cellValue.trim());
                        break;
                    case "enderecoComplemento":
                        dto.setEnderecoComplemento(cellValue.trim());
                        break;
                    case "enderecoBairro":
                        dto.setEnderecoBairro(cellValue.trim());
                        break;
                    case "enderecoCidade":
                        dto.setEnderecoCidade(cellValue.trim());
                        break;
                    case "enderecoEstado":
                        dto.setEnderecoEstado(
                                cellValue.trim().toUpperCase().substring(0, Math.min(2, cellValue.length())));
                        break;
                    case "enderecoCep": {
                        String rawCep = cellValue.replaceAll("[^0-9]", "");
                        if (!rawCep.isEmpty() && rawCep.length() < 8) {
                            rawCep = String.format("%08d", Long.parseLong(rawCep));
                        }
                        dto.setEnderecoCep(rawCep);
                        // dto.setCep(rawCep);
                        if (dto.getAddress() == null) {
                            EmployeeDTO.AddressDTO addressDTO = new EmployeeDTO.AddressDTO();
                            addressDTO.setZipCode(rawCep);
                            dto.setAddress(addressDTO);
                        } else {
                            dto.getAddress().setZipCode(rawCep);
                        }
                        break;
                    }
                    case "hireDate":
                        dto.setHireDate(parseDate(cellValue));
                        break;
                    case "registrationNumber":
                        dto.setRegistrationNumber(cellValue.trim());
                        break;
                    case "positionName": {
                        String positionName = cellValue.trim();
                        if (!positionName.isEmpty()) {
                            List<Position> posList = positionRepository.findAllByNameIgnoreCase(positionName);
                            Position position;
                            if (!posList.isEmpty()) {
                                position = posList.get(0);
                            } else {
                                Position created = new Position();
                                created.setName(positionName);
                                created.setDescription("Cargo criado automaticamente na importação de funcionários");
                                created.setBaseSalary(BigDecimal.ZERO);
                                position = positionRepository.save(created);
                            }
                            EmployeeDTO.PositionDTO positionDTO = new EmployeeDTO.PositionDTO();
                            positionDTO.setId(position.getId());
                            positionDTO.setName(position.getName());
                            dto.setPosition(positionDTO);
                            dto.setPositionDescription(position.getName());
                        }
                        break;
                    }
                    case "cnhNumber": {
                        String rawCnh = cellValue.replaceAll("[^0-9]", "");
                        if (!rawCnh.isEmpty() && rawCnh.length() < 11) {
                            rawCnh = String.format("%011d", Long.parseLong(rawCnh));
                        }
                        dto.setCnhNumber(rawCnh);
                        break;
                    }
                    case "status":
                        dto.setStatus(normalizeStatus(cellValue));
                        break;
                    case "nomePai":
                        dto.setNomePai(cellValue.trim());
                        break;
                    case "nomeMae":
                        dto.setNomeMae(cellValue.trim());
                        break;
                    case "maritalStatus":
                        dto.setMaritalStatus(normalizeMaritalStatus(cellValue));
                        break;
                    case "nationality":
                        dto.setNationality(cellValue.trim());
                        break;

                    // ---- Benefícios e Descontos ----
                    case "mensalidadePlanoSaude":
                        dto.setMensalidadePlanoSaude(parseDecimal(cellValue));
                        break;
                    case "coparticipacaoSaude":
                        dto.setCoparticipacaoSaude(parseDecimal(cellValue));
                        break;
                    case "planoOdontologico":
                        dto.setPlanoOdontologico(parseDecimal(cellValue));
                        break;
                    case "valeTransporte":
                        dto.setValeTransporte(parseDecimal(cellValue));
                        break;
                    case "descontoMultas":
                        dto.setDescontoMultas(parseDecimal(cellValue));
                        break;
                    case "descontoAvarias":
                        dto.setDescontoAvarias(parseDecimal(cellValue));
                        break;
                    case "valeAdiantamento":
                        dto.setValeAdiantamento(parseDecimal(cellValue));
                        break;
                    case "adicionalNoturno":
                        dto.setAdicionalNoturno(parseDecimal(cellValue));
                        break;
                    case "horasExtras50":
                        dto.setHorasExtras50(parseDecimal(cellValue));
                        break;
                    case "horasExtras60":
                        dto.setHorasExtras60(parseDecimal(cellValue));
                        break;
                    case "horasExtras100":
                        dto.setHorasExtras100(parseDecimal(cellValue));
                        break;

                    // ---- Afastamento ----
                    case "afastamento": {
                        LocalDate afastData = parseDate(cellValue);
                        if (afastData != null) {
                            dto.setAfastamentoData(afastData);
                            dto.setStatus("SUSPENDED");
                            dto.setAfastamentoMotivo("Afastamento importado via planilha");
                        } else if (!cellValue.trim().isEmpty()) {
                            dto.setAfastamentoMotivo(cellValue.trim());
                            dto.setStatus("SUSPENDED");
                        }
                        break;
                    }

                    // ---- Demissão ----
                    case "demissao": {
                        LocalDate demissaoData = parseDate(cellValue);
                        if (demissaoData != null) {
                            dto.setTerminationDate(demissaoData);
                            dto.setDataRescisao(demissaoData);
                            dto.setStatus("TERMINATED");
                        } else if (!cellValue.trim().isEmpty()) {
                            dto.setStatus("TERMINATED");
                        }
                        break;
                    }
                }
            } catch (Exception e) {
                log.warn("âš ï¸ Erro ao mapear campo '{}' com valor '{}': {}", fieldName, cellValue, e.getMessage());
            }
        }

        // Valores padrÃ£o
        if (dto.getStatus() == null || dto.getStatus().isEmpty()) {
            dto.setStatus("ACTIVE");
        }
        if (dto.getMaritalStatus() == null || dto.getMaritalStatus().isEmpty()) {
            dto.setMaritalStatus("SINGLE");
        }
        if (dto.getNationality() == null || dto.getNationality().isEmpty()) {
            dto.setNationality("Brasileiro");
        }

        // Criar objeto AddressDTO se houver dados de endereÃ§o
        if (dto.getEnderecoRua() != null || dto.getEnderecoNumero() != null ||
                dto.getEnderecoBairro() != null || dto.getEnderecoCidade() != null) {
            EmployeeDTO.AddressDTO address = new EmployeeDTO.AddressDTO();
            address.setStreet(dto.getEnderecoRua());
            address.setNumber(dto.getEnderecoNumero());
            address.setComplement(dto.getEnderecoComplemento());
            address.setNeighborhood(dto.getEnderecoBairro());
            address.setCity(dto.getEnderecoCidade());
            address.setState(dto.getEnderecoEstado());
            address.setZipCode(dto.getEnderecoCep());
            dto.setAddress(address);
        }

        return dto;
    }

    private String getCellValueAsString(Cell cell) {
        if (cell == null)
            return null;

        switch (cell.getCellType()) {
            case STRING:
                return cell.getStringCellValue();
            case NUMERIC:
                if (DateUtil.isCellDateFormatted(cell)) {
                    java.util.Date d = cell.getDateCellValue();
                    if (d != null) {
                        return new java.text.SimpleDateFormat("yyyy-MM-dd").format(d);
                    }
                    return null;
                } else {
                    // Evitar notaÃ§Ã£o cientÃ­fica
                    double numericValue = cell.getNumericCellValue();
                    if (numericValue == Math.floor(numericValue)) {
                        return String.valueOf((long) numericValue);
                    } else {
                        return String.valueOf(numericValue);
                    }
                }
            case BOOLEAN:
                return String.valueOf(cell.getBooleanCellValue());
            case FORMULA:
                try {
                    return cell.getStringCellValue();
                } catch (Exception e) {
                    return String.valueOf(cell.getNumericCellValue());
                }
            default:
                return null;
        }
    }

    private LocalDate parseDate(String dateStr) {
        if (dateStr == null || dateStr.trim().isEmpty())
            return null;

        String clean = dateStr.trim();
        // Se contiver horário (ex: "1990-01-13 00:00:00"), pegar apenas a data
        if (clean.contains(" ")) {
            String[] parts = clean.split("\\s+");
            if (parts.length > 0 && (parts[0].contains("-") || parts[0].contains("/"))) {
                clean = parts[0];
            }
        }

        // Tentar diferentes formatos de data
        String[] formats = {
                "yyyy-MM-dd",
                "dd/MM/yyyy",
                "d/M/yyyy",
                "dd-MM-yyyy",
                "dd.MM.yyyy",
                "yyyy/MM/dd",
                "MM/dd/yyyy"
        };

        for (String format : formats) {
            try {
                DateTimeFormatter formatter = DateTimeFormatter.ofPattern(format);
                return LocalDate.parse(dateStr.trim(), formatter);
            } catch (DateTimeParseException e) {
                // Tentar próximo formato
            }
        }

        log.warn("⚠️ Não foi possível fazer parse da data: {}", dateStr);
        return null;
    }

    private BigDecimal parseDecimal(String value) {
        if (value == null || value.trim().isEmpty()) return null;
        try {
            String v = value.trim().replaceAll("[^0-9,.]", "");
            if (v.contains(",") && v.contains(".")) {
                // pt-BR: 1.234,56 → remove ponto de milhar, troca vírgula por ponto
                v = v.replace(".", "").replace(",", ".");
            } else if (v.contains(",")) {
                v = v.replace(",", ".");
            }
            return new BigDecimal(v);
        } catch (NumberFormatException e) {
            log.warn("⚠️ Não foi possível converter para decimal: {}", value);
            return null;
        }
    }

    private String normalizeSexo(String sexo) {
        if (sexo == null)
            return null;
        String normalized = sexo.trim().toUpperCase();
        if (normalized.contains("MASCULINO") || normalized.contains("M") || normalized.contains("HOMEM")) {
            return "MASCULINO";
        } else if (normalized.contains("FEMININO") || normalized.contains("F") || normalized.contains("MULHER")) {
            return "FEMININO";
        } else {
            return "OUTRO";
        }
    }

    private String normalizeStatus(String status) {
        if (status == null)
            return "ACTIVE";
        String normalized = status.trim().toUpperCase();
        if (normalized.contains("ATIVO") || normalized.contains("ACTIVE")) {
            return "ACTIVE";
        } else if (normalized.contains("INATIVO") || normalized.contains("INACTIVE")) {
            return "INACTIVE";
        } else if (normalized.contains("DEMITIDO") || normalized.contains("TERMINATED")) {
            return "TERMINATED";
        }
        return "ACTIVE";
    }

    private String normalizeMaritalStatus(String status) {
        if (status == null)
            return "SINGLE";
        String normalized = status.trim().toUpperCase();
        if (normalized.contains("SOLTEIRO") || normalized.contains("SINGLE")) {
            return "SINGLE";
        } else if (normalized.contains("CASADO") || normalized.contains("MARRIED")) {
            return "MARRIED";
        } else if (normalized.contains("DIVORCIADO") || normalized.contains("DIVORCED")) {
            return "DIVORCED";
        } else if (normalized.contains("VIÃšVO") || normalized.contains("WIDOWED")) {
            return "WIDOWED";
        }
        return "SINGLE";
    }

    private boolean isRowEmpty(Row row) {
        if (row == null)
            return true;
        for (int i = 0; i < row.getLastCellNum(); i++) {
            Cell cell = row.getCell(i);
            if (cell != null && cell.getCellType() != CellType.BLANK) {
                String value = getCellValueAsString(cell);
                if (value != null && !value.trim().isEmpty()) {
                    return false;
                }
            }
        }
        return true;
    }

    private int findHeaderRow(Sheet sheet) {
        int maxRow = Math.min(20, sheet.getLastRowNum());
        int bestRow = -1;
        int bestScore = 0;
        for (int rowIndex = 0; rowIndex <= maxRow; rowIndex++) {
            Row row = sheet.getRow(rowIndex);
            if (row == null || isRowEmpty(row))
                continue;
            int score = countHeaderMatches(row);
            if (score > bestScore) {
                bestScore = score;
                bestRow = rowIndex;
            }
        }
        return bestScore >= 2 ? bestRow : -1;
    }

    private int countHeaderMatches(Row row) {
        int score = 0;
        for (int i = 0; i < row.getLastCellNum(); i++) {
            Cell cell = row.getCell(i);
            if (cell == null)
                continue;
            String columnName = getCellValueAsString(cell);
            if (columnName == null)
                continue;
            String normalized = columnName.toLowerCase().trim();
            if (normalized.contains("cnpj") && normalized.contains("empresa")) {
                score += 2;
                continue;
            }
            for (String key : COLUMN_MAPPING.keySet()) {
                if (normalized.contains(key)) {
                    score += 1;
                    break;
                }
            }
        }
        return score;
    }

    private String findCompanyCnpjInSheet(Sheet sheet, int headerRowIndex) {
        int maxRow = Math.min(headerRowIndex, sheet.getLastRowNum());
        for (int rowIndex = 0; rowIndex <= maxRow; rowIndex++) {
            Row row = sheet.getRow(rowIndex);
            if (row == null)
                continue;
            for (int cellIndex = 0; cellIndex < row.getLastCellNum(); cellIndex++) {
                Cell cell = row.getCell(cellIndex);
                if (cell == null)
                    continue;
                String value = getCellValueAsString(cell);
                if (value == null)
                    continue;
                String normalized = value.toLowerCase();
                if (normalized.contains("cnpj")) {
                    String extracted = extractDigits(value);
                    if (extracted.length() >= 14) {
                        return extracted;
                    }
                    Cell nextCell = row.getCell(cellIndex + 1);
                    String nextValue = getCellValueAsString(nextCell);
                    String nextDigits = extractDigits(nextValue);
                    if (nextDigits.length() >= 14) {
                        return nextDigits;
                    }
                }
            }
        }
        return null;
    }

    private String extractDigits(String value) {
        if (value == null)
            return "";
        return value.replaceAll("[^0-9]", "");
    }

    public static class ImportResult {
        private int created = 0;
        private int updated = 0;
        private List<String> errors = new ArrayList<>();
        private List<String> warnings = new ArrayList<>();
        private boolean requiresCnpjConfirmation = false;
        private String targetCompanyId;
        private String targetCompanyName;
        private String targetCompanyCnpj;
        private List<String> detectedCnpjs = new ArrayList<>();
        private int pendingRecordsCount = 0;

        public boolean isRequiresCnpjConfirmation() {
            return requiresCnpjConfirmation;
        }

        public void setRequiresCnpjConfirmation(boolean requiresCnpjConfirmation) {
            this.requiresCnpjConfirmation = requiresCnpjConfirmation;
        }

        public String getTargetCompanyId() {
            return targetCompanyId;
        }

        public void setTargetCompanyId(String targetCompanyId) {
            this.targetCompanyId = targetCompanyId;
        }

        public String getTargetCompanyName() {
            return targetCompanyName;
        }

        public void setTargetCompanyName(String targetCompanyName) {
            this.targetCompanyName = targetCompanyName;
        }

        public String getTargetCompanyCnpj() {
            return targetCompanyCnpj;
        }

        public void setTargetCompanyCnpj(String targetCompanyCnpj) {
            this.targetCompanyCnpj = targetCompanyCnpj;
        }

        public List<String> getDetectedCnpjs() {
            return detectedCnpjs;
        }

        public void setDetectedCnpjs(List<String> detectedCnpjs) {
            this.detectedCnpjs = detectedCnpjs;
        }

        public int getPendingRecordsCount() {
            return pendingRecordsCount;
        }

        public void setPendingRecordsCount(int pendingRecordsCount) {
            this.pendingRecordsCount = pendingRecordsCount;
        }

        public void incrementCreated() {
            created++;
        }

        public void incrementUpdated() {
            updated++;
        }

        public void addError(String error) {
            errors.add(error);
        }

        public void addWarning(String warning) {
            warnings.add(warning);
        }

        public int getCreated() {
            return created;
        }

        public int getUpdated() {
            return updated;
        }

        public List<String> getErrors() {
            return errors;
        }

        public List<String> getWarnings() {
            return warnings;
        }

        public boolean isSuccess() {
            return errors.isEmpty() && (created > 0 || updated > 0);
        }

        public String getSummary() {
            return String.format("Criados: %d, Atualizados: %d, Erros: %d, Avisos: %d",
                    created, updated, errors.size(), warnings.size());
        }
    }
}
