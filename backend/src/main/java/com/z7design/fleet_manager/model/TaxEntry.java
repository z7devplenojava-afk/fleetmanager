package com.z7design.fleet_manager.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "tax_entries")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TaxEntry {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "company_id", nullable = false)
    private UUID companyId;

    /** Competência no formato YYYY-MM (ex.: 2026-12) */
    @Column(name = "competence", nullable = false, length = 7)
    private String competence;

    /** DEBITO | CREDITO | AJUSTE | RETENCAO */
    @Column(name = "entry_type", nullable = false, length = 20)
    @Builder.Default
    private String entryType = "DEBITO";

    /** ISS | ICMS | PIS | COFINS | IBS_UF | IBS_MUN | CBS | IS | IRPJ | CSLL | SIMPLES_DAS */
    @Column(name = "tax_type", nullable = false, length = 20)
    private String taxType;

    /** NFSE | CTE | CTE_OS | NFE | MANUAL */
    @Column(name = "source_document_type", length = 30)
    @Builder.Default
    private String sourceDocumentType = "MANUAL";

    @Column(name = "source_document_id")
    private UUID sourceDocumentId;

    @Column(name = "source_document_number", length = 60)
    private String sourceDocumentNumber;

    @Column(name = "municipality_ibge", length = 7)
    private String municipalityIbge;

    @Column(name = "municipality_name", length = 120)
    private String municipalityName;

    @Column(name = "state_uf", length = 2)
    private String stateUf;

    @Column(name = "c_class_trib", length = 12)
    private String cClassTrib;

    @Column(name = "cst", length = 10)
    private String cst;

    @Column(name = "nbs_or_ncm", length = 20)
    private String nbsOrNcm;

    @Column(name = "calculation_base", nullable = false, precision = 15, scale = 2)
    @Builder.Default
    private BigDecimal calculationBase = BigDecimal.ZERO;

    @Column(name = "rate", nullable = false, precision = 8, scale = 4)
    @Builder.Default
    private BigDecimal rate = BigDecimal.ZERO;

    @Column(name = "tax_amount", nullable = false, precision = 15, scale = 2)
    @Builder.Default
    private BigDecimal taxAmount = BigDecimal.ZERO;

    /** APURADO | LANCADO | PAGO | CANCELADO */
    @Column(name = "status", nullable = false, length = 20)
    @Builder.Default
    private String status = "APURADO";

    @Column(name = "due_date")
    private LocalDate dueDate;

    @Column(name = "paid_at")
    private LocalDateTime paidAt;

    /** RFB_RTC_REGULAR | RFB_RTC_SIMPLES | LOCAL_LC214 | MANUAL */
    @Column(name = "calculation_engine", length = 40)
    @Builder.Default
    private String calculationEngine = "LOCAL_LC214";

    @Column(name = "calculation_memory", columnDefinition = "TEXT")
    private String calculationMemory;

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    @Column(name = "created_by", length = 120)
    private String createdBy;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}
