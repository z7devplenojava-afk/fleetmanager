package com.z7design.fleet_manager.model;

import org.junit.jupiter.api.Test;
import org.springframework.security.core.GrantedAuthority;

import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Perfil escolhido no login limita as autorizações efetivas do usuário. */
class UserProfileAuthoritiesTest {

    @Test
    void perfilAtivoRestringeAutorizacoesAsRolesSelecionada() {
        Role motorista = Role.builder().name("MOTORISTA")
                .permissions(Set.of(Permission.builder().name("FLEET_READ").build()))
                .build();
        Role encarregado = Role.builder().name("ENCARREGADO_DE_TRANSPORTES")
                .permissions(Set.of(Permission.builder().name("TRAFFIC_MANAGEMENT_WRITE").build()))
                .build();

        User user = new User();
        user.setId(UUID.randomUUID());
        user.setRoles(new LinkedHashSet<>(Set.of(motorista, encarregado)));

        Collection<? extends GrantedAuthority> asDriver = user.getAuthoritiesForRole("MOTORISTA");
        Set<String> names = asDriver.stream().map(GrantedAuthority::getAuthority).collect(Collectors.toSet());

        assertTrue(names.contains("MOTORISTA"));
        assertTrue(names.contains("ROLE_MOTORISTA"));
        assertTrue(names.contains("FLEET_READ"));
        assertFalse(names.contains("ENCARREGADO_DE_TRANSPORTES"),
                "Role não selecionada não pode ser autorizada");
        assertFalse(names.contains("TRAFFIC_MANAGEMENT_WRITE"),
                "Permissão da outra role não pode ser autorizada");
    }

    @Test
    void tokenSemPerfilAtivoMantemTodasAsAutorizacoes() {
        Role motorista = Role.builder().name("MOTORISTA").build();
        Role admin = Role.builder().name("ADMIN").build();
        User user = new User();
        user.setId(UUID.randomUUID());
        user.setRoles(new LinkedHashSet<>(Set.of(motorista, admin)));

        Set<String> names = user.getAuthoritiesForRole(null).stream()
                .map(GrantedAuthority::getAuthority).collect(Collectors.toSet());

        assertTrue(names.contains("MOTORISTA"));
        assertTrue(names.contains("ADMIN"));
    }
}
