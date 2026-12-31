package com.z7design.fleet_manager.service;

import com.z7design.fleet_manager.fiscal.FiscalCertificateMaterial;
import com.z7design.fleet_manager.fiscal.NfseAdnParametersClient;
import com.z7design.fleet_manager.model.NfseMunicipalityRule;
import com.z7design.fleet_manager.repository.NfseMunicipalityRuleRepository;
import com.z7design.fleet_manager.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Roteador Municipal Automático de NFS-e.
 * Identifica o município pelo código IBGE (7 dígitos), retorna o provedor ativo (ADN Nacional vs ABRASF/Municipal),
 * alíquotas padrão e parâmetros da Reforma Tributária (IBS/CBS), além de sincronizar ao vivo com o ADN.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class NfseMunicipalityRouterService {

    private final NfseMunicipalityRuleRepository ruleRepository;
    private final NfseAdnParametersClient adnClient;
    private final FiscalCertificateService certificateService;

    @Transactional(readOnly = true)
    public List<NfseMunicipalityRule> listCatalog(String search) {
        if (search != null && !search.isBlank()) {
            String q = search.trim();
            return ruleRepository.findByMunicipalityNameContainingIgnoreCaseOrIbgeCodeContainingOrderByMunicipalityNameAsc(q, q);
        }
        return ruleRepository.findAllByOrderByMunicipalityNameAsc();
    }

    @Transactional
    public NfseMunicipalityRule resolveByIbge(String ibgeCode) {
        String clean = sanitizeIbge(ibgeCode);
        return ruleRepository.findById(clean).orElseGet(() -> NfseMunicipalityRule.builder()
                .ibgeCode(clean)
                .municipalityName("Município IBGE " + clean)
                .stateUf(inferUfFromIbge(clean))
                .providerType("ADN_NACIONAL")
                .adnConvenioAtivo(true)
                .adnEmissorPublico(true)
                .defaultIssRate(new BigDecimal("2.0000"))
                .defaultServiceCode("160101")
                .defaultNbsCode("104011100")
                .defaultCIndOp("010101")
                .defaultIbscbsCst("000")
                .defaultCClassTrib("000001")
                .webserviceHomologacao("https://sefin.producaorestrita.nfse.gov.br/API/SefinNacional")
                .webserviceProducao("https://sefin.nfse.gov.br/SefinNacional")
                .notes("Município ainda não sincronizado. Suba o certificado A1 e clique em Sincronizar ADN para validar convênio e alíquota oficial.")
                .build());
    }

    @Transactional
    public NfseMunicipalityRule upsertRule(String ibgeCode, NfseMunicipalityRule incoming) {
        String clean = sanitizeIbge(ibgeCode);
        NfseMunicipalityRule rule = ruleRepository.findById(clean).orElseGet(() -> resolveByIbge(clean));
        rule.setIbgeCode(clean);
        if (incoming.getMunicipalityName() != null && !incoming.getMunicipalityName().isBlank()) {
            rule.setMunicipalityName(incoming.getMunicipalityName().trim());
        }
        if (incoming.getStateUf() != null && !incoming.getStateUf().isBlank()) {
            rule.setStateUf(incoming.getStateUf().trim().toUpperCase());
        }
        if (incoming.getProviderType() != null && !incoming.getProviderType().isBlank()) {
            rule.setProviderType(incoming.getProviderType().trim().toUpperCase());
        }
        rule.setAdnConvenioAtivo(incoming.isAdnConvenioAtivo());
        rule.setAdnEmissorPublico(incoming.isAdnEmissorPublico());
        if (incoming.getDefaultIssRate() != null) rule.setDefaultIssRate(incoming.getDefaultIssRate());
        if (incoming.getDefaultServiceCode() != null) rule.setDefaultServiceCode(incoming.getDefaultServiceCode().trim());
        if (incoming.getDefaultNbsCode() != null) rule.setDefaultNbsCode(incoming.getDefaultNbsCode().trim());
        if (incoming.getDefaultCIndOp() != null) rule.setDefaultCIndOp(incoming.getDefaultCIndOp().trim());
        if (incoming.getDefaultIbscbsCst() != null) rule.setDefaultIbscbsCst(incoming.getDefaultIbscbsCst().trim());
        if (incoming.getDefaultCClassTrib() != null) rule.setDefaultCClassTrib(incoming.getDefaultCClassTrib().trim());
        if (incoming.getWebserviceHomologacao() != null) rule.setWebserviceHomologacao(incoming.getWebserviceHomologacao().trim());
        if (incoming.getWebserviceProducao() != null) rule.setWebserviceProducao(incoming.getWebserviceProducao().trim());
        if (incoming.getNotes() != null) rule.setNotes(incoming.getNotes());
        return ruleRepository.save(rule);
    }

    @Transactional
    public Map<String, Object> syncFromAdn(String ibgeCode, String environment) {
        String clean = sanitizeIbge(ibgeCode);
        NfseMunicipalityRule rule = resolveByIbge(clean);

        UUID companyId = TenantContext.get();
        FiscalCertificateMaterial material;
        try {
            if (companyId == null) {
                throw new IllegalStateException("Empresa não identificada no contexto.");
            }
            material = certificateService.material(companyId);
        } catch (Exception e) {
            Map<String, Object> res = new LinkedHashMap<>();
            res.put("synced", false);
            res.put("requiresCertificate", true);
            res.put("message", "Certificado Digital A1 necessário para consultar a API oficial do ADN em tempo real. Usando regra local do município " + rule.getMunicipalityName() + ".");
            res.put("rule", rule);
            return res;
        }

        String env = "1".equals(environment) ? "1" : "2";
        NfseAdnParametersClient.AdnConvenioResult adn = adnClient.consultarConvenio(clean, material, env);
        if (adn.success()) {
            rule.setAdnConvenioAtivo(adn.convenioAtivo());
            rule.setAdnEmissorPublico(adn.emissorPublico());
            rule.setProviderType(adn.convenioAtivo() ? "ADN_NACIONAL" : "ABRASF_204");
            if (adn.municipalityName() != null && !adn.municipalityName().isBlank()) {
                rule.setMunicipalityName(adn.municipalityName());
            }
            if (adn.issRate() != null) {
                rule.setDefaultIssRate(adn.issRate());
            }
            rule.setAdnRawPayload(adn.rawBody());
            rule.setLastSyncedAt(LocalDateTime.now());
            rule = ruleRepository.save(rule);
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("synced", adn.success());
        res.put("requiresCertificate", false);
        res.put("httpStatus", adn.httpStatus());
        res.put("message", adn.message());
        res.put("rule", rule);
        return res;
    }

    private static String sanitizeIbge(String ibgeCode) {
        String digits = ibgeCode == null ? "" : ibgeCode.replaceAll("\\D", "");
        if (digits.length() != 7) {
            throw new IllegalArgumentException("Código IBGE deve conter exatamente 7 dígitos (ex.: 3142304 para Moeda-MG).");
        }
        return digits;
    }

    private static String inferUfFromIbge(String ibge) {
        if (ibge == null || ibge.length() < 2) return "MG";
        return switch (ibge.substring(0, 2)) {
            case "31" -> "MG";
            case "35" -> "SP";
            case "33" -> "RJ";
            case "32" -> "ES";
            case "41" -> "PR";
            case "42" -> "SC";
            case "43" -> "RS";
            case "29" -> "BA";
            case "52" -> "GO";
            case "53" -> "DF";
            default -> "MG";
        };
    }
}
