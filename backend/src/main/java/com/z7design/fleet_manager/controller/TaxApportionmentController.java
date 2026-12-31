package com.z7design.fleet_manager.controller;

import com.z7design.fleet_manager.fiscal.RtcCalculatorClient;
import com.z7design.fleet_manager.model.CompanyFiscalProfile;
import com.z7design.fleet_manager.model.TaxEntry;
import com.z7design.fleet_manager.model.User;
import com.z7design.fleet_manager.service.AuthenticationService;
import com.z7design.fleet_manager.service.TaxApportionmentService;
import com.z7design.fleet_manager.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping({"/api/fiscal/taxes", "/api/v1/fiscal/taxes"})
@RequiredArgsConstructor
public class TaxApportionmentController {

    private final TaxApportionmentService taxService;
    private final AuthenticationService authenticationService;

    public record LaunchSimulationRequest(
            String competence,
            String sourceDocumentNumber,
            LocalDate dueDate,
            RtcCalculatorClient.RtcSimulationInput simulation
    ) {}

    @GetMapping("/rtc/health")
    public ResponseEntity<RtcCalculatorClient.RtcHealthStatus> rtcHealth() {
        return ResponseEntity.ok(taxService.checkRtcHealth());
    }

    @GetMapping("/profile")
    public ResponseEntity<CompanyFiscalProfile> getProfile() {
        return ResponseEntity.ok(taxService.getOrCreateProfile(resolveCompanyId()));
    }

    @PutMapping("/profile")
    public ResponseEntity<CompanyFiscalProfile> saveProfile(@RequestBody CompanyFiscalProfile incoming) {
        return ResponseEntity.ok(taxService.saveProfile(resolveCompanyId(), incoming));
    }

    @PostMapping("/simulate")
    public ResponseEntity<RtcCalculatorClient.RtcSimulationResult> simulate(
            @RequestBody RtcCalculatorClient.RtcSimulationInput input) {
        return ResponseEntity.ok(taxService.simulate(resolveCompanyId(), input));
    }

    @PostMapping("/launch-simulation")
    public ResponseEntity<List<TaxEntry>> launchSimulation(@RequestBody LaunchSimulationRequest req) {
        return ResponseEntity.ok(taxService.launchSimulation(
                resolveCompanyId(),
                req.competence(),
                req.simulation(),
                req.sourceDocumentNumber(),
                req.dueDate(),
                resolveUsername()
        ));
    }

    @PostMapping("/auto-apportion")
    public ResponseEntity<Map<String, Object>> autoApportion(
            @RequestParam(value = "competence", required = false) String competence) {
        return ResponseEntity.ok(taxService.autoApportionFromDocuments(
                resolveCompanyId(), competence, resolveUsername()));
    }

    @GetMapping("/summary")
    public ResponseEntity<Map<String, Object>> summary(
            @RequestParam(value = "competence", required = false) String competence) {
        return ResponseEntity.ok(taxService.getMonthlySummary(resolveCompanyId(), competence));
    }

    @GetMapping("/entries")
    public ResponseEntity<List<TaxEntry>> listEntries(
            @RequestParam(value = "competence", required = false) String competence) {
        return ResponseEntity.ok(taxService.listEntries(resolveCompanyId(), competence));
    }

    @PostMapping("/entries")
    public ResponseEntity<TaxEntry> createManualEntry(@RequestBody TaxEntry entry) {
        return ResponseEntity.ok(taxService.createManualEntry(resolveCompanyId(), entry, resolveUsername()));
    }

    @PatchMapping("/entries/{id}/status")
    public ResponseEntity<TaxEntry> updateStatus(
            @PathVariable("id") UUID id,
            @RequestBody Map<String, String> body) {
        return ResponseEntity.ok(taxService.updateStatus(resolveCompanyId(), id, body.get("status")));
    }

    @DeleteMapping("/entries/{id}")
    public ResponseEntity<Void> deleteEntry(@PathVariable("id") UUID id) {
        taxService.deleteEntry(resolveCompanyId(), id);
        return ResponseEntity.noContent().build();
    }

    private UUID resolveCompanyId() {
        UUID companyId = TenantContext.get();
        if (companyId != null) return companyId;
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        User user = authenticationService.getCurrentUser(auth);
        if (user != null && user.getCompanyId() != null) {
            return user.getCompanyId();
        }
        throw new IllegalStateException("Empresa não identificada no contexto da requisição.");
    }

    private String resolveUsername() {
        try {
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            User user = authenticationService.getCurrentUser(auth);
            if (user != null) {
                return user.getName() != null ? user.getName() : user.getUsername();
            }
        } catch (Exception ignored) {}
        return "Usuário";
    }
}
