package com.z7design.fleet_manager.model;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.z7design.fleet_manager.tenant.TenantAware;
import com.z7design.fleet_manager.tenant.TenantEntityListener;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.Filter;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

@Entity
@Table(name = "fleet_inspection_controls")
@EntityListeners(TenantEntityListener.class)
@Data
@NoArgsConstructor
@AllArgsConstructor
@Filter(name = "tenantFilter", condition = "company_id = :companyId")
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class FleetInspectionControl implements TenantAware {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "company_id", nullable = false)
    private UUID companyId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "company_id", insertable = false, updatable = false)
    private Company company;

    @Column(name = "vehicle_id")
    private UUID vehicleId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "vehicle_id", insertable = false, updatable = false)
    private Vehicle vehicle;

    @Column(name = "plate", nullable = false, length = 20)
    private String plate;

    @Column(name = "vehicle_equipment", length = 100)
    private String vehicleEquipment;

    @Column(name = "category", nullable = false, length = 50)
    private String category = "REVISAO_OLEO_FILTROS"; // REVISAO_OLEO_FILTROS, CRONOTACOGRAFO, PREVENTIVA_MENSAL, CRACHA_ACESSO

    @Column(name = "client_id")
    private UUID clientId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "client_id", insertable = false, updatable = false)
    private Client client;

    @Column(name = "client_name", length = 150)
    private String clientName;

    @Column(name = "location_city", length = 150)
    private String locationCity;

    @Column(name = "contract_id")
    private UUID contractId;

    @Column(name = "contract_info", length = 150)
    private String contractInfo;

    @Column(name = "is_aggregated", nullable = false)
    private Boolean isAggregated = false;

    @Column(name = "aggregated_owner", length = 100)
    private String aggregatedOwner = "VSS";

    @Column(name = "labor_type", length = 50)
    private String laborType = "PROPRIA"; // PROPRIA, SEM_MAO_DE_OBRA, TERCEIRIZADA

    @Column(name = "last_inspection_date")
    @JsonFormat(pattern = "yyyy-MM-dd")
    private LocalDate lastInspectionDate;

    @Column(name = "next_inspection_date")
    @JsonFormat(pattern = "yyyy-MM-dd")
    private LocalDate nextInspectionDate;

    @Column(name = "interval_days")
    private Integer intervalDays = 30;

    @Column(name = "days_remaining")
    private Integer daysRemaining;

    @Column(name = "date_status", nullable = false, length = 30)
    private String dateStatus = "OK"; // OK, ATENCAO, VENCIDO, SEM_INFORMACAO

    @Column(name = "last_inspection_km")
    private Integer lastInspectionKm;

    @Column(name = "current_km")
    private Integer currentKm;

    @Column(name = "next_inspection_km")
    private Integer nextInspectionKm;

    @Column(name = "interval_km")
    private Integer intervalKm = 20000;

    @Column(name = "km_remaining")
    private Integer kmRemaining;

    @Column(name = "km_status", nullable = false, length = 30)
    private String kmStatus = "OK"; // OK, ATENCAO, VENCIDO, SEM_INFORMACAO

    @Column(name = "overall_status", nullable = false, length = 30)
    private String overallStatus = "OK"; // OK, ATENCAO, VENCIDO, SEM_INFORMACAO

    @Column(name = "situation_notes", columnDefinition = "TEXT")
    private String situationNotes;

    @Column(name = "last_work_order_id")
    private UUID lastWorkOrderId;

    @Column(name = "active", nullable = false)
    private Boolean active = true;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    /**
     * Calcula automaticamente dias restantes, km restante e status de conformidade
     */
    @PrePersist
    @PreUpdate
    public void calculateStatuses() {
        LocalDate today = LocalDate.now();

        // 1. Status por Data
        if (nextInspectionDate != null) {
            long days = ChronoUnit.DAYS.between(today, nextInspectionDate);
            this.daysRemaining = (int) days;
            if (days < 0) {
                this.dateStatus = "VENCIDO";
            } else if (days <= 15) {
                this.dateStatus = "ATENCAO";
            } else {
                this.dateStatus = "OK";
            }
        } else {
            this.dateStatus = "SEM_INFORMACAO";
            this.daysRemaining = null;
        }

        // 2. Status por KM
        if (nextInspectionKm != null && currentKm != null) {
            this.kmRemaining = nextInspectionKm - currentKm;
            if (this.kmRemaining < 0) {
                this.kmStatus = "VENCIDO";
            } else if (this.kmRemaining <= 1000) {
                this.kmStatus = "ATENCAO";
            } else {
                this.kmStatus = "OK";
            }
        } else {
            this.kmStatus = "SEM_INFORMACAO";
            this.kmRemaining = null;
        }

        // 3. Status Geral (o mais crítico prevalece)
        if ("VENCIDO".equals(dateStatus) || "VENCIDO".equals(kmStatus)) {
            this.overallStatus = "VENCIDO";
        } else if ("ATENCAO".equals(dateStatus) || "ATENCAO".equals(kmStatus)) {
            this.overallStatus = "ATENCAO";
        } else if ("OK".equals(dateStatus) || "OK".equals(kmStatus)) {
            this.overallStatus = "OK";
        } else {
            this.overallStatus = "SEM_INFORMACAO";
        }
    }
}
