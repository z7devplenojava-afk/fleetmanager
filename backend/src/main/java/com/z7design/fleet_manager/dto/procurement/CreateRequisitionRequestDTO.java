package com.z7design.fleet_manager.dto.procurement;

import com.z7design.fleet_manager.model.MaterialRequisition;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreateRequisitionRequestDTO {
    private UUID workOrderId;
    private UUID vehicleId;
    private UUID stockItemId;

    @NotBlank(message = "Nome do item/peça é obrigatório")
    private String itemName;

    private String itemCode;

    @NotNull(message = "Quantidade é obrigatória")
    private BigDecimal quantity;

    @Builder.Default
    private String unit = "UN";

    @NotNull(message = "Nível de urgência é obrigatório")
    private MaterialRequisition.UrgencyLevel urgency;

    @NotBlank(message = "Justificativa da requisição/compra é obrigatória")
    private String justification;

    private String originDepartment;

    /** Indica requisição avulsa (sem vínculo obrigatório com OS) */
    private Boolean standalone;

    /** Quando true, executa a baixa imediata do saldo em estoque e registra a movimentação de saída */
    private Boolean deductStockImmediately;

    /** ID da bateria específica (opcional, quando requisitada a partir da aba Baterias) */
    private UUID batteryId;

    /** Nome de quem retirou/recebeu o material (usado na baixa imediata) */
    private String receivedByName;

    /** Observações adicionais da retirada/entrega */
    private String deliveryNotes;

    /** Solicita compra para cotações quando o item não tem saldo livre no almoxarifado */
    private Boolean requestPurchase;

    /** Override do requerente para perfis autorizados (Admin/Gestor/Almoxarifado) */
    private String requesterNameOverride;
}
