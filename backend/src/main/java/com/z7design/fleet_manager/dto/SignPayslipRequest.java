package com.z7design.fleet_manager.dto;

import lombok.*;

/** Assinatura desenhada pelo funcionário (data URI PNG). */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SignPayslipRequest {
    private String signature;
}
