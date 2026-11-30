package com.z7design.fleet_manager.service;

import com.z7design.fleet_manager.dto.UserFunctionalityDTO;
import com.z7design.fleet_manager.model.User;
import com.z7design.fleet_manager.model.UserCustomPermission;
import com.z7design.fleet_manager.repository.UserCustomPermissionRepository;
import com.z7design.fleet_manager.repository.UserRepository;
import com.z7design.fleet_manager.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Habilitação de funcionalidades por usuário.
 * O catálogo vem do perfil (role) e todas as funcionalidades vêm habilitadas por padrão;
 * o administrador da empresa pode desabilitar as que o usuário não deve ver.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class UserFunctionalityService {

    private static final String KEY_PREFIX = "FUNC_";

    private final RoleFunctionalityService roleFunctionalityService;
    private final UserCustomPermissionRepository customPermissionRepository;
    private final UserRepository userRepository;

    public List<UserFunctionalityDTO> getFunctionalities(UUID userId, List<String> roles) {
        Map<String, Boolean> overrides = customPermissionRepository.findAllByUserId(userId).stream()
                .filter(p -> p.getPermissionKey() != null && p.getPermissionKey().startsWith(KEY_PREFIX))
                .collect(Collectors.toMap(
                        p -> p.getPermissionKey().substring(KEY_PREFIX.length()),
                        p -> Boolean.TRUE.equals(p.getEnabled()),
                        (a, b) -> b));

        List<UserFunctionalityDTO> result = new ArrayList<>();
        if (roles != null) {
            // Perfis com nomes diferentes mas catálogo idêntico (ex.: GESTOR_DE_TRAFEGO
            // e ENCARREGADO_DE_TRANSPORTES) são normalizados para um único grupo.
            // Sem isso o mesmo id aparece várias vezes e a UI gera keys duplicadas.
            Set<String> canonicalRoles = new LinkedHashSet<>();
            for (String role : roles) {
                if (role == null || role.isBlank())
                    continue;
                canonicalRoles.add(canonicalRole(role));
            }
            for (String roleName : canonicalRoles) {
                Map<String, RoleFunctionalityService.Functionality> byId = new LinkedHashMap<>();
                for (RoleFunctionalityService.Functionality f
                        : roleFunctionalityService.getFunctionalitiesForRole(roleName)) {
                    if (f != null && f.getId() != null) {
                        byId.putIfAbsent(f.getId(), f);
                    }
                }
                for (RoleFunctionalityService.Functionality f : byId.values()) {
                    result.add(UserFunctionalityDTO.builder()
                            .id(f.getId())
                            .name(f.getName())
                            .description(f.getDescription())
                            .icon(f.getIcon())
                            .route(f.getRoute())
                            .category(f.getCategory())
                            .role(roleName)
                            .order(f.getOrder())
                            .enabled(overrides.getOrDefault(f.getId(), true))
                            .build());
                }
            }
        }

        return result.stream()
                .sorted(Comparator.comparing(UserFunctionalityDTO::getRole)
                        .thenComparingInt(UserFunctionalityDTO::getOrder))
                .collect(Collectors.toList());
    }

    @Transactional
    public List<UserFunctionalityDTO> saveFunctionalities(UUID userId, List<String> roles,
            Map<String, Boolean> enabledByKey, User admin) {
        User target = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Usuário não encontrado"));
        validateTenantAccess(target, admin);

        Set<String> validKeys = getFunctionalities(userId, roles).stream()
                .map(UserFunctionalityDTO::getId).collect(Collectors.toSet());

        List<UserCustomPermission> existing = customPermissionRepository.findAllByUserId(userId).stream()
                .filter(p -> p.getPermissionKey() != null && p.getPermissionKey().startsWith(KEY_PREFIX))
                .collect(Collectors.toList());
        customPermissionRepository.deleteAll(existing);

        List<UserCustomPermission> toSave = new ArrayList<>();
        for (Map.Entry<String, Boolean> entry : enabledByKey.entrySet()) {
            if (!validKeys.contains(entry.getKey()))
                continue;
            toSave.add(UserCustomPermission.builder()
                    .user(target)
                    .permissionKey(KEY_PREFIX + entry.getKey())
                    .enabled(Boolean.TRUE.equals(entry.getValue()))
                    .grantedBy(admin)
                    .grantedAt(LocalDateTime.now())
                    .build());
        }
        customPermissionRepository.saveAll(toSave);

        log.info("Funcionalidades do usuário {} atualizadas por {}: {}", userId,
                admin != null ? admin.getUsername() : "sistema", enabledByKey.size());
        return getFunctionalities(userId, roles);
    }

    /** Permissões customizadas ativas (funcionalidades) para carregar na sessão. */
    public Map<String, Boolean> getEnabledFunctionalityKeys(UUID userId) {
        return customPermissionRepository.findAllByUserId(userId).stream()
                .filter(p -> p.getPermissionKey() != null && p.getPermissionKey().startsWith(KEY_PREFIX))
                .collect(Collectors.toMap(
                        p -> p.getPermissionKey().substring(KEY_PREFIX.length()),
                        p -> Boolean.TRUE.equals(p.getEnabled()),
                        (a, b) -> b));
    }

    /** Agrupa apelidos de perfis que compartilham o mesmo catálogo de funcionalidades. */
    private String canonicalRole(String role) {
        String name = role.trim().toUpperCase(java.util.Locale.ROOT);
        if (name.startsWith("ROLE_")) {
            name = name.substring(5);
        }
        return switch (name) {
            case "DRIVER" -> "MOTORISTA";
            case "GESTOR_TRAFEGO", "GESTOR_DE_TRAFEGO", "ENCARREGADO_DE_TRANSPORTES",
                    "ENCARREGADO_TRANSPORTES", "ENCARREGADO_DE_TRAFEGO", "ENCARREGADO_TRAFEGO" -> "GESTOR_TRAFEGO";
            case "GESTOR_DE_MANUTENCAO", "ENCARREGADO_DE_MANUTENCAO" -> "MANUTENCAO";
            default -> name;
        };
    }

    private void validateTenantAccess(User target, User admin) {
        UUID tenant = TenantContext.get();
        boolean privileged = admin != null && admin.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().contains("SUPER_ADMIN"));
        if (tenant != null && !privileged && target.getCompanyId() != null && !tenant.equals(target.getCompanyId())) {
            throw new IllegalArgumentException("Usuário de outra empresa");
        }
    }
}
