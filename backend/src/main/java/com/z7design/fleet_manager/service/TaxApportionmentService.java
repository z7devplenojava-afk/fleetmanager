package com.z7design.fleet_manager.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.z7design.fleet_manager.exception.ResourceNotFoundException;
import com.z7design.fleet_manager.fiscal.RtcCalculatorClient;
import com.z7design.fleet_manager.model.Company;
import com.z7design.fleet_manager.model.CompanyFiscalProfile;
import com.z7design.fleet_manager.model.ElectronicCte;
import com.z7design.fleet_manager.model.ServiceInvoice;
import com.z7design.fleet_manager.model.TaxEntry;
import com.z7design.fleet_manager.repository.CompanyFiscalProfileRepository;
import com.z7design.fleet_manager.repository.CompanyRepository;
import com.z7design.fleet_manager.repository.ElectronicCteRepository;
import com.z7design.fleet_manager.repository.ServiceInvoiceRepository;
import com.z7design.fleet_manager.repository.TaxEntryRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class TaxApportionmentService {

    private final CompanyFiscalProfileRepository profileRepository;
    private final TaxEntryRepository taxEntryRepository;
    private final CompanyRepository companyRepository;
    private final ServiceInvoiceRepository serviceInvoiceRepository;
    private final ElectronicCteRepository electronicCteRepository;
    private final RtcCalculatorClient rtcCalculatorClient;
    private final ObjectMapper objectMapper;

    public RtcCalculatorClient.RtcHealthStatus checkRtcHealth() {
        return rtcCalculatorClient.checkHealth();
    }

    @Transactional
    public CompanyFiscalProfile getOrCreateProfile(UUID companyId) {
        return profileRepository.findByCompanyId(companyId).orElseGet(() -> {
            Company company = companyRepository.findById(companyId).orElse(null);
            String city = company != null && company.getCity() != null && !company.getCity().isBlank()
                    ? company.getCity().trim()
                    : "Moeda";
            String uf = company != null && company.getState() != null && !company.getState().isBlank()
                    ? company.getState().trim().toUpperCase()
                    : "MG";
            String ibge = resolveKnownIbge(city, uf);

            CompanyFiscalProfile created = CompanyFiscalProfile.builder()
                    .companyId(companyId)
                    .taxRegime("SIMPLES_NACIONAL")
                    .municipalityIbge(ibge)
                    .municipalityName(city)
                    .stateUf(uf)
                    .defaultNbsCode("104011100")
                    .defaultServiceCode("16.01")
                    .defaultIssRate(new BigDecimal("2.0000"))
                    .defaultIcmsRate(new BigDecimal("12.0000"))
                    .defaultPisRate(new BigDecimal("0.6500"))
                    .defaultCofinsRate(new BigDecimal("3.0000"))
                    .defaultIbsUfRate(new BigDecimal("0.0500"))
                    .defaultIbsMunRate(new BigDecimal("0.0500"))
                    .defaultCbsRate(new BigDecimal("0.9000"))
                    .defaultIbscbsCst("000")
                    .defaultCClassTrib("000001")
                    .nfseProvider("ADN_NACIONAL")
                    .fiscalEnvironment("HOMOLOGACAO")
                    .build();
            return profileRepository.save(created);
        });
    }

    @Transactional
    public CompanyFiscalProfile saveProfile(UUID companyId, CompanyFiscalProfile incoming) {
        CompanyFiscalProfile profile = getOrCreateProfile(companyId);
        if (incoming.getTaxRegime() != null && !incoming.getTaxRegime().isBlank()) {
            profile.setTaxRegime(incoming.getTaxRegime().trim().toUpperCase());
        }
        if (incoming.getMunicipalityIbge() != null) profile.setMunicipalityIbge(incoming.getMunicipalityIbge().replaceAll("\\D", ""));
        if (incoming.getMunicipalityName() != null) profile.setMunicipalityName(incoming.getMunicipalityName().trim());
        if (incoming.getStateUf() != null) profile.setStateUf(incoming.getStateUf().trim().toUpperCase());
        if (incoming.getMunicipalRegistration() != null) profile.setMunicipalRegistration(incoming.getMunicipalRegistration().trim());
        if (incoming.getStateRegistration() != null) profile.setStateRegistration(incoming.getStateRegistration().trim());
        if (incoming.getCnaePrincipal() != null) profile.setCnaePrincipal(incoming.getCnaePrincipal().trim());
        if (incoming.getDefaultNbsCode() != null) profile.setDefaultNbsCode(incoming.getDefaultNbsCode().trim());
        if (incoming.getDefaultServiceCode() != null) profile.setDefaultServiceCode(incoming.getDefaultServiceCode().trim());
        if (incoming.getDefaultIssRate() != null) profile.setDefaultIssRate(incoming.getDefaultIssRate());
        if (incoming.getDefaultIcmsRate() != null) profile.setDefaultIcmsRate(incoming.getDefaultIcmsRate());
        if (incoming.getDefaultPisRate() != null) profile.setDefaultPisRate(incoming.getDefaultPisRate());
        if (incoming.getDefaultCofinsRate() != null) profile.setDefaultCofinsRate(incoming.getDefaultCofinsRate());
        if (incoming.getDefaultIbsUfRate() != null) profile.setDefaultIbsUfRate(incoming.getDefaultIbsUfRate());
        if (incoming.getDefaultIbsMunRate() != null) profile.setDefaultIbsMunRate(incoming.getDefaultIbsMunRate());
        if (incoming.getDefaultCbsRate() != null) profile.setDefaultCbsRate(incoming.getDefaultCbsRate());
        if (incoming.getDefaultIbscbsCst() != null) profile.setDefaultIbscbsCst(incoming.getDefaultIbscbsCst().trim());
        if (incoming.getDefaultCClassTrib() != null) profile.setDefaultCClassTrib(incoming.getDefaultCClassTrib().trim());
        if (incoming.getNfseProvider() != null) profile.setNfseProvider(incoming.getNfseProvider().trim().toUpperCase());
        if (incoming.getFiscalEnvironment() != null) profile.setFiscalEnvironment(incoming.getFiscalEnvironment().trim().toUpperCase());
        return profileRepository.save(profile);
    }

    public RtcCalculatorClient.RtcSimulationResult simulate(UUID companyId, RtcCalculatorClient.RtcSimulationInput raw) {
        CompanyFiscalProfile profile = getOrCreateProfile(companyId);
        RtcCalculatorClient.RtcSimulationInput enriched = new RtcCalculatorClient.RtcSimulationInput(
                nonBlank(raw.taxRegime(), profile.getTaxRegime()),
                nonBlank(raw.documentType(), "NFSE"),
                nonBlank(raw.municipalityIbge(), profile.getMunicipalityIbge()),
                nonBlank(raw.stateUf(), profile.getStateUf()),
                nonBlank(raw.nbsOrNcm(), profile.getDefaultNbsCode()),
                nonBlank(raw.cst(), profile.getDefaultIbscbsCst()),
                nonBlank(raw.cClassTrib(), profile.getDefaultCClassTrib()),
                raw.baseValue() != null ? raw.baseValue() : BigDecimal.ZERO,
                raw.issRate() != null ? raw.issRate() : profile.getDefaultIssRate(),
                raw.icmsRate() != null ? raw.icmsRate() : profile.getDefaultIcmsRate(),
                raw.pisRate() != null ? raw.pisRate() : profile.getDefaultPisRate(),
                raw.cofinsRate() != null ? raw.cofinsRate() : profile.getDefaultCofinsRate(),
                raw.ibsUfRate() != null ? raw.ibsUfRate() : profile.getDefaultIbsUfRate(),
                raw.ibsMunRate() != null ? raw.ibsMunRate() : profile.getDefaultIbsMunRate(),
                raw.cbsRate() != null ? raw.cbsRate() : profile.getDefaultCbsRate()
        );
        return rtcCalculatorClient.simulate(enriched);
    }

    @Transactional(readOnly = true)
    public List<TaxEntry> listEntries(UUID companyId, String competence) {
        if (competence != null && !competence.isBlank()) {
            return taxEntryRepository.findByCompanyIdAndCompetenceOrderByCreatedAtDesc(companyId, competence.trim());
        }
        return taxEntryRepository.findByCompanyIdOrderByCompetenceDescCreatedAtDesc(companyId);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getMonthlySummary(UUID companyId, String competence) {
        String comp = normalizeCompetence(competence);
        List<TaxEntry> entries = taxEntryRepository.findByCompanyIdAndCompetenceOrderByCreatedAtDesc(companyId, comp);

        Map<String, Map<String, BigDecimal>> byTax = new LinkedHashMap<>();
        BigDecimal totalDebits = BigDecimal.ZERO;
        BigDecimal totalCredits = BigDecimal.ZERO;
        BigDecimal totalRetentions = BigDecimal.ZERO;
        BigDecimal totalLegacy = BigDecimal.ZERO;
        BigDecimal totalRtc = BigDecimal.ZERO;
        BigDecimal totalPaid = BigDecimal.ZERO;
        BigDecimal totalPending = BigDecimal.ZERO;

        Set<String> rtcTypes = Set.of("IBS_UF", "IBS_MUN", "CBS", "IS");

        for (TaxEntry e : entries) {
            if ("CANCELADO".equalsIgnoreCase(e.getStatus())) continue;
            BigDecimal amt = e.getTaxAmount() != null ? e.getTaxAmount() : BigDecimal.ZERO;
            String t = e.getTaxType() != null ? e.getTaxType().toUpperCase() : "OUTROS";
            String kind = e.getEntryType() != null ? e.getEntryType().toUpperCase() : "DEBITO";

            Map<String, BigDecimal> bucket = byTax.computeIfAbsent(t, k -> {
                Map<String, BigDecimal> m = new LinkedHashMap<>();
                m.put("debits", BigDecimal.ZERO);
                m.put("credits", BigDecimal.ZERO);
                m.put("retentions", BigDecimal.ZERO);
                m.put("net", BigDecimal.ZERO);
                return m;
            });

            if ("CREDITO".equals(kind)) {
                bucket.put("credits", bucket.get("credits").add(amt));
                bucket.put("net", bucket.get("net").subtract(amt));
                totalCredits = totalCredits.add(amt);
            } else if ("RETENCAO".equals(kind)) {
                bucket.put("retentions", bucket.get("retentions").add(amt));
                bucket.put("net", bucket.get("net").subtract(amt));
                totalRetentions = totalRetentions.add(amt);
            } else {
                bucket.put("debits", bucket.get("debits").add(amt));
                bucket.put("net", bucket.get("net").add(amt));
                totalDebits = totalDebits.add(amt);
                if (rtcTypes.contains(t)) {
                    totalRtc = totalRtc.add(amt);
                } else {
                    totalLegacy = totalLegacy.add(amt);
                }
                if ("PAGO".equalsIgnoreCase(e.getStatus())) {
                    totalPaid = totalPaid.add(amt);
                } else {
                    totalPending = totalPending.add(amt);
                }
            }
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("competence", comp);
        result.put("totalEntries", entries.size());
        result.put("totalDebits", totalDebits);
        result.put("totalCredits", totalCredits);
        result.put("totalRetentions", totalRetentions);
        result.put("netPayable", totalDebits.subtract(totalCredits).subtract(totalRetentions).max(BigDecimal.ZERO));
        result.put("totalLegacyTaxes", totalLegacy);
        result.put("totalRtcTaxes", totalRtc);
        result.put("totalPaid", totalPaid);
        result.put("totalPending", totalPending);
        result.put("byTaxType", byTax);
        return result;
    }

    @Transactional
    public TaxEntry createManualEntry(UUID companyId, TaxEntry incoming, String username) {
        CompanyFiscalProfile profile = getOrCreateProfile(companyId);
        BigDecimal base = incoming.getCalculationBase() != null ? incoming.getCalculationBase() : BigDecimal.ZERO;
        BigDecimal rate = incoming.getRate() != null ? incoming.getRate() : BigDecimal.ZERO;
        BigDecimal amount = incoming.getTaxAmount();
        if (amount == null || (amount.compareTo(BigDecimal.ZERO) == 0 && base.compareTo(BigDecimal.ZERO) > 0 && rate.compareTo(BigDecimal.ZERO) > 0)) {
            amount = base.multiply(rate).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
        }

        TaxEntry entry = TaxEntry.builder()
                .companyId(companyId)
                .competence(normalizeCompetence(incoming.getCompetence()))
                .entryType(nonBlank(incoming.getEntryType(), "DEBITO").toUpperCase())
                .taxType(nonBlank(incoming.getTaxType(), "ISS").toUpperCase())
                .sourceDocumentType(nonBlank(incoming.getSourceDocumentType(), "MANUAL").toUpperCase())
                .sourceDocumentId(incoming.getSourceDocumentId())
                .sourceDocumentNumber(incoming.getSourceDocumentNumber())
                .municipalityIbge(nonBlank(incoming.getMunicipalityIbge(), profile.getMunicipalityIbge()))
                .municipalityName(nonBlank(incoming.getMunicipalityName(), profile.getMunicipalityName()))
                .stateUf(nonBlank(incoming.getStateUf(), profile.getStateUf()))
                .cClassTrib(nonBlank(incoming.getCClassTrib(), profile.getDefaultCClassTrib()))
                .cst(nonBlank(incoming.getCst(), profile.getDefaultIbscbsCst()))
                .nbsOrNcm(nonBlank(incoming.getNbsOrNcm(), profile.getDefaultNbsCode()))
                .calculationBase(base)
                .rate(rate)
                .taxAmount(amount)
                .status(nonBlank(incoming.getStatus(), "LANCADO").toUpperCase())
                .dueDate(incoming.getDueDate())
                .calculationEngine(nonBlank(incoming.getCalculationEngine(), "MANUAL"))
                .calculationMemory(incoming.getCalculationMemory())
                .notes(incoming.getNotes())
                .createdBy(username)
                .build();
        return taxEntryRepository.save(entry);
    }

    @Transactional
    public List<TaxEntry> launchSimulation(
            UUID companyId,
            String competence,
            RtcCalculatorClient.RtcSimulationInput input,
            String sourceDocumentNumber,
            LocalDate dueDate,
            String username) {
        CompanyFiscalProfile profile = getOrCreateProfile(companyId);
        RtcCalculatorClient.RtcSimulationResult sim = simulate(companyId, input);
        String comp = normalizeCompetence(competence);
        String docType = nonBlank(input.documentType(), "NFSE").toUpperCase();
        String memory = toJsonSafe(sim);
        List<TaxEntry> created = new ArrayList<>();

        addEntryIfPositive(created, companyId, comp, docType, null, sourceDocumentNumber, profile, input, "ISS",
                input.issRate() != null ? input.issRate() : profile.getDefaultIssRate(), sim.issAmount(), sim.engine(), memory, dueDate, username);
        addEntryIfPositive(created, companyId, comp, docType, null, sourceDocumentNumber, profile, input, "ICMS",
                input.icmsRate() != null ? input.icmsRate() : profile.getDefaultIcmsRate(), sim.icmsAmount(), sim.engine(), memory, dueDate, username);
        addEntryIfPositive(created, companyId, comp, docType, null, sourceDocumentNumber, profile, input, "PIS",
                input.pisRate() != null ? input.pisRate() : profile.getDefaultPisRate(), sim.pisAmount(), sim.engine(), memory, dueDate, username);
        addEntryIfPositive(created, companyId, comp, docType, null, sourceDocumentNumber, profile, input, "COFINS",
                input.cofinsRate() != null ? input.cofinsRate() : profile.getDefaultCofinsRate(), sim.cofinsAmount(), sim.engine(), memory, dueDate, username);
        addEntryIfPositive(created, companyId, comp, docType, null, sourceDocumentNumber, profile, input, "IBS_UF",
                input.ibsUfRate() != null ? input.ibsUfRate() : profile.getDefaultIbsUfRate(), sim.ibsUfAmount(), sim.engine(), memory, dueDate, username);
        addEntryIfPositive(created, companyId, comp, docType, null, sourceDocumentNumber, profile, input, "IBS_MUN",
                input.ibsMunRate() != null ? input.ibsMunRate() : profile.getDefaultIbsMunRate(), sim.ibsMunAmount(), sim.engine(), memory, dueDate, username);
        addEntryIfPositive(created, companyId, comp, docType, null, sourceDocumentNumber, profile, input, "CBS",
                input.cbsRate() != null ? input.cbsRate() : profile.getDefaultCbsRate(), sim.cbsAmount(), sim.engine(), memory, dueDate, username);

        return created;
    }

    @Transactional
    public Map<String, Object> autoApportionFromDocuments(UUID companyId, String competence, String username) {
        String comp = normalizeCompetence(competence);
        CompanyFiscalProfile profile = getOrCreateProfile(companyId);
        int processedDocs = 0;
        int createdEntries = 0;

        // 1. Apura NFS-e emitidas na competência
        List<ServiceInvoice> nfses = serviceInvoiceRepository.findByCompanyIdOrderByEmissionDateDesc(companyId);
        for (ServiceInvoice inv : nfses) {
            if (inv.getStatus() != null && inv.getStatus().toUpperCase().contains("CANCEL")) continue;
            String invComp = inv.getCompetence() != null && inv.getCompetence().length() >= 7
                    ? inv.getCompetence().substring(0, 7)
                    : (inv.getEmissionDate() != null ? YearMonth.from(inv.getEmissionDate()).toString() : null);
            if (!comp.equals(invComp)) continue;

            processedDocs++;
            BigDecimal base = inv.getGrossAmount() != null ? inv.getGrossAmount() : BigDecimal.ZERO;
            RtcCalculatorClient.RtcSimulationInput input = new RtcCalculatorClient.RtcSimulationInput(
                    profile.getTaxRegime(),
                    "NFSE",
                    nonBlank(inv.getMunicipalityCode(), profile.getMunicipalityIbge()),
                    nonBlank(inv.getIssuerState(), profile.getStateUf()),
                    nonBlank(inv.getNbsCode(), profile.getDefaultNbsCode()),
                    profile.getDefaultIbscbsCst(),
                    profile.getDefaultCClassTrib(),
                    base,
                    inv.getIssRate() != null ? inv.getIssRate() : profile.getDefaultIssRate(),
                    BigDecimal.ZERO,
                    profile.getDefaultPisRate(),
                    profile.getDefaultCofinsRate(),
                    profile.getDefaultIbsUfRate(),
                    profile.getDefaultIbsMunRate(),
                    profile.getDefaultCbsRate()
            );
            RtcCalculatorClient.RtcSimulationResult sim = rtcCalculatorClient.simulate(input);
            String memory = toJsonSafe(sim);
            String docNum = "NFS-e " + inv.getNumber();

            createdEntries += saveIfNotExists(companyId, comp, "NFSE", inv.getId(), docNum,
                    inv.isIssWithheld() ? "RETENCAO" : "DEBITO", "ISS", base,
                    inv.getIssRate() != null ? inv.getIssRate() : profile.getDefaultIssRate(),
                    inv.getIssAmount() != null && inv.getIssAmount().compareTo(BigDecimal.ZERO) > 0 ? inv.getIssAmount() : sim.issAmount(),
                    profile, input, sim.engine(), memory, inv.getDueDate(), username);
            createdEntries += saveIfNotExists(companyId, comp, "NFSE", inv.getId(), docNum, "DEBITO", "PIS",
                    base, profile.getDefaultPisRate(), sim.pisAmount(), profile, input, sim.engine(), memory, inv.getDueDate(), username);
            createdEntries += saveIfNotExists(companyId, comp, "NFSE", inv.getId(), docNum, "DEBITO", "COFINS",
                    base, profile.getDefaultCofinsRate(), sim.cofinsAmount(), profile, input, sim.engine(), memory, inv.getDueDate(), username);
            createdEntries += saveIfNotExists(companyId, comp, "NFSE", inv.getId(), docNum, "DEBITO", "IBS_UF",
                    base, profile.getDefaultIbsUfRate(), sim.ibsUfAmount(), profile, input, sim.engine(), memory, inv.getDueDate(), username);
            createdEntries += saveIfNotExists(companyId, comp, "NFSE", inv.getId(), docNum, "DEBITO", "IBS_MUN",
                    base, profile.getDefaultIbsMunRate(), sim.ibsMunAmount(), profile, input, sim.engine(), memory, inv.getDueDate(), username);
            createdEntries += saveIfNotExists(companyId, comp, "NFSE", inv.getId(), docNum, "DEBITO", "CBS",
                    base, profile.getDefaultCbsRate(), sim.cbsAmount(), profile, input, sim.engine(), memory, inv.getDueDate(), username);
        }

        // 2. Apura CT-e / CT-e OS emitidos na competência
        List<ElectronicCte> ctes = electronicCteRepository.findByCompanyIdOrderByEmissionDateDesc(companyId);
        for (ElectronicCte cte : ctes) {
            if (cte.getStatus() != null && cte.getStatus().toUpperCase().contains("CANCEL")) continue;
            if (cte.getEmissionDate() == null) continue;
            String cteComp = YearMonth.from(cte.getEmissionDate()).toString();
            if (!comp.equals(cteComp)) continue;

            processedDocs++;
            BigDecimal base = cte.getIcmsBase() != null && cte.getIcmsBase().compareTo(BigDecimal.ZERO) > 0
                    ? cte.getIcmsBase()
                    : (cte.getFreightValue() != null ? cte.getFreightValue() : BigDecimal.ZERO);
            RtcCalculatorClient.RtcSimulationInput input = new RtcCalculatorClient.RtcSimulationInput(
                    profile.getTaxRegime(),
                    "CTE",
                    profile.getMunicipalityIbge(),
                    nonBlank(cte.getIssuerState(), profile.getStateUf()),
                    profile.getDefaultNbsCode(),
                    profile.getDefaultIbscbsCst(),
                    profile.getDefaultCClassTrib(),
                    base,
                    BigDecimal.ZERO,
                    cte.getIcmsRate() != null ? cte.getIcmsRate() : profile.getDefaultIcmsRate(),
                    profile.getDefaultPisRate(),
                    profile.getDefaultCofinsRate(),
                    profile.getDefaultIbsUfRate(),
                    profile.getDefaultIbsMunRate(),
                    profile.getDefaultCbsRate()
            );
            RtcCalculatorClient.RtcSimulationResult sim = rtcCalculatorClient.simulate(input);
            String memory = toJsonSafe(sim);
            String docNum = "CT-e " + cte.getNumber();

            createdEntries += saveIfNotExists(companyId, comp, "CTE", cte.getId(), docNum, "DEBITO", "ICMS",
                    base, cte.getIcmsRate() != null ? cte.getIcmsRate() : profile.getDefaultIcmsRate(),
                    cte.getIcmsValue() != null && cte.getIcmsValue().compareTo(BigDecimal.ZERO) > 0 ? cte.getIcmsValue() : sim.icmsAmount(),
                    profile, input, sim.engine(), memory, null, username);
            createdEntries += saveIfNotExists(companyId, comp, "CTE", cte.getId(), docNum, "DEBITO", "IBS_UF",
                    base, profile.getDefaultIbsUfRate(), sim.ibsUfAmount(), profile, input, sim.engine(), memory, null, username);
            createdEntries += saveIfNotExists(companyId, comp, "CTE", cte.getId(), docNum, "DEBITO", "IBS_MUN",
                    base, profile.getDefaultIbsMunRate(), sim.ibsMunAmount(), profile, input, sim.engine(), memory, null, username);
            createdEntries += saveIfNotExists(companyId, comp, "CTE", cte.getId(), docNum, "DEBITO", "CBS",
                    base, profile.getDefaultCbsRate(), sim.cbsAmount(), profile, input, sim.engine(), memory, null, username);
        }

        return Map.of(
                "competence", comp,
                "processedDocuments", processedDocs,
                "createdEntries", createdEntries
        );
    }

    @Transactional
    public TaxEntry updateStatus(UUID companyId, UUID entryId, String status) {
        TaxEntry entry = taxEntryRepository.findById(entryId)
                .orElseThrow(() -> new ResourceNotFoundException("Lançamento fiscal não encontrado: " + entryId));
        if (!companyId.equals(entry.getCompanyId())) {
            throw new ResourceNotFoundException("Lançamento fiscal não pertence à empresa atual.");
        }
        String normalized = nonBlank(status, "APURADO").toUpperCase();
        entry.setStatus(normalized);
        if ("PAGO".equals(normalized)) {
            entry.setPaidAt(LocalDateTime.now());
        } else if (!"PAGO".equals(normalized)) {
            entry.setPaidAt(null);
        }
        return taxEntryRepository.save(entry);
    }

    @Transactional
    public void deleteEntry(UUID companyId, UUID entryId) {
        TaxEntry entry = taxEntryRepository.findById(entryId)
                .orElseThrow(() -> new ResourceNotFoundException("Lançamento fiscal não encontrado: " + entryId));
        if (!companyId.equals(entry.getCompanyId())) {
            throw new ResourceNotFoundException("Lançamento fiscal não pertence à empresa atual.");
        }
        taxEntryRepository.delete(entry);
    }

    private void addEntryIfPositive(
            List<TaxEntry> created, UUID companyId, String comp, String docType, UUID docId, String docNum,
            CompanyFiscalProfile profile, RtcCalculatorClient.RtcSimulationInput input,
            String taxType, BigDecimal rate, BigDecimal amount, String engine, String memory, LocalDate dueDate, String username) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) return;
        TaxEntry saved = taxEntryRepository.save(TaxEntry.builder()
                .companyId(companyId)
                .competence(comp)
                .entryType("DEBITO")
                .taxType(taxType)
                .sourceDocumentType(docType)
                .sourceDocumentId(docId)
                .sourceDocumentNumber(docNum)
                .municipalityIbge(nonBlank(input.municipalityIbge(), profile.getMunicipalityIbge()))
                .municipalityName(profile.getMunicipalityName())
                .stateUf(nonBlank(input.stateUf(), profile.getStateUf()))
                .cClassTrib(nonBlank(input.cClassTrib(), profile.getDefaultCClassTrib()))
                .cst(nonBlank(input.cst(), profile.getDefaultIbscbsCst()))
                .nbsOrNcm(nonBlank(input.nbsOrNcm(), profile.getDefaultNbsCode()))
                .calculationBase(input.baseValue() != null ? input.baseValue() : BigDecimal.ZERO)
                .rate(rate != null ? rate : BigDecimal.ZERO)
                .taxAmount(amount)
                .status("APURADO")
                .dueDate(dueDate)
                .calculationEngine(engine)
                .calculationMemory(memory)
                .createdBy(username)
                .build());
        created.add(saved);
    }

    private int saveIfNotExists(
            UUID companyId, String comp, String docType, UUID docId, String docNum, String entryType,
            String taxType, BigDecimal base, BigDecimal rate, BigDecimal amount,
            CompanyFiscalProfile profile, RtcCalculatorClient.RtcSimulationInput input,
            String engine, String memory, LocalDate dueDate, String username) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) return 0;
        if (docId != null && taxEntryRepository.existsByCompanyIdAndSourceDocumentTypeAndSourceDocumentIdAndTaxType(
                companyId, docType, docId, taxType)) {
            return 0;
        }
        taxEntryRepository.save(TaxEntry.builder()
                .companyId(companyId)
                .competence(comp)
                .entryType(entryType)
                .taxType(taxType)
                .sourceDocumentType(docType)
                .sourceDocumentId(docId)
                .sourceDocumentNumber(docNum)
                .municipalityIbge(nonBlank(input.municipalityIbge(), profile.getMunicipalityIbge()))
                .municipalityName(profile.getMunicipalityName())
                .stateUf(nonBlank(input.stateUf(), profile.getStateUf()))
                .cClassTrib(nonBlank(input.cClassTrib(), profile.getDefaultCClassTrib()))
                .cst(nonBlank(input.cst(), profile.getDefaultIbscbsCst()))
                .nbsOrNcm(nonBlank(input.nbsOrNcm(), profile.getDefaultNbsCode()))
                .calculationBase(base)
                .rate(rate != null ? rate : BigDecimal.ZERO)
                .taxAmount(amount)
                .status("APURADO")
                .dueDate(dueDate)
                .calculationEngine(engine)
                .calculationMemory(memory)
                .createdBy(username)
                .build());
        return 1;
    }

    private String toJsonSafe(Object obj) {
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (Exception e) {
            return null;
        }
    }

    private static String normalizeCompetence(String raw) {
        if (raw != null && raw.matches("\\d{4}-\\d{2}")) return raw;
        return YearMonth.now().toString();
    }

    private static String nonBlank(String value, String fallback) {
        return (value != null && !value.isBlank()) ? value.trim() : fallback;
    }

    private static String resolveKnownIbge(String city, String uf) {
        if (city == null) return "3142304";
        String norm = city.toLowerCase(Locale.ROOT);
        if (norm.contains("moeda")) return "3142304";
        if (norm.contains("belo horizonte")) return "3106200";
        if (norm.contains("contagem")) return "3118601";
        if (norm.contains("betim")) return "3106705";
        if (norm.contains("nova lima")) return "3144805";
        if (norm.contains("brumadinho")) return "3109006";
        if (norm.contains("itabirito")) return "3131901";
        if (norm.contains("ibirite") || norm.contains("ibirité")) return "3129806";
        return "MG".equalsIgnoreCase(uf) ? "3142304" : "3106200";
    }
}
