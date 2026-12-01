package com.z7design.fleet_manager.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonIgnoreProperties(ignoreUnknown = true)
public class FuelNfeImportRequestDTO {

    private String invoiceNumber;
    private String series;
    private String accessKey;
    private LocalDate issueDate;
    @JsonAlias("entryDate")
    private LocalDate deliveryDate;

    // Fornecedor
    private String supplierName;
    private String supplierCnpj;
    private String supplierAddress;

    // Totais e valores fiscais
    private BigDecimal totalInvoiceAmount;
    @JsonAlias("unitPrice")
    private BigDecimal pricePerLiter;
    private BigDecimal totalLiters;

    // Fatura e Boleto / DDA
    @JsonAlias("bankSlipLine")
    private String barcode;
    private LocalDate dueDate;
    private String notes;

    // Detalhamento do produto na NF
    private String productCode;
    private String productDescription;
    private String ncm;
    private String cfop;
    private String unitOfMeasure;

    // Rateio / Alocação entre Tanques
    private List<TankAllocationDTO> allocations;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class TankAllocationDTO {
        private UUID fuelTankId;
        private BigDecimal liters;
        @JsonAlias("unitPrice")
        private BigDecimal pricePerLiter;
        private BigDecimal totalPrice;
    }
}
