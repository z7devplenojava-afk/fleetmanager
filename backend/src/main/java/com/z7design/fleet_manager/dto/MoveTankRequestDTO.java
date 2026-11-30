package com.z7design.fleet_manager.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MoveTankRequestDTO {
    private UUID targetGarageId;
    @Builder.Default
    private Boolean moveLinkedPumps = true;
    private String reason;
}
