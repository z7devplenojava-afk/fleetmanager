package com.z7design.fleet_manager.service;

import com.z7design.fleet_manager.event.MaterialRequisitionCreatedEvent;
import com.z7design.fleet_manager.model.Employee;
import com.z7design.fleet_manager.model.Message;
import com.z7design.fleet_manager.model.Notification;
import com.z7design.fleet_manager.model.Position;
import com.z7design.fleet_manager.model.SystemNotification;
import com.z7design.fleet_manager.model.User;
import com.z7design.fleet_manager.repository.EmployeeRepository;
import com.z7design.fleet_manager.repository.MessageRepository;
import com.z7design.fleet_manager.repository.NotificationRepository;
import com.z7design.fleet_manager.repository.UserRepository;
import com.z7design.fleet_manager.service.whatsapp.WhatsAppGateway;
import com.z7design.fleet_manager.service.whatsapp.WhatsAppSendResult;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MaterialRequisitionNotificationServiceTest {

    @Mock
    private SystemNotificationService systemNotificationService;

    @Mock
    private NotificationRepository notificationRepository;

    @Mock
    private MessageRepository messageRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private EmployeeRepository employeeRepository;

    @Mock
    private WhatsAppGateway whatsAppGateway;

    @Mock
    private SimpMessagingTemplate messagingTemplate;

    @InjectMocks
    private MaterialRequisitionNotificationService service;

    @Test
    void persistInAppNotificationsStoresSystemNotificationNotificationAndBellMessageWithinCompany() {
        UUID companyId = UUID.randomUUID();
        UUID otherCompanyId = UUID.randomUUID();

        User almoxUser = User.builder()
                .id(UUID.randomUUID())
                .username("almoxarife")
                .name("Carlos Almoxarife")
                .email("almox@empresa.com")
                .password("$2a$10$hash")
                .companyId(companyId)
                .active(true)
                .build();

        User otherCompanyLeaked = User.builder()
                .id(UUID.randomUUID())
                .username("other")
                .name("Outro Tenant")
                .email("outro@empresa2.com")
                .password("$2a$10$hash")
                .companyId(otherCompanyId)
                .active(true)
                .build();

        User adminSender = User.builder()
                .id(UUID.randomUUID())
                .username("admin")
                .name("Gestor Frota")
                .email("admin@empresa.com")
                .password("$2a$10$hash")
                .companyId(companyId)
                .active(true)
                .build();

        when(userRepository.findWarehouseNotificationRecipients(companyId))
                .thenReturn(List.of(almoxUser, otherCompanyLeaked));
        when(userRepository.findCompanyManagersAndAdmins(companyId))
                .thenReturn(List.of(adminSender));

        MaterialRequisitionCreatedEvent event = sampleEvent(companyId, "URGENTE");

        service.persistInAppNotifications(event);

        ArgumentCaptor<SystemNotification> sysCaptor = ArgumentCaptor.forClass(SystemNotification.class);
        verify(systemNotificationService).createNotification(sysCaptor.capture());
        assertThat(sysCaptor.getValue().getDepartment()).isEqualTo("ALMOXARIFADO");
        assertThat(sysCaptor.getValue().getPriority()).isEqualTo(SystemNotification.NotificationPriority.ALTA);

        ArgumentCaptor<Notification> notifCaptor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository, times(2)).save(notifCaptor.capture());
        assertThat(notifCaptor.getAllValues())
                .extracting(n -> n.getUser().getId())
                .containsExactlyInAnyOrder(almoxUser.getId(), adminSender.getId());
        assertThat(notifCaptor.getAllValues())
                .allMatch(n -> companyId.equals(n.getCompanyId()));

        ArgumentCaptor<Message> msgCaptor = ArgumentCaptor.forClass(Message.class);
        verify(messageRepository, times(2)).save(msgCaptor.capture());
        assertThat(msgCaptor.getAllValues().get(0).getTitle()).contains("REQ-100");
        assertThat(msgCaptor.getAllValues().get(0).getSender().getId()).isEqualTo(adminSender.getId());
    }

    @Test
    void broadcastWebSocketAlertPublishesStrictlyToCompanyTopic() {
        UUID companyId = UUID.randomUUID();
        MaterialRequisitionCreatedEvent event = sampleEvent(companyId, "EMERGENCIA");

        service.broadcastWebSocketAlert(event);

        verify(messagingTemplate).convertAndSend(
                eq("/topic/material-requisitions/" + companyId),
                any(Object.class)
        );
    }

    @Test
    void sendWhatsAppAlertsDeduplicatesPhonesAndRespectsTenantIsolation() {
        UUID companyId = UUID.randomUUID();
        UUID otherCompanyId = UUID.randomUUID();

        User almoxUser = User.builder()
                .id(UUID.randomUUID())
                .username("almox1")
                .name("João Almox")
                .email("j@empresa.com")
                .password("$2a$10$hash")
                .whatsapp("11988887777")
                .companyId(companyId)
                .active(true)
                .build();

        User leakedUser = User.builder()
                .id(UUID.randomUUID())
                .username("leaked")
                .name("Outro")
                .email("o@outro.com")
                .password("$2a$10$hash")
                .whatsapp("11999990000")
                .companyId(otherCompanyId)
                .active(true)
                .build();

        Position almoxPos = new Position();
        almoxPos.setName("Auxiliar de Almoxarifado");

        Employee empSamePhone = new Employee();
        empSamePhone.setCompanyId(companyId);
        empSamePhone.setPosition(almoxPos);
        empSamePhone.setTelefoneContato("(11) 98888-7777");

        Employee empSecondPhone = new Employee();
        empSecondPhone.setCompanyId(companyId);
        empSecondPhone.setPosition(almoxPos);
        empSecondPhone.setPhone("11977776666");

        when(userRepository.findWarehouseNotificationRecipients(companyId))
                .thenReturn(List.of(almoxUser, leakedUser));
        when(employeeRepository.findMaintenanceAndAlmoxarifadoLeaders(companyId))
                .thenReturn(List.of(empSamePhone, empSecondPhone));
        lenient().when(whatsAppGateway.sendText(eq(companyId), any(), any()))
                .thenReturn(new WhatsAppSendResult(true, "msg-1", null, false));

        service.sendWhatsAppAlerts(sampleEvent(companyId, "EMERGENCIA"));

        verify(whatsAppGateway).sendText(eq(companyId), eq("+5511988887777"), any());
        verify(whatsAppGateway).sendText(eq(companyId), eq("+5511977776666"), any());
        verify(whatsAppGateway, never()).sendText(eq(otherCompanyId), any(), any());
        verify(whatsAppGateway, never()).sendText(eq(companyId), eq("+5511999990000"), any());
    }

    private MaterialRequisitionCreatedEvent sampleEvent(UUID companyId, String urgency) {
        return new MaterialRequisitionCreatedEvent(
                UUID.randomUUID(),
                companyId,
                "REQ-100",
                UUID.randomUUID(),
                "OS-2026-000010",
                UUID.randomUUID(),
                "ARU1120",
                "M.BENZ",
                "Filtro de Óleo",
                "FLT-01",
                BigDecimal.valueOf(2),
                "UN",
                urgency,
                "Carlos Mecânico",
                "Manutenção Mecânica",
                "Troca preventiva de óleo",
                "RESERVED_STOCK",
                "Reservado",
                LocalDateTime.now()
        );
    }
}
