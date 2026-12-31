package com.z7design.fleet_manager.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "nfse_municipality_rules")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class NfseMunicipalityRule {

    @Id
    @Column(name = "ibge_code", length = 7, nullable = false)
    private String ibgeCode;

    @Column(name = "municipality_name", length = 120, nullable = false)
    private String municipalityName;

    @Column(name = "state_uf", length = 2, nullable = false)
    @Builder.Default
    private String stateUf = "MG";

    /** ADN_NACIONAL | ABRASF_204 | MUNICIPAL_PROPRIO */
    @Column(name = "provider_type", length = 40, nullable = false)
    @Builder.Default
    private String providerType = "ADN_NACIONAL";

    @Column(name = "adn_convenio_ativo", nullable = false)
    @Builder.Default
    private boolean adnConvenioAtivo = true;

    @Column(name = "adn_emissor_publico", nullable = false)
    @Builder.Default
    private boolean adnEmissorPublico = true;

    @Column(name = "default_iss_rate", precision = 6, scale = 4)
    @Builder.Default
    private BigDecimal defaultIssRate = new BigDecimal("2.0000");

    @Column(name = "default_service_code", length = 20)
    @Builder.Default
    private String defaultServiceCode = "160101";

    @Column(name = "default_nbs_code", length = 20)
    @Builder.Default
    private String defaultNbsCode = "104011100";

    @Column(name = "default_c_ind_op", length = 10)
    @Builder.Default
    private String defaultCIndOp = "010101";

    @Column(name = "default_ibscbs_cst", length = 10)
    @Builder.Default
    private String defaultIbscbsCst = "000";

    @Column(name = "default_c_class_trib", length = 12)
    @Builder.Default
    private String defaultCClassTrib = "000001";

    @Column(name = "webservice_homologacao", length = 255)
    private String webserviceHomologacao;

    @Column(name = "webservice_producao", length = 255)
    private String webserviceProducao;

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    @Column(name = "adn_raw_payload", columnDefinition = "TEXT")
    private String adnRawPayload;

    @Column(name = "last_synced_at")
    private LocalDateTime lastSyncedAt;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
}
