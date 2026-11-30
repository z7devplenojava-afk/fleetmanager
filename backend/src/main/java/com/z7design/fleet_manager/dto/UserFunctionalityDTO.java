package com.z7design.fleet_manager.dto;

import lombok.*;

/** Funcionalidade de uma área com o estado de habilitação para o usuário. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserFunctionalityDTO {
    private String id;
    private String name;
    private String description;
    private String icon;
    private String route;
    private String category;
    /** Perfil (role) ao qual a funcionalidade pertence — usado para agrupar na UI. */
    private String role;
    private int order;
    private boolean enabled;
}
