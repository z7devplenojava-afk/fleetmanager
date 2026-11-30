package com.z7design.fleet_manager.controller;

import com.z7design.fleet_manager.dto.UpdateUserFunctionalitiesRequest;
import com.z7design.fleet_manager.dto.UserFunctionalityDTO;
import com.z7design.fleet_manager.model.Role;
import com.z7design.fleet_manager.model.User;
import com.z7design.fleet_manager.repository.UserRepository;
import com.z7design.fleet_manager.service.UserFunctionalityService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

/** Funcionalidades habilitadas por usuário (configuradas pelo administrador da empresa). */
@RestController
@RequestMapping("/api/users/{userId}/functionalities")
@RequiredArgsConstructor
@PreAuthorize("hasAnyAuthority('SUPER_ADMIN','ROLE_SUPER_ADMIN','ADMIN','ROLE_ADMIN','COMPANY_ADMIN','ROLE_COMPANY_ADMIN')")
public class UserFunctionalityController {

    private final UserFunctionalityService service;
    private final UserRepository userRepository;

    @GetMapping
    public ResponseEntity<List<UserFunctionalityDTO>> list(@PathVariable("userId") UUID userId) {
        User target = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Usuário não encontrado"));
        List<String> roles = target.getRoles() == null ? List.of()
                : target.getRoles().stream().filter(java.util.Objects::nonNull)
                        .map(Role::getName).collect(Collectors.toList());
        return ResponseEntity.ok(service.getFunctionalities(userId, roles));
    }

    @PutMapping
    public ResponseEntity<List<UserFunctionalityDTO>> update(@PathVariable("userId") UUID userId,
            @RequestBody UpdateUserFunctionalitiesRequest request,
            @AuthenticationPrincipal User admin) {
        User target = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Usuário não encontrado"));
        List<String> roles = target.getRoles() == null ? List.of()
                : target.getRoles().stream().filter(java.util.Objects::nonNull)
                        .map(Role::getName).collect(Collectors.toList());
        return ResponseEntity.ok(service.saveFunctionalities(
                userId, roles, request.getEnabled() == null ? java.util.Map.of() : request.getEnabled(), admin));
    }
}
