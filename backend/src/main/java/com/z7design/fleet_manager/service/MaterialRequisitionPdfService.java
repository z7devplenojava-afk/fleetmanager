package com.z7design.fleet_manager.service;

import com.z7design.fleet_manager.dto.procurement.MaterialRequisitionDTO;
import com.z7design.fleet_manager.exception.ResourceNotFoundException;
import com.z7design.fleet_manager.model.Company;
import com.z7design.fleet_manager.model.FleetWorkOrder;
import com.z7design.fleet_manager.model.MaterialRequisition;
import com.z7design.fleet_manager.model.StockItem;
import com.z7design.fleet_manager.repository.CompanyRepository;
import com.z7design.fleet_manager.repository.FleetWorkOrderRepository;
import com.z7design.fleet_manager.repository.MaterialRequisitionRepository;
import com.z7design.fleet_manager.repository.StockItemRepository;
import com.z7design.fleet_manager.tenant.TenantContext;
import com.z7design.fleet_manager.util.CompanyDataFormatter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.thymeleaf.TemplateEngine;
import org.thymeleaf.context.Context;
import org.xhtmlrenderer.pdf.ITextRenderer;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.net.URL;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class MaterialRequisitionPdfService {

    private final MaterialRequisitionRepository requisitionRepository;
    private final MaterialRequisitionService requisitionService;
    private final FleetWorkOrderRepository workOrderRepository;
    private final StockItemRepository stockItemRepository;
    private final CompanyRepository companyRepository;
    private final TemplateEngine templateEngine;

    @Value("${file.upload.path:./uploads}")
    private String uploadPath;

    private static final DateTimeFormatter DATETIME_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    @Transactional(readOnly = true)
    public byte[] generatePdf(UUID requisitionId) {
        MaterialRequisition req = requisitionRepository.findById(requisitionId)
                .orElseThrow(() -> new ResourceNotFoundException("Requisição não encontrada com ID: " + requisitionId));

        UUID activeCompanyId = TenantContext.get();
        if (activeCompanyId != null && req.getCompanyId() != null && !activeCompanyId.equals(req.getCompanyId())) {
            throw new AccessDeniedException("Requisição não pertence à empresa ativa.");
        }

        MaterialRequisitionDTO dto = requisitionService.toDTO(req);
        Company company = resolveCompany(req.getCompanyId() != null ? req.getCompanyId() : activeCompanyId);
        FleetWorkOrder workOrder = req.getWorkOrderId() != null
                ? workOrderRepository.findById(req.getWorkOrderId()).orElse(null)
                : null;
        StockItem stockItem = req.getStockItemId() != null
                ? stockItemRepository.findById(req.getStockItemId()).orElse(null)
                : null;

        Map<String, Object> data = new HashMap<>();
        data.put("requisitionNumber", dto.getRequisitionNumber() != null ? dto.getRequisitionNumber() : "REQ-" + requisitionId.toString().substring(0, 8));
        data.put("statusCode", dto.getStatus() != null ? dto.getStatus().name() : "PENDING_CHECK");
        data.put("statusDescription", dto.getStatusDescription() != null ? dto.getStatusDescription() : "Aguardando Verificação");
        data.put("workOrderNumber", dto.getWorkOrderNumber() != null ? dto.getWorkOrderNumber() : "Avulsa");
        data.put("vehiclePlate", dto.getVehiclePlate() != null ? dto.getVehiclePlate() : "Não vinculado");
        data.put("vehicleModel", dto.getVehicleModel() != null ? dto.getVehicleModel() : "");
        data.put("originDepartment", dto.getOriginDepartment() != null && !dto.getOriginDepartment().isBlank() ? dto.getOriginDepartment() : "Manutenção");
        data.put("workOrderDepartment", workOrder != null && workOrder.getMaintenanceDepartment() != null ? workOrder.getMaintenanceDepartment() : null);
        data.put("requesterName", dto.getRequesterName() != null ? dto.getRequesterName() : "Solicitante");
        data.put("urgency", dto.getUrgency() == MaterialRequisition.UrgencyLevel.EMERGENCIA ? "EMERGÊNCIA (4h)" : "Normal (72h)");
        data.put("isEmergency", dto.getUrgency() == MaterialRequisition.UrgencyLevel.EMERGENCIA);
        data.put("createdAt", req.getCreatedAt() != null ? req.getCreatedAt().format(DATETIME_FMT) : LocalDateTime.now().format(DATETIME_FMT));
        data.put("generatedAt", LocalDateTime.now().format(DATETIME_FMT));
        data.put("itemName", dto.getItemName() != null ? dto.getItemName() : "-");
        data.put("itemCode", dto.getItemCode() != null && !dto.getItemCode().isBlank() ? dto.getItemCode() : "S/ CÓD");
        data.put("quantity", dto.getQuantity() != null ? dto.getQuantity().stripTrailingZeros().toPlainString() : "1");
        data.put("unit", dto.getUnit() != null && !dto.getUnit().isBlank() ? dto.getUnit() : "UN");
        data.put("stockLocation", stockItem != null && stockItem.getUnit() != null ? stockItem.getUnit().getName() : null);
        data.put("stockCurrentQty", stockItem != null && stockItem.getCurrentQuantity() != null ? stockItem.getCurrentQuantity() : null);
        data.put("justification", dto.getJustification() != null && !dto.getJustification().isBlank() ? dto.getJustification() : "Não informada");
        data.put("ocNumber", dto.getOcNumber());
        data.put("supplierName", dto.getSupplierName());
        data.put("receivedByName", dto.getReceivedByName());
        data.put("deliveredByName", dto.getDeliveredByName());
        data.put("deliveredAt", dto.getDeliveredAt() != null ? dto.getDeliveredAt().format(DATETIME_FMT) : null);
        data.put("deliveryNotes", dto.getDeliveryNotes() != null ? dto.getDeliveryNotes().replaceAll("\\[BAT_ID:[^\\]]+\\]", "").trim() : null);
        data.put("isStockReserved", dto.getStatus() == MaterialRequisition.RequisitionStatus.RESERVED_STOCK
                || dto.getStatus() == MaterialRequisition.RequisitionStatus.AVAILABLE_FOR_INSTALLATION);
        data.put("isWaitingPurchase", dto.getStatus() == MaterialRequisition.RequisitionStatus.WAITING_QUOTES
                || dto.getStatus() == MaterialRequisition.RequisitionStatus.QUOTES_RECEIVED
                || dto.getStatus() == MaterialRequisition.RequisitionStatus.APPROVED_BY_MANAGER);
        data.put("isWaitingSupplierDelivery", dto.getStatus() == MaterialRequisition.RequisitionStatus.OC_GENERATED
                || dto.getStatus() == MaterialRequisition.RequisitionStatus.WAITING_DELIVERY);
        data.put("isDelivered", dto.getStatus() == MaterialRequisition.RequisitionStatus.INSTALLED_COMPLETED);

        populateCompanyHeader(data, company);

        try {
            Context context = new Context();
            context.setVariables(data);
            String html = templateEngine.process("material-requisition", context);

            try (ByteArrayOutputStream outputStream = new ByteArrayOutputStream()) {
                ITextRenderer renderer = new ITextRenderer();
                renderer.setDocumentFromString(html);
                renderer.layout();
                renderer.createPDF(outputStream);
                return outputStream.toByteArray();
            }
        } catch (Exception e) {
            log.error("Erro ao gerar PDF da requisição {}: {}", requisitionId, e.getMessage(), e);
            throw new RuntimeException("Falha ao gerar PDF da requisição: " + e.getMessage(), e);
        }
    }

    private Company resolveCompany(UUID companyId) {
        if (companyId != null) {
            return companyRepository.findById(companyId).orElse(null);
        }
        return companyRepository.findAll().stream().findFirst().orElse(null);
    }

    private void populateCompanyHeader(Map<String, Object> data, Company company) {
        String companyName = company != null && company.getName() != null && !company.getName().isBlank()
                ? company.getName()
                : "SISTEMA DE GESTÃO DE FROTAS";
        String cnpj = company != null ? CompanyDataFormatter.formatCnpj(company.getCnpj()) : "";
        String address = company != null && company.getAddress() != null ? company.getAddress() : "";
        String phone = company != null && company.getPhone() != null ? company.getPhone() : "";
        String email = company != null && company.getEmail() != null ? company.getEmail() : "";

        data.put("companyName", companyName);
        data.put("companyCnpj", cnpj);
        data.put("companyAddress", address);
        data.put("companyPhone", phone);
        data.put("companyEmail", email);
        data.put("companyInitials", buildInitials(companyName));
        data.put("companyLogoBase64", loadCompanyLogo(company));
    }

    private String buildInitials(String name) {
        if (name == null || name.isBlank()) return "FM";
        String[] parts = name.trim().split("\\s+");
        if (parts.length == 1) return parts[0].substring(0, Math.min(2, parts[0].length())).toUpperCase(Locale.ROOT);
        return (parts[0].substring(0, 1) + parts[1].substring(0, 1)).toUpperCase(Locale.ROOT);
    }

    private String loadCompanyLogo(Company company) {
        if (company == null || company.getLogoUrl() == null || company.getLogoUrl().isBlank()) {
            return null;
        }
        String logoUrl = company.getLogoUrl().trim();
        try {
            byte[] rawBytes = null;
            if (logoUrl.startsWith("data:image/")) {
                int commaIdx = logoUrl.indexOf(',');
                if (commaIdx > 0) {
                    rawBytes = Base64.getDecoder().decode(logoUrl.substring(commaIdx + 1));
                }
            } else if (logoUrl.startsWith("http://") || logoUrl.startsWith("https://")) {
                try (var is = new URL(logoUrl).openStream()) {
                    rawBytes = is.readAllBytes();
                }
            } else {
                String cleanPath = logoUrl.replaceFirst("^/api/uploads/", "").replaceFirst("^/uploads/", "").replaceFirst("^uploads/", "");
                Path file = Paths.get(uploadPath).resolve(cleanPath).normalize();
                if (!Files.exists(file)) {
                    file = Paths.get("uploads").resolve(cleanPath).normalize();
                }
                if (Files.exists(file)) {
                    rawBytes = Files.readAllBytes(file);
                }
            }
            if (rawBytes != null && rawBytes.length > 0) {
                BufferedImage img = ImageIO.read(new ByteArrayInputStream(rawBytes));
                if (img != null && img.getWidth() > 0 && img.getHeight() > 0) {
                    int w = img.getWidth();
                    int h = img.getHeight();
                    int maxLogoW = 200;
                    int maxLogoH = 50;
                    int targetW = w;
                    int targetH = h;
                    if (w > maxLogoW || h > maxLogoH) {
                        double scale = Math.min((double) maxLogoW / w, (double) maxLogoH / h);
                        targetW = Math.max(1, (int) Math.round(w * scale));
                        targetH = Math.max(1, (int) Math.round(h * scale));
                    }

                    BufferedImage whiteRgb = new BufferedImage(targetW, targetH, BufferedImage.TYPE_INT_RGB);
                    Graphics2D gWhite = whiteRgb.createGraphics();
                    gWhite.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
                    gWhite.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
                    gWhite.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
                    gWhite.setColor(Color.WHITE);
                    gWhite.fillRect(0, 0, targetW, targetH);
                    gWhite.drawImage(img, 0, 0, targetW, targetH, null);
                    gWhite.dispose();

                    ByteArrayOutputStream pngOut = new ByteArrayOutputStream();
                    if (ImageIO.write(whiteRgb, "png", pngOut)) {
                        return "data:image/png;base64," + Base64.getEncoder().encodeToString(pngOut.toByteArray());
                    }
                }
            }
        } catch (Exception e) {
            log.warn("Não foi possível carregar logotipo para PDF da requisição: {}", e.getMessage());
        }
        return null;
    }
}
