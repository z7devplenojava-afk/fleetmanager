package com.z7design.fleet_manager.event;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Evento publicado quando uma nova requisição de peça/material é criada para o Almoxarifado.
 */
public record MaterialRequisitionCreatedEvent(
        UUID requisitionId,
        UUID companyId,
        String requisitionNumber,
        UUID workOrderId,
        String workOrderNumber,
        UUID vehicleId,
        String vehiclePlate,
        String vehicleModel,
        String itemName,
        String itemCode,
        BigDecimal quantity,
        String unit,
        String urgency,
        String requesterName,
        String originDepartment,
        String justification,
        String status,
        String statusDescription,
        LocalDateTime createdAt
) {
}
