package com.z7design.fleet_manager.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.util.List;

@Data
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class UserResponse {
    private String id;
    private String username;
    private String email;
    private String fullName;
    private List<String> roles;
    private List<String> customPermissions; // Permissões customizadas concedidas pelo SUPER_ADMIN
    private java.util.Map<String, Boolean> enabledFunctionalities; // Funcionalidades habilitadas pelo administrador
    private java.util.UUID employeeId;
    private String position;
    private String department;
    private Boolean isDriver;
    private Boolean requirePasswordChange;
    private Boolean firstAccessCompleted;
    private java.util.UUID passengerId;
    private java.util.UUID clientId;
    private String clientName;
    private String passengerCategory;
    private Boolean isPcd;
    private String disabilityType;
} 
