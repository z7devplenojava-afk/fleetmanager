package com.z7design.fleet_manager.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "company_fiscal_profiles")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CompanyFiscalProfile {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "company_id", nullable = false, unique = true)
    private UUID companyId;

    @Column(name = "tax_regime", nullable = false, length = 40)
    @Builder.Default
    private String taxRegime = "SIMPLES_NACIONAL";

    @Column(name = "municipality_ibge", length = 7)
    private String municipalityIbge;

    @Column(name = "municipality_name", length = 120)
    private String municipalityName;

    @Column(name = "state_uf", length = 2)
    @Builder.Default
    private String stateUf = "MG";

    @Column(name = "municipal_registration", length = 40)
    private String municipalRegistration;

    @Column(name = "state_registration", length = 40)
    private String stateRegistration;

    @Column(name = "cnae_principal", length = 20)
    private String cnaePrincipal;

    @Column(name = "default_nbs_code", length = 20)
    @Builder.Default
    private String defaultNbsCode = "104011100";

    @Column(name = "default_service_code", length = 20)
    @Builder.Default
    private String defaultServiceCode = "16.01";

    @Column(name = "default_iss_rate", precision = 6, scale = 4)
    @Builder.Default
    private BigDecimal defaultIssRate = new BigDecimal("2.0000");

    @Column(name = "default_icms_rate", precision = 6, scale = 4)
    @Builder.Default
    private BigDecimal defaultIcmsRate = new BigDecimal("12.0000");

    @Column(name = "default_pis_rate", precision = 6, scale = 4)
    @Builder.Default
    private BigDecimal defaultPisRate = new BigDecimal("0.6500");

    @Column(name = "default_cofins_rate", precision = 6, scale = 4)
    @Builder.Default
    private BigDecimal defaultCofinsRate = new BigDecimal("3.0000");

    @Column(name = "default_ibs_uf_rate", precision = 6, scale = 4)
    @Builder.Default
    private BigDecimal defaultIbsUfRate = new BigDecimal("0.0500");

    @Column(name = "default_ibs_mun_rate", precision = 6, scale = 4)
    @Builder.Default
    private BigDecimal defaultIbsMunRate = new BigDecimal("0.0500");

    @Column(name = "default_cbs_rate", precision = 6, scale = 4)
    @Builder.Default
    private BigDecimal defaultCbsRate = new BigDecimal("0.9000");

    @Column(name = "default_ibscbs_cst", length = 10)
    @Builder.Default
    private String defaultIbscbsCst = "000";

    @Column(name = "default_c_class_trib", length = 12)
    @Builder.Default
    private String defaultCClassTrib = "000001";

    @Column(name = "nfse_provider", length = 40)
    @Builder.Default
    private String nfseProvider = "ADN_NACIONAL";

    @Column(name = "fiscal_environment", length = 20)
    @Builder.Default
    private String fiscalEnvironment = "HOMOLOGACAO";

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}
