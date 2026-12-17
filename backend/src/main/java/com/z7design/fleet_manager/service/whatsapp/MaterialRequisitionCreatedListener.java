package com.z7design.fleet_manager.service.whatsapp;

import com.z7design.fleet_manager.event.MaterialRequisitionCreatedEvent;
import com.z7design.fleet_manager.service.MaterialRequisitionNotificationService;
import com.z7design.fleet_manager.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.util.UUID;

/**
 * Dispara o alerta em tempo real (WebSocket) e o envio de WhatsApp para o Almoxarifado
 * somente após o commit da requisição no banco de dados.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class MaterialRequisitionCreatedListener {

    private final MaterialRequisitionNotificationService notificationService;

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onMaterialRequisitionCreated(MaterialRequisitionCreatedEvent event) {
        if (event == null || event.requisitionId() == null) {
            return;
        }

        UUID previousTenant = TenantContext.get();
        boolean tenantChanged = false;
        try {
            if (event.companyId() != null) {
                TenantContext.set(event.companyId());
                tenantChanged = true;
            }
            notificationService.broadcastWebSocketAlert(event);
            notificationService.sendWhatsAppAlertsAsync(event);
        } catch (Exception e) {
            log.error("Erro ao despachar alertas externos da requisição {}: {}",
                    event.requisitionNumber(), e.getMessage(), e);
        } finally {
            if (tenantChanged) {
                if (previousTenant != null) {
                    TenantContext.set(previousTenant);
                } else {
                    TenantContext.clear();
                }
            }
        }
    }
}
