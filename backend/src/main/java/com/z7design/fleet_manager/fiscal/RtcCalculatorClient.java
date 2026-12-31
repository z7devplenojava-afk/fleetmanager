package com.z7design.fleet_manager.fiscal;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Cliente REST para os microsserviços oficiais da Calculadora da Reforma Tributária do Consumo (RTC)
 * publicados pela Receita Federal do Brasil (GitHub ReceitaFederal, licença MIT):
 *  - calculadora-rtc-regime-regular (default: http://localhost:8088)
 *  - calculadora-rtc-simples-nacional (default: http://localhost:8089)
 *
 * Quando os containers RTC estão ativos, delega o cálculo oficial para a API da RFB.
 * Quando estão offline (ambiente local sem Docker), utiliza motor determinístico conforme LC 214/2025
 * (alíquotas de referência 2026: IBS UF 0,05%, IBS Mun 0,05%, CBS 0,90%) indicando claramente o engine usado.
 */
@Component
@Slf4j
public class RtcCalculatorClient {

    private final String regularBaseUrl;
    private final String simplesBaseUrl;
    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;

    public RtcCalculatorClient(
            @Value("${fiscal.rtc.regular-url:http://localhost:8088}") String regularBaseUrl,
            @Value("${fiscal.rtc.simples-url:http://localhost:8089}") String simplesBaseUrl,
            ObjectMapper objectMapper) {
        this.regularBaseUrl = stripTrailingSlash(regularBaseUrl);
        this.simplesBaseUrl = stripTrailingSlash(simplesBaseUrl);
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(4))
                .build();
    }

    public record RtcHealthStatus(
            boolean regularOnline,
            String regularUrl,
            boolean simplesOnline,
            String simplesUrl,
            String checkedAt
    ) {}

    public record RtcSimulationInput(
            String taxRegime,
            String documentType,
            String municipalityIbge,
            String stateUf,
            String nbsOrNcm,
            String cst,
            String cClassTrib,
            BigDecimal baseValue,
            BigDecimal issRate,
            BigDecimal icmsRate,
            BigDecimal pisRate,
            BigDecimal cofinsRate,
            BigDecimal ibsUfRate,
            BigDecimal ibsMunRate,
            BigDecimal cbsRate
    ) {}

    public record RtcSimulationResult(
            String engine,
            boolean usedOfficialRfbApi,
            BigDecimal baseValue,
            BigDecimal issAmount,
            BigDecimal icmsAmount,
            BigDecimal pisAmount,
            BigDecimal cofinsAmount,
            BigDecimal ibsUfAmount,
            BigDecimal ibsMunAmount,
            BigDecimal ibsTotalAmount,
            BigDecimal cbsAmount,
            BigDecimal totalLegacyTaxes,
            BigDecimal totalRtcTaxes,
            BigDecimal totalCombinedTaxes,
            String rawRfbResponse,
            String note
    ) {}

    public RtcHealthStatus checkHealth() {
        boolean regularUp = ping(regularBaseUrl + "/api/calculadora/dados-abertos/versao")
                || ping(regularBaseUrl + "/actuator/health")
                || ping(regularBaseUrl + "/swagger-ui.html");
        boolean simplesUp = ping(simplesBaseUrl + "/api/versao")
                || ping(simplesBaseUrl + "/actuator/health")
                || ping(simplesBaseUrl + "/swagger-ui.html");

        return new RtcHealthStatus(
                regularUp,
                regularBaseUrl,
                simplesUp,
                simplesBaseUrl,
                LocalDateTime.now().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME)
        );
    }

    public RtcSimulationResult simulate(RtcSimulationInput input) {
        BigDecimal base = safe(input.baseValue());
        boolean isSimples = "SIMPLES_NACIONAL".equalsIgnoreCase(input.taxRegime())
                || "MEI".equalsIgnoreCase(input.taxRegime());

        // 1. Tenta primeiro o motor oficial da Receita Federal (Regime Regular ou Simples Nacional)
        try {
            if (!isSimples) {
                RtcSimulationResult rfbResult = tryCallRfbRegular(input, base);
                if (rfbResult != null) {
                    return rfbResult;
                }
            } else {
                RtcSimulationResult rfbSimples = tryCallRfbSimples(input, base);
                if (rfbSimples != null) {
                    return rfbSimples;
                }
            }
        } catch (Exception e) {
            log.debug("Calculadora RTC oficial indisponível ({}), usando motor local LC 214/2025: {}",
                    isSimples ? simplesBaseUrl : regularBaseUrl, e.getMessage());
        }

        // 2. Fallback normativo determinístico (LC 214/2025 — fase de transição 2026)
        return computeLocalLc214(input, base, isSimples);
    }

    private RtcSimulationResult tryCallRfbRegular(RtcSimulationInput input, BigDecimal base) {
        try {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("numero", 1);
            item.put("ncm", "NFSE".equalsIgnoreCase(input.documentType()) ? null : input.nbsOrNcm());
            item.put("nbs", "NFSE".equalsIgnoreCase(input.documentType()) ? input.nbsOrNcm() : null);
            item.put("cst", nonBlank(input.cst(), "000"));
            item.put("cClassTrib", nonBlank(input.cClassTrib(), "000001"));
            item.put("baseCalculo", base);
            item.put("quantidade", 1);

            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("id", "FLUXBUS-" + System.currentTimeMillis());
            payload.put("versao", "1.0.0");
            payload.put("dataHoraEmissao", LocalDateTime.now().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME) + "-03:00");
            payload.put("municipio", parseIntSafe(input.municipalityIbge(), 3142304));
            payload.put("uf", nonBlank(input.stateUf(), "MG"));
            payload.put("itens", List.of(item));

            String jsonBody = objectMapper.writeValueAsString(payload);
            HttpRequest req = HttpRequest.newBuilder(URI.create(regularBaseUrl + "/api/calculadora/observabilidade/regime-geral"))
                    .timeout(Duration.ofSeconds(6))
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(jsonBody, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (resp.statusCode() >= 200 && resp.statusCode() < 300 && resp.body() != null && !resp.body().isBlank()) {
                JsonNode root = objectMapper.readTree(resp.body());
                BigDecimal ibsUf = findDecimal(root, "vIBSUF", "ibsUf");
                BigDecimal ibsMun = findDecimal(root, "vIBSMun", "ibsMun");
                BigDecimal cbs = findDecimal(root, "vCBS", "cbs");
                BigDecimal ibsTot = ibsUf.add(ibsMun);

                RtcSimulationResult legacy = computeLocalLc214(input, base, false);
                BigDecimal totalRtc = ibsTot.add(cbs);
                return new RtcSimulationResult(
                        "RFB_RTC_REGULAR",
                        true,
                        base,
                        legacy.issAmount(),
                        legacy.icmsAmount(),
                        legacy.pisAmount(),
                        legacy.cofinsAmount(),
                        ibsUf,
                        ibsMun,
                        ibsTot,
                        cbs,
                        legacy.totalLegacyTaxes(),
                        totalRtc,
                        legacy.totalLegacyTaxes().add(totalRtc),
                        resp.body(),
                        "Cálculo IBS/CBS realizado diretamente pelo motor oficial da Receita Federal (calculadora-rtc-regime-regular)."
                );
            }
        } catch (Exception e) {
            log.debug("Falha ao chamar RFB RTC Regular: {}", e.getMessage());
        }
        return null;
    }

    private RtcSimulationResult tryCallRfbSimples(RtcSimulationInput input, BigDecimal base) {
        try {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("numero", 1);
            item.put("nbs", input.nbsOrNcm());
            item.put("cst", nonBlank(input.cst(), "000"));
            item.put("cClassTrib", nonBlank(input.cClassTrib(), "000001"));
            item.put("valorOperacao", base);

            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("dataFatoGerador", LocalDateTime.now().toLocalDate().toString());
            payload.put("municipio", parseIntSafe(input.municipalityIbge(), 3142304));
            payload.put("uf", nonBlank(input.stateUf(), "MG"));
            payload.put("itens", List.of(item));

            String jsonBody = objectMapper.writeValueAsString(payload);
            HttpRequest req = HttpRequest.newBuilder(URI.create(simplesBaseUrl + "/api/calculadora/observabilidade/simples-nacional"))
                    .timeout(Duration.ofSeconds(6))
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(jsonBody, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (resp.statusCode() >= 200 && resp.statusCode() < 300 && resp.body() != null && !resp.body().isBlank()) {
                JsonNode root = objectMapper.readTree(resp.body());
                BigDecimal ibsUf = findDecimal(root, "vIBSUF", "ibsUf");
                BigDecimal ibsMun = findDecimal(root, "vIBSMun", "ibsMun");
                BigDecimal cbs = findDecimal(root, "vCBS", "cbs");
                BigDecimal ibsTot = ibsUf.add(ibsMun);
                RtcSimulationResult legacy = computeLocalLc214(input, base, true);
                BigDecimal totalRtc = ibsTot.add(cbs);
                return new RtcSimulationResult(
                        "RFB_RTC_SIMPLES",
                        true,
                        base,
                        legacy.issAmount(),
                        legacy.icmsAmount(),
                        legacy.pisAmount(),
                        legacy.cofinsAmount(),
                        ibsUf,
                        ibsMun,
                        ibsTot,
                        cbs,
                        legacy.totalLegacyTaxes(),
                        totalRtc,
                        legacy.totalLegacyTaxes().add(totalRtc),
                        resp.body(),
                        "Cálculo realizado diretamente pelo motor oficial da Receita Federal (calculadora-rtc-simples-nacional)."
                );
            }
        } catch (Exception e) {
            log.debug("Falha ao chamar RFB RTC Simples: {}", e.getMessage());
        }
        return null;
    }

    private RtcSimulationResult computeLocalLc214(RtcSimulationInput input, BigDecimal base, boolean isSimples) {
        String docType = nonBlank(input.documentType(), "NFSE").toUpperCase();
        boolean isService = "NFSE".equals(docType);
        boolean isTransport = "CTE".equals(docType) || "CTE_OS".equals(docType);

        BigDecimal iss = isService ? percent(base, safeOrDefault(input.issRate(), new BigDecimal("2.00"))) : BigDecimal.ZERO;
        BigDecimal icms = (isTransport || "NFE".equals(docType))
                ? percent(base, safeOrDefault(input.icmsRate(), new BigDecimal("12.00")))
                : BigDecimal.ZERO;
        BigDecimal pis = isSimples ? BigDecimal.ZERO : percent(base, safeOrDefault(input.pisRate(), new BigDecimal("0.65")));
        BigDecimal cofins = isSimples ? BigDecimal.ZERO : percent(base, safeOrDefault(input.cofinsRate(), new BigDecimal("3.00")));

        // Alíquotas teste de transição 2026 (LC 214/2025): IBS 0,1% (0,05% UF + 0,05% Mun) e CBS 0,9%
        BigDecimal ibsUf = percent(base, safeOrDefault(input.ibsUfRate(), new BigDecimal("0.05")));
        BigDecimal ibsMun = percent(base, safeOrDefault(input.ibsMunRate(), new BigDecimal("0.05")));
        BigDecimal ibsTot = ibsUf.add(ibsMun);
        BigDecimal cbs = percent(base, safeOrDefault(input.cbsRate(), new BigDecimal("0.90")));

        BigDecimal totalLegacy = iss.add(icms).add(pis).add(cofins);
        BigDecimal totalRtc = ibsTot.add(cbs);
        String note = isSimples
                ? "Simulação local (LC 214/2025 — Simples Nacional). Suba o docker-compose.rtc.yml para usar a API oficial da Receita Federal em tempo real."
                : "Simulação local (LC 214/2025 — Regime Regular, alíquotas de referência 2026: IBS 0,10% + CBS 0,90%). Suba o docker-compose.rtc.yml para validação oficial RFB.";

        return new RtcSimulationResult(
                "LOCAL_LC214",
                false,
                base,
                iss,
                icms,
                pis,
                cofins,
                ibsUf,
                ibsMun,
                ibsTot,
                cbs,
                totalLegacy,
                totalRtc,
                totalLegacy.add(totalRtc),
                null,
                note
        );
    }

    private boolean ping(String url) {
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                    .timeout(Duration.ofSeconds(2))
                    .GET()
                    .build();
            HttpResponse<Void> resp = httpClient.send(req, HttpResponse.BodyHandlers.discarding());
            return resp.statusCode() >= 200 && resp.statusCode() < 500;
        } catch (Exception e) {
            return false;
        }
    }

    private BigDecimal findDecimal(JsonNode root, String... keys) {
        for (String key : keys) {
            JsonNode found = root.findValue(key);
            if (found != null && found.isNumber()) {
                return found.decimalValue().setScale(2, RoundingMode.HALF_UP);
            }
        }
        return BigDecimal.ZERO;
    }

    private static BigDecimal percent(BigDecimal base, BigDecimal rate) {
        return base.multiply(rate).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
    }

    private static BigDecimal safe(BigDecimal value) {
        return value != null ? value.setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO;
    }

    private static BigDecimal safeOrDefault(BigDecimal value, BigDecimal fallback) {
        return value != null ? value : fallback;
    }

    private static String nonBlank(String value, String fallback) {
        return (value != null && !value.isBlank()) ? value.trim() : fallback;
    }

    private static int parseIntSafe(String raw, int fallback) {
        try {
            return Integer.parseInt(raw.replaceAll("\\D", ""));
        } catch (Exception e) {
            return fallback;
        }
    }

    private static String stripTrailingSlash(String url) {
        if (url == null) return "";
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }
}
