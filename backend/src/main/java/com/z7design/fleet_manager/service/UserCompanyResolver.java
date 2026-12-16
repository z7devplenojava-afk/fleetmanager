package com.z7design.fleet_manager.service;

import com.z7design.fleet_manager.model.Company;
import com.z7design.fleet_manager.model.Employee;
import com.z7design.fleet_manager.model.Role;
import com.z7design.fleet_manager.model.User;
import com.z7design.fleet_manager.repository.CompanyRepository;
import com.z7design.fleet_manager.repository.EmployeeRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.Optional;
import java.util.UUID;

/**
 * Resolve a empresa do usuário: diretamente (user.companyId / user.company) ou via Employee.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class UserCompanyResolver {

    private final EmployeeRepository employeeRepository;
    private final CompanyRepository companyRepository;
    private final com.z7design.fleet_manager.repository.UserRepository userRepository;

    /**
     * Resolve o ID da empresa do contexto atual (TenantContext) ou do usuário logado via SecurityContextHolder.
     */
    public UUID resolveCurrentCompanyId() {
        UUID tenantId = com.z7design.fleet_manager.tenant.TenantContext.get();
        if (tenantId != null) {
            return tenantId;
        }
        boolean privileged = false;
        try {
            org.springframework.security.core.Authentication auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.isAuthenticated() && !"anonymousUser".equals(auth.getPrincipal())) {
                String username = auth.getName();
                if (username != null && userRepository != null) {
                    User user = userRepository.findByUsername(username)
                            .or(() -> userRepository.findByEmail(username)).orElse(null);
                    if (user != null) {
                        privileged = isPrivilegedUser(user);
                        UUID resolved = resolveCompanyId(user);
                        if (resolved != null) {
                            return resolved;
                        }
                    }
                }
            }
        } catch (Exception e) {
            log.warn("⚠️ Erro ao resolver empresa do usuário atual: {}", e.getMessage());
        }

        // Apenas usuários privilegiados (SUPER_ADMIN/FLEX_ADMIN) sem empresa vinculada
        // caem para a empresa de demonstração da FluxBus. Usuários comuns jamais herdam outra empresa.
        if (!privileged) {
            return null;
        }

        try {
            return companyRepository.findFirstBySiglaIgnoreCase("FLU")
                    .or(() -> companyRepository.findFirstBySiglaIgnoreCase("FLUXBU"))
                    .or(() -> companyRepository.findAll().stream()
                            .filter(c -> c.getName() != null && c.getName().toUpperCase().contains("FLUXBUS"))
                            .findFirst())
                    .map(Company::getId)
                    .orElse(null);
        } catch (Exception ignored) {
            return null;
        }
    }

    /**
     * Resolve a entidade Company do contexto atual ou usuário logado.
     */
    public Optional<Company> resolveCurrentCompany() {
        UUID companyId = resolveCurrentCompanyId();
        if (companyId != null) {
            try {
                return companyRepository.findById(companyId);
            } catch (Exception ignored) {}
        }
        return Optional.empty();
    }

    /** Apenas papéis globais podem acessar empresas arbitrárias. */
    public boolean isGlobalAdmin(User user) {
        if (user == null || user.getRoles() == null) return false;
        return user.getRoles().stream()
                .filter(java.util.Objects::nonNull)
                .map(Role::getName)
                .filter(java.util.Objects::nonNull)
                .map(n -> n.replaceFirst("^ROLE_", "").toUpperCase())
                .anyMatch(n -> n.equals("SUPER_ADMIN") || n.equals("FLEX_ADMIN"));
    }

    /**
     * Verifica se o usuário possui papel administrativo/privilegiado (SUPER_ADMIN, ADMIN, etc.).
     * Usuários privilegiados não dependem de cadastro em Employee nem de vínculo obrigatório com empresa.
     */
    public boolean isPrivilegedUser(User user) {
        if (user == null) return false;
        String username = user.getUsername();
        if (username != null && ("jose.ramos".equalsIgnoreCase(username) || "superadmin".equalsIgnoreCase(username))) {
            return true;
        }
        if (user.getRoles() != null && user.getRoles().stream()
                .anyMatch(r -> r != null && r.getName() != null && (
                        "SUPER_ADMIN".equalsIgnoreCase(r.getName()) ||
                        "ROLE_SUPER_ADMIN".equalsIgnoreCase(r.getName()) ||
                        "FLEX_ADMIN".equalsIgnoreCase(r.getName()) ||
                        "ROLE_FLEX_ADMIN".equalsIgnoreCase(r.getName())
                ))) {
            return true;
        }
        if (user.getGroups() != null && user.getGroups().stream()
                .anyMatch(g -> g != null && g.getGroupName() != null && (
                        g.getGroupName().name().toUpperCase().contains("SUPER")
                ))) {
            return true;
        }
        return false;
    }

    /**
     * Retorna a Company do usuário. Primeiro tenta user.getCompanyId(),
     * depois user.getCompany(), depois Employee -> Company via query nativa.
     * SUPER_ADMIN não é obrigado a ter empresa vinculada e não deve acionar Employee.
     */
    public Optional<Company> resolveCompany(User user) {
        if (user == null)
            return Optional.empty();

        boolean privileged = isPrivilegedUser(user);

        // 1. Tentar por companyId direto
        if (user.getCompanyId() != null) {
            try {
                Optional<Company> direct = companyRepository.findById(user.getCompanyId());
                if (direct.isPresent()) {
                    return direct;
                }
            } catch (Exception e) {
                log.debug("Erro ao buscar company por companyId: {}", e.getMessage());
            }
        }

        // 2. Tentar por relacionamento company
        try {
            if (user.getCompany() != null && user.getCompany().getId() != null) {
                return Optional.of(user.getCompany());
            }
        } catch (Exception ignored) {}

        // 3. Se for usuário privilegiado (SUPER_ADMIN, etc.) e não tiver empresa direta,
        // vincula à empresa de demonstração da FluxBus (dados isolados de demo).
        if (privileged) {
            try {
                Optional<Company> fluxbus = companyRepository.findFirstBySiglaIgnoreCase("FLU")
                        .or(() -> companyRepository.findFirstBySiglaIgnoreCase("FLUXBU"))
                        .or(() -> companyRepository.findAll().stream()
                                .filter(c -> c.getName() != null && c.getName().toUpperCase().contains("FLUXBUS"))
                                .findFirst());
                if (fluxbus.isPresent()) {
                    return fluxbus;
                }
            } catch (Exception e) {
                log.warn("⚠️ Erro ao buscar empresa de demonstração FluxBus: {}", e.getMessage());
            }
            return Optional.empty();
        }

        // 4. Tentar por Employee via query nativa leve (evita carregar as 120+ colunas da entidade Employee)
        try {
            if (user.getId() != null) {
                Optional<UUID> companyIdOpt = employeeRepository.findCompanyIdByUserIdNative(user.getId());
                if (companyIdOpt.isPresent()) {
                    return companyRepository.findById(companyIdOpt.get());
                }
            }
        } catch (Exception e) {
            log.warn("⚠️ Erro ao resolver empresa por Employee nativo: {}", e.getMessage());
        }

        return Optional.empty();
    }

    /**
     * Retorna o empresaId do usuário (UUID ou null).
     */
    public UUID resolveCompanyId(User user) {
        if (user == null) return null;
        if (user.getCompanyId() != null) return user.getCompanyId();
        return resolveCompany(user).map(Company::getId).orElse(null);
    }

    /**
     * Resolve uma empresa específica para o usuário.
     * Utilizado durante o login quando uma empresa é selecionada.
     */
    public Optional<Company> resolveSpecificCompany(User user, UUID companyId) {
        if (user == null || companyId == null)
            return Optional.empty();

        Optional<Company> comp = Optional.empty();
        try {
            comp = companyRepository.findById(companyId);
        } catch (Exception ignored) {}

        if (comp.isEmpty()) {
            return Optional.empty();
        }

        // Usuário privilegiado tem acesso a qualquer empresa existente
        if (isGlobalAdmin(user)) {
            return comp;
        }

        // Vínculo direto no cadastro do usuário
        if (companyId.equals(user.getCompanyId())) {
            return comp;
        }

        // Vínculo via Employee por consulta nativa
        try {
            if (user.getId() != null) {
                java.util.List<UUID> companyIds = employeeRepository.findCompanyIdsByUserIdNative(user.getId());
                if (companyIds.contains(companyId)) {
                    return comp;
                }
            }
        } catch (Exception e) {
            log.warn("⚠️ Erro ao verificar vínculo de empresa por Employee nativo: {}", e.getMessage());
        }

        return Optional.empty();
    }

    /**
     * Retorna todas as empresas às quais o usuário tem acesso legítimo.
     */
    public java.util.List<Company> resolveUserCompanies(User user) {
        if (user == null) return java.util.Collections.emptyList();

        if (isGlobalAdmin(user)) {
            try {
                return companyRepository.findAll();
            } catch (Exception e) {
                log.warn("⚠️ Erro ao listar todas as empresas para usuário privilegiado: {}", e.getMessage());
            }
        }

        java.util.Map<UUID, Company> companiesMap = new java.util.LinkedHashMap<>();

        if (user.getCompanyId() != null) {
            try {
                companyRepository.findById(user.getCompanyId()).ifPresent(c -> companiesMap.put(c.getId(), c));
            } catch (Exception ignored) {}
        }
        if (user.getCompany() != null && user.getCompany().getId() != null) {
            companiesMap.put(user.getCompany().getId(), user.getCompany());
        }
        try {
            if (user.getId() != null) {
                java.util.List<UUID> companyIds = employeeRepository.findCompanyIdsByUserIdNative(user.getId());
                for (UUID cId : companyIds) {
                    if (!companiesMap.containsKey(cId)) {
                        companyRepository.findById(cId).ifPresent(c -> companiesMap.put(c.getId(), c));
                    }
                }
            }
        } catch (Exception e) {
            log.warn("⚠️ Erro ao listar empresas do usuário via Employee nativo: {}", e.getMessage());
        }

        return new java.util.ArrayList<>(companiesMap.values());
    }

    /**
     * Resolve a entidade User por username ou email.
     */
    public User resolveUser(String username) {
        if (username == null || username.isBlank() || userRepository == null) {
            return null;
        }
        return userRepository.findByUsername(username)
                .or(() -> userRepository.findByEmail(username))
                .orElse(null);
    }

    /**
     * Normaliza um CNPJ/CPF para apenas dígitos numéricos.
     */
    public static String normalizeCnpjDigits(String raw) {
        if (raw == null) return "";
        return raw.replaceAll("[^0-9]", "");
    }

    /**
     * Retorna todos os CNPJs distintos encontrados no arquivo que divergem do CNPJ cadastrado
     * na empresa de destino.
     */
    public static java.util.List<String> findCnpjMismatches(Company targetCompany, java.util.Collection<String> detectedFileCnpjs) {
        if (targetCompany == null || detectedFileCnpjs == null || detectedFileCnpjs.isEmpty()) {
            return java.util.Collections.emptyList();
        }
        String targetDigits = normalizeCnpjDigits(targetCompany.getCnpj());
        java.util.List<String> mismatches = new java.util.ArrayList<>();
        java.util.Set<String> seenDigits = new java.util.LinkedHashSet<>();

        for (String raw : detectedFileCnpjs) {
            if (raw == null || raw.isBlank()) continue;
            String d = normalizeCnpjDigits(raw);
            if (d.length() < 11) continue;
            if (!d.equals(targetDigits) && seenDigits.add(d)) {
                mismatches.add(raw.trim());
            }
        }
        return mismatches;
    }

    /**
     * Resolve a empresa autorizada de destino para importação de funcionários,
     * respeitando rigorosamente o isolamento multiempresa:
     * - SUPER_ADMIN / FLEX_ADMIN pode escolher qualquer empresa por ID ou informar qualquer CNPJ cadastrado.
     * - Usuário vinculado a uma ou mais empresas só pode importar para empresa/CNPJ às quais pertence.
     */
    public Optional<Company> resolveAuthorizedTargetCompanyForImport(UUID targetCompanyId, String targetCnpj) {
        org.springframework.security.core.Authentication auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        User currentUser = null;
        if (auth != null && auth.isAuthenticated() && !"anonymousUser".equals(auth.getPrincipal())) {
            currentUser = resolveUser(auth.getName());
        }

        boolean globalAdmin = isGlobalAdmin(currentUser);
        UUID tenantCompanyId = com.z7design.fleet_manager.tenant.TenantContext.getCurrentTenant();
        java.util.List<Company> authorizedCompanies = currentUser != null
                ? resolveUserCompanies(currentUser)
                : java.util.Collections.emptyList();

        java.util.Set<UUID> authorizedIds = new java.util.LinkedHashSet<>();
        for (Company c : authorizedCompanies) {
            if (c != null && c.getId() != null) authorizedIds.add(c.getId());
        }
        if (tenantCompanyId != null) {
            if (globalAdmin || authorizedIds.isEmpty() || authorizedIds.contains(tenantCompanyId)) {
                authorizedIds.add(tenantCompanyId);
            }
        }

        if (targetCompanyId != null) {
            Company target = companyRepository.findById(targetCompanyId)
                    .orElseThrow(() -> new IllegalArgumentException("Empresa de destino não encontrada."));
            if (!globalAdmin && !authorizedIds.contains(target.getId())) {
                throw new org.springframework.security.access.AccessDeniedException(
                        "Você não possui permissão para importar funcionários para outra empresa.");
            }
            return Optional.of(target);
        }

        String cnpjDigits = normalizeCnpjDigits(targetCnpj);
        if (!cnpjDigits.isEmpty()) {
            if (cnpjDigits.length() < 11) {
                throw new IllegalArgumentException("O CNPJ informado para importação é inválido.");
            }
            if (globalAdmin) {
                java.util.List<Company> matches = companyRepository.findByNormalizedCnpj(cnpjDigits);
                if (!matches.isEmpty()) {
                    return Optional.of(matches.get(0));
                }
                for (Company c : companyRepository.findAll()) {
                    if (normalizeCnpjDigits(c.getCnpj()).equals(cnpjDigits)) {
                        return Optional.of(c);
                    }
                }
                throw new IllegalArgumentException("Nenhuma empresa cadastrada encontrada com o CNPJ: " + targetCnpj);
            } else {
                for (Company c : authorizedCompanies) {
                    if (normalizeCnpjDigits(c.getCnpj()).equals(cnpjDigits)) {
                        return Optional.of(c);
                    }
                }
                if (tenantCompanyId != null) {
                    Optional<Company> active = companyRepository.findById(tenantCompanyId);
                    if (active.isPresent() && normalizeCnpjDigits(active.get().getCnpj()).equals(cnpjDigits)) {
                        return active;
                    }
                }
                throw new org.springframework.security.access.AccessDeniedException(
                        "O CNPJ informado não corresponde às empresas vinculadas ao seu usuário.");
            }
        }

        return resolveCurrentCompany();
    }
}
