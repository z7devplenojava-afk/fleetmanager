package com.z7design.fleet_manager.service;

import com.z7design.fleet_manager.event.MaterialRequisitionCreatedEvent;
import com.z7design.fleet_manager.model.Employee;
import com.z7design.fleet_manager.model.Message;
import com.z7design.fleet_manager.model.Notification;
import com.z7design.fleet_manager.model.SystemNotification;
import com.z7design.fleet_manager.model.User;
import com.z7design.fleet_manager.model.enums.MessagePriority;
import com.z7design.fleet_manager.model.enums.MessageStatus;
import com.z7design.fleet_manager.model.enums.MessageType;
import com.z7design.fleet_manager.model.enums.NotificationStatus;
import com.z7design.fleet_manager.model.enums.NotificationType;
import com.z7design.fleet_manager.repository.EmployeeRepository;
import com.z7design.fleet_manager.repository.MessageRepository;
import com.z7design.fleet_manager.repository.NotificationRepository;
import com.z7design.fleet_manager.repository.UserRepository;
import com.z7design.fleet_manager.service.whatsapp.WhatsAppGateway;
import com.z7design.fleet_manager.service.whatsapp.WhatsAppSendResult;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * Orquestra notificações ao Almoxarifado (Sino/Sistema, WebSocket em tempo real e WhatsApp)
 * sempre que uma nova requisição de peças é aberta pelo mecânico/solicitante.
 *
 * <p>Todos os destinatários e tópicos WebSocket são estritamente isolados por {@code companyId}.</p>
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class MaterialRequisitionNotificationService {

    private final SystemNotificationService systemNotificationService;
    private final NotificationRepository notificationRepository;
    private final MessageRepository messageRepository;
    private final UserRepository userRepository;
    private final EmployeeRepository employeeRepository;
    private final WhatsAppGateway whatsAppGateway;
    private final SimpMessagingTemplate messagingTemplate;

    /**
     * Persiste notificações internas no banco dentro da transação da requisição.
     * Falhas aqui são logadas sem abortar a criação da requisição.
     */
    public void persistInAppNotifications(MaterialRequisitionCreatedEvent event) {
        if (event == null || event.companyId() == null) {
            return;
        }

        UUID companyId = event.companyId();
        String title = buildShortTitle(event);
        String body = buildInAppMessageBody(event);

        try {
            if (systemNotificationService != null) {
                SystemNotification sysNotif = SystemNotification.builder()
                        .title(truncate(title, 200))
                        .description(body)
                        .type(SystemNotification.NotificationType.ALMOXARIFADO_OS)
                        .priority(isHighUrgency(event.urgency())
                                ? SystemNotification.NotificationPriority.ALTA
                                : SystemNotification.NotificationPriority.MEDIA)
                        .department("ALMOXARIFADO")
                        .employeeName(event.requesterName())
                        .contractReference(event.requisitionNumber())
                        .timestamp(event.createdAt())
                        .build();
                systemNotificationService.createNotification(sysNotif);
            }
        } catch (Exception e) {
            log.warn("Falha ao gravar SystemNotification da requisição {}: {}", event.requisitionNumber(), e.getMessage());
        }

        List<User> recipients = resolveInAppRecipients(companyId);
        if (recipients.isEmpty()) {
            log.info("Nenhum destinatário de Almoxarifado/Admin encontrado na empresa {} para notificação interna da requisição {}",
                    companyId, event.requisitionNumber());
            return;
        }

        for (User recipient : recipients) {
            try {
                Notification notification = Notification.builder()
                        .user(recipient)
                        .companyId(companyId)
                        .title(truncate(title, 100))
                        .message(truncate(body, 1000))
                        .type(NotificationType.SYSTEM)
                        .status(NotificationStatus.UNREAD)
                        .build();
                notificationRepository.save(notification);
            } catch (Exception e) {
                log.warn("Falha ao salvar Notification para usuário {} na requisição {}: {}",
                        recipient.getId(), event.requisitionNumber(), e.getMessage());
            }
        }

        User systemSender = resolveCompanySender(companyId, recipients);
        if (systemSender != null) {
            MessagePriority bellPriority = resolveMessagePriority(event.urgency());
            for (User recipient : recipients) {
                try {
                    Message bellMessage = new Message();
                    bellMessage.setTitle(truncate(title, 255));
                    bellMessage.setContent(body);
                    bellMessage.setType(MessageType.NOTIFICATION);
                    bellMessage.setPriority(bellPriority);
                    bellMessage.setStatus(MessageStatus.UNREAD);
                    bellMessage.setSender(systemSender);
                    bellMessage.setRecipients(Set.of(recipient));
                    bellMessage.setSendEmail(false);
                    bellMessage.setSendNotification(false);
                    messageRepository.save(bellMessage);
                } catch (Exception e) {
                    log.warn("Falha ao criar mensagem de sino para usuário {} na requisição {}: {}",
                            recipient.getId(), event.requisitionNumber(), e.getMessage());
                }
            }
        }
    }

    /**
     * Envia alerta em tempo real via WebSocket para usuários conectados do Almoxarifado
     * na mesma empresa (após commit).
     */
    public void broadcastWebSocketAlert(MaterialRequisitionCreatedEvent event) {
        if (event == null || event.companyId() == null || messagingTemplate == null) {
            return;
        }

        UUID companyId = event.companyId();
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("type", "NEW_MATERIAL_REQUISITION");
        payload.put("requisitionId", event.requisitionId());
        payload.put("companyId", companyId);
        payload.put("requisitionNumber", event.requisitionNumber());
        payload.put("workOrderId", event.workOrderId());
        payload.put("workOrderNumber", event.workOrderNumber());
        payload.put("vehicleId", event.vehicleId());
        payload.put("vehiclePlate", event.vehiclePlate());
        payload.put("vehicleModel", event.vehicleModel());
        payload.put("itemName", event.itemName());
        payload.put("itemCode", event.itemCode());
        payload.put("quantity", event.quantity());
        payload.put("unit", event.unit());
        payload.put("urgency", event.urgency());
        payload.put("requesterName", event.requesterName());
        payload.put("originDepartment", event.originDepartment());
        payload.put("justification", event.justification());
        payload.put("status", event.status());
        payload.put("statusDescription", event.statusDescription());
        payload.put("createdAt", event.createdAt() != null ? event.createdAt().toString() : null);

        String tenantTopic = "/topic/material-requisitions/" + companyId;
        try {
            messagingTemplate.convertAndSend(tenantTopic, payload);
            log.info("Alerta WebSocket de nova requisição {} enviado para {}", event.requisitionNumber(), tenantTopic);
        } catch (Exception e) {
            log.warn("Falha ao enviar alerta WebSocket da requisição {}: {}", event.requisitionNumber(), e.getMessage());
        }
    }

    /**
     * Envia notificações de WhatsApp de forma assíncrona para a equipe de Almoxarifado
     * da empresa, com deduplicação de telefone e isolamento por companyId.
     */
    @Async
    public void sendWhatsAppAlertsAsync(MaterialRequisitionCreatedEvent event) {
        sendWhatsAppAlerts(event);
    }

    public void sendWhatsAppAlerts(MaterialRequisitionCreatedEvent event) {
        if (event == null || event.companyId() == null || whatsAppGateway == null) {
            return;
        }

        UUID companyId = event.companyId();
        Map<String, String> phonesByDigits = resolveWarehousePhones(companyId);
        if (phonesByDigits.isEmpty()) {
            log.info("Nenhum telefone WhatsApp de Almoxarifado encontrado na empresa {} para a requisição {}",
                    companyId, event.requisitionNumber());
            return;
        }

        String whatsappText = buildWhatsAppMessage(event);
        int sent = 0;
        for (Map.Entry<String, String> entry : phonesByDigits.entrySet()) {
            String normalizedPhone = entry.getValue();
            try {
                WhatsAppSendResult result = whatsAppGateway.sendText(companyId, normalizedPhone, whatsappText);
                if (result != null && result.success()) {
                    sent++;
                    log.info("WhatsApp de requisição {} enviado para {}", event.requisitionNumber(), maskPhone(normalizedPhone));
                } else {
                    log.warn("WhatsApp de requisição {} falhou para {}: {}",
                            event.requisitionNumber(), maskPhone(normalizedPhone),
                            result != null ? result.errorMessage() : "sem resposta");
                }
            } catch (Exception e) {
                log.warn("Erro ao enviar WhatsApp de requisição {} para {}: {}",
                        event.requisitionNumber(), maskPhone(normalizedPhone), e.getMessage());
            }
        }
        log.info("Disparo WhatsApp da requisição {} concluído: {}/{} enviados (empresa {})",
                event.requisitionNumber(), sent, phonesByDigits.size(), companyId);
    }

    List<User> resolveInAppRecipients(UUID companyId) {
        Map<UUID, User> byId = new LinkedHashMap<>();

        List<User> warehouseUsers = safeList(userRepository.findWarehouseNotificationRecipients(companyId));
        for (User u : warehouseUsers) {
            if (u != null && u.getId() != null && u.isActive() && companyId.equals(u.getCompanyId())) {
                byId.put(u.getId(), u);
            }
        }

        List<User> managers = safeList(userRepository.findCompanyManagersAndAdmins(companyId));
        for (User u : managers) {
            if (u != null && u.getId() != null && u.isActive() && companyId.equals(u.getCompanyId())) {
                byId.putIfAbsent(u.getId(), u);
            }
        }

        return new ArrayList<>(byId.values());
    }

    Map<String, String> resolveWarehousePhones(UUID companyId) {
        Map<String, String> phones = new LinkedHashMap<>();

        // 1. Usuários com papel explícito de Almoxarifado na empresa
        List<User> warehouseUsers = safeList(userRepository.findWarehouseNotificationRecipients(companyId));
        for (User user : warehouseUsers) {
            if (user != null && user.isActive() && companyId.equals(user.getCompanyId())) {
                addPhoneIfValid(phones, resolveUserPhone(user));
            }
        }

        // 2. Funcionários ativos cujo cargo seja de Almoxarifado na empresa
        List<Employee> leaders = safeList(employeeRepository.findMaintenanceAndAlmoxarifadoLeaders(companyId));
        for (Employee emp : leaders) {
            if (emp == null || !companyId.equals(emp.getCompanyId())) {
                continue;
            }
            String posName = emp.getPosition() != null && emp.getPosition().getName() != null
                    ? emp.getPosition().getName().toUpperCase()
                    : "";
            if (posName.contains("ALMOXARIF")) {
                addPhoneIfValid(phones, resolveEmployeePhone(emp));
            }
        }

        // 3. Fallback: gestores/administradores da própria empresa caso o setor ainda não tenha WhatsApp cadastrado
        if (phones.isEmpty()) {
            List<User> managers = safeList(userRepository.findCompanyManagersAndAdmins(companyId));
            for (User manager : managers) {
                if (manager != null && manager.isActive() && companyId.equals(manager.getCompanyId())) {
                    addPhoneIfValid(phones, resolveUserPhone(manager));
                }
            }
        }

        return phones;
    }

    private User resolveCompanySender(UUID companyId, List<User> companyRecipients) {
        List<User> admins = safeList(userRepository.findCompanyManagersAndAdmins(companyId));
        for (User admin : admins) {
            if (admin != null && admin.isActive() && companyId.equals(admin.getCompanyId())) {
                return admin;
            }
        }
        List<User> candidates = safeList(userRepository.findSystemMessageSenderCandidates());
        for (User candidate : candidates) {
            if (candidate != null && Objects.equals(companyId, candidate.getCompanyId())) {
                return candidate;
            }
        }
        if (!companyRecipients.isEmpty()) {
            return companyRecipients.get(0);
        }
        return candidates.isEmpty() ? null : candidates.get(0);
    }

    private void addPhoneIfValid(Map<String, String> target, String rawPhone) {
        String normalized = normalizeBrazilianPhone(rawPhone);
        if (normalized == null) {
            return;
        }
        String key = normalized.replaceAll("[^0-9]", "");
        target.putIfAbsent(key, normalized);
    }

    private String resolveUserPhone(User user) {
        if (user.getWhatsapp() != null && !user.getWhatsapp().isBlank()) {
            return user.getWhatsapp().trim();
        }
        if (user.getPhone() != null && !user.getPhone().isBlank()) {
            return user.getPhone().trim();
        }
        if (user.getTwoFactorWhatsapp() != null && !user.getTwoFactorWhatsapp().isBlank()) {
            return user.getTwoFactorWhatsapp().trim();
        }
        return null;
    }

    private String resolveEmployeePhone(Employee emp) {
        if (emp.getTelefoneContato() != null && !emp.getTelefoneContato().isBlank()) {
            return emp.getTelefoneContato().trim();
        }
        if (emp.getPhone() != null && !emp.getPhone().isBlank()) {
            return emp.getPhone().trim();
        }
        if (emp.getUser() != null) {
            return resolveUserPhone(emp.getUser());
        }
        return null;
    }

    static String normalizeBrazilianPhone(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String digits = raw.replaceAll("[^0-9]", "");
        if (digits.length() < 10) {
            return null;
        }
        if (digits.startsWith("55") && digits.length() >= 12) {
            return "+" + digits;
        }
        return "+55" + digits;
    }

    private String buildShortTitle(MaterialRequisitionCreatedEvent event) {
        String qty = formatQuantity(event.quantity());
        String unit = safe(event.unit(), "UN");
        return String.format("Nova Requisição #%s — %s (%s %s)",
                safe(event.requisitionNumber(), "REQ"),
                safe(event.itemName(), "Item"),
                qty,
                unit);
    }

    private String buildInAppMessageBody(MaterialRequisitionCreatedEvent event) {
        StringBuilder sb = new StringBuilder();
        sb.append("Requisição #").append(safe(event.requisitionNumber(), "-")).append("\n");
        sb.append("Item: ").append(safe(event.itemName(), "-"))
                .append(" (").append(formatQuantity(event.quantity())).append(" ").append(safe(event.unit(), "UN")).append(")");
        if (event.itemCode() != null && !event.itemCode().isBlank()) {
            sb.append(" [Cód: ").append(event.itemCode()).append("]");
        }
        sb.append("\n");
        if (event.workOrderNumber() != null && !event.workOrderNumber().isBlank()) {
            sb.append("Ordem de Serviço: ").append(event.workOrderNumber()).append("\n");
        }
        if (event.vehiclePlate() != null && !event.vehiclePlate().isBlank()) {
            sb.append("Veículo: ").append(event.vehiclePlate());
            if (event.vehicleModel() != null && !event.vehicleModel().isBlank()) {
                sb.append(" (").append(event.vehicleModel()).append(")");
            }
            sb.append("\n");
        }
        sb.append("Solicitante: ").append(safe(event.requesterName(), "Mecânico / Oficina"));
        if (event.originDepartment() != null && !event.originDepartment().isBlank()) {
            sb.append(" — ").append(event.originDepartment());
        }
        sb.append("\n");
        sb.append("Urgência: ").append(safe(event.urgency(), "NORMAL"))
                .append(" | Status: ").append(safe(event.statusDescription(), safe(event.status(), "Pendente")));
        if (event.justification() != null && !event.justification().isBlank()) {
            sb.append("\nMotivo: ").append(event.justification().trim());
        }
        return sb.toString();
    }

    String buildWhatsAppMessage(MaterialRequisitionCreatedEvent event) {
        StringBuilder sb = new StringBuilder();
        sb.append("📦 *NOVA REQUISIÇÃO DE PEÇA — ALMOXARIFADO*\n\n");
        sb.append("*Requisição:* #").append(safe(event.requisitionNumber(), "-")).append("\n");
        sb.append("*Urgência:* ").append(formatUrgencyLabel(event.urgency())).append("\n");
        sb.append("*Item:* ").append(safe(event.itemName(), "-"))
                .append(" (").append(formatQuantity(event.quantity())).append(" ").append(safe(event.unit(), "UN")).append(")");
        if (event.itemCode() != null && !event.itemCode().isBlank()) {
            sb.append(" | Cód: ").append(event.itemCode());
        }
        sb.append("\n");
        if (event.workOrderNumber() != null && !event.workOrderNumber().isBlank()) {
            sb.append("*Ordem de Serviço:* ").append(event.workOrderNumber()).append("\n");
        }
        if (event.vehiclePlate() != null && !event.vehiclePlate().isBlank()) {
            sb.append("*Veículo:* ").append(event.vehiclePlate());
            if (event.vehicleModel() != null && !event.vehicleModel().isBlank()) {
                sb.append(" — ").append(event.vehicleModel());
            }
            sb.append("\n");
        }
        sb.append("*Solicitante:* ").append(safe(event.requesterName(), "Oficina / Mecânico"));
        if (event.originDepartment() != null && !event.originDepartment().isBlank()) {
            sb.append(" (").append(event.originDepartment()).append(")");
        }
        sb.append("\n");
        sb.append("*Status:* ").append(safe(event.statusDescription(), "Aguardando Verificação Almoxarifado")).append("\n");
        if (event.justification() != null && !event.justification().isBlank()) {
            sb.append("*Motivo:* ").append(event.justification().trim()).append("\n");
        }
        sb.append("\n🔔 Acesse *Almoxarifado > Requisições* no FluxBus para separar ou atender.");
        return sb.toString();
    }

    private boolean isHighUrgency(String urgency) {
        if (urgency == null) return false;
        String u = urgency.toUpperCase();
        return "EMERGENCIA".equals(u) || "URGENTE".equals(u);
    }

    private MessagePriority resolveMessagePriority(String urgency) {
        if (urgency == null) return MessagePriority.HIGH;
        return switch (urgency.toUpperCase()) {
            case "EMERGENCIA" -> MessagePriority.URGENT;
            case "URGENTE" -> MessagePriority.HIGH;
            default -> MessagePriority.NORMAL;
        };
    }

    private String formatUrgencyLabel(String urgency) {
        if (urgency == null) return "Normal";
        return switch (urgency.toUpperCase()) {
            case "EMERGENCIA" -> "🚨 EMERGÊNCIA (Veículo Parado)";
            case "URGENTE" -> "⚠️ URGENTE";
            default -> "Normal";
        };
    }

    private String formatQuantity(BigDecimal qty) {
        if (qty == null) return "1";
        return qty.stripTrailingZeros().toPlainString();
    }

    private String safe(String val, String fallback) {
        return (val != null && !val.isBlank()) ? val.trim() : fallback;
    }

    private String truncate(String value, int maxLength) {
        if (value == null || value.length() <= maxLength) {
            return value;
        }
        return value.substring(0, maxLength - 3) + "...";
    }

    private String maskPhone(String phone) {
        if (phone == null || phone.length() < 4) {
            return "****";
        }
        return "****" + phone.substring(phone.length() - 4);
    }

    private <T> List<T> safeList(List<T> input) {
        return input != null ? input : List.of();
    }
}
