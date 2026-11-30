package com.z7design.fleet_manager.dto;

import lombok.*;

import java.util.HashMap;
import java.util.Map;

/** Mapa funcionalidade → habilitada. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpdateUserFunctionalitiesRequest {
    @Builder.Default
    private Map<String, Boolean> enabled = new HashMap<>();
}
