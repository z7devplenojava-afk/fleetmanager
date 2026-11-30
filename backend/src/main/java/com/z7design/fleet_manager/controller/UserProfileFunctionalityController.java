package com.z7design.fleet_manager.controller;

import com.z7design.fleet_manager.dto.UserFunctionalityDTO;
import com.z7design.fleet_manager.model.Role;
import com.z7design.fleet_manager.model.User;
import com.z7design.fleet_manager.service.UserFunctionalityService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Objects;
import java.util.stream.Collectors;

/** Funcionalidades efetivamente habilitadas para o usuário logado. */
@RestController
@RequestMapping("/api/profile")
@RequiredArgsConstructor
@PreAuthorize("isAuthenticated()")
public class UserProfileFunctionalityController {

    private final UserFunctionalityService service;

    @GetMapping("/functionalities")
    public ResponseEntity<List<UserFunctionalityDTO>> getMyFunctionalities(
            @AuthenticationPrincipal User user) {
        if (user == null) {
            return ResponseEntity.ok(List.of());
        }
        List<String> roles = user.getRoles() == null ? List.of()
                : user.getRoles().stream().filter(Objects::nonNull)
                        .map(Role::getName).collect(Collectors.toList());
        List<UserFunctionalityDTO> all = service.getFunctionalities(user.getId(), roles);
        return ResponseEntity.ok(all.stream()
                .filter(UserFunctionalityDTO::isEnabled)
                .collect(Collectors.toList()));
    }
}
