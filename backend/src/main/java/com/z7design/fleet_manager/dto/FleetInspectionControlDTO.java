package com.z7design.fleet_manager.dto;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.z7design.fleet_manager.model.FleetInspectionControl;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class FleetInspectionControlDTO {

    private UUID id;
    private UUID companyId;
    private UUID vehicleId;
    private String plate;
    private String vehicleEquipment;
    private String category;
    private UUID clientId;
    private String clientName;
    private String locationCity;
    private UUID contractId;
    private String contractInfo;
    private Boolean isAggregated;
    private String aggregatedOwner;
    private String laborType;

    @JsonFormat(pattern = "yyyy-MM-dd")
    private LocalDate lastInspectionDate;

    @JsonFormat(pattern = "yyyy-MM-dd")
    private LocalDate nextInspectionDate;

    private Integer intervalDays;
    private Integer daysRemaining;
    private String dateStatus;

    private Integer lastInspectionKm;
    private Integer currentKm;
    private Integer nextInspectionKm;
    private Integer intervalKm;
    private Integer kmRemaining;
    private String kmStatus;

    private String overallStatus;
    private String situationNotes;
    private UUID lastWorkOrderId;
    private Boolean active;

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public static FleetInspectionControlDTO fromEntity(FleetInspectionControl entity) {
        if (entity == null) return null;
        return FleetInspectionControlDTO.builder()
                .id(entity.getId())
                .companyId(entity.getCompanyId())
                .vehicleId(entity.getVehicleId())
                .plate(entity.getPlate())
                .vehicleEquipment(entity.getVehicleEquipment())
                .category(entity.getCategory())
                .clientId(entity.getClientId())
                .clientName(entity.getClientName())
                .locationCity(entity.getLocationCity())
                .contractId(entity.getContractId())
                .contractInfo(entity.getContractInfo())
                .isAggregated(entity.getIsAggregated())
                .aggregatedOwner(entity.getAggregatedOwner())
                .laborType(entity.getLaborType())
                .lastInspectionDate(entity.getLastInspectionDate())
                .nextInspectionDate(entity.getNextInspectionDate())
                .intervalDays(entity.getIntervalDays())
                .daysRemaining(entity.getDaysRemaining())
                .dateStatus(entity.getDateStatus())
                .lastInspectionKm(entity.getLastInspectionKm())
                .currentKm(entity.getCurrentKm())
                .nextInspectionKm(entity.getNextInspectionKm())
                .intervalKm(entity.getIntervalKm())
                .kmRemaining(entity.getKmRemaining())
                .kmStatus(entity.getKmStatus())
                .overallStatus(entity.getOverallStatus())
                .situationNotes(entity.getSituationNotes())
                .lastWorkOrderId(entity.getLastWorkOrderId())
                .active(entity.getActive())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .build();
    }
}
