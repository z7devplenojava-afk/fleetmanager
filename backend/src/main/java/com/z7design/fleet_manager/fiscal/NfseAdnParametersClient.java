package com.z7design.fleet_manager.fiscal;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

/**
 * Cliente oficial da API de Parâmetros Municipais do Ambiente de Dados Nacional (ADN / NFS-e Nacional).
 * Consulta via mTLS (certificado A1) os dados de convênio, adesão ao emissor nacional e alíquotas de ISSQN
 * pelo código IBGE de 7 dígitos do município.
 */
@Component
@Slf4j
public class NfseAdnParametersClient {

    private final String homologationBaseUrl;
    private final String productionBaseUrl;
    private final ObjectMapper objectMapper;

    public NfseAdnParametersClient(
            @Value("${fiscal.nfse.adn-url-homologacao:https://adn.producaorestrita.nfse.gov.br}") String homologationBaseUrl,
            @Value("${fiscal.nfse.adn-url-producao:https://adn.nfse.gov.br}") String productionBaseUrl,
            ObjectMapper objectMapper) {
        this.homologationBaseUrl = stripTrailingSlash(homologationBaseUrl);
        this.productionBaseUrl = stripTrailingSlash(productionBaseUrl);
        this.objectMapper = objectMapper;
    }

    public record AdnConvenioResult(
            boolean success,
            int httpStatus,
            boolean convenioAtivo,
            boolean emissorPublico,
            String municipalityName,
            BigDecimal issRate,
            String rawBody,
            String message
    ) {}

    public AdnConvenioResult consultarConvenio(String ibgeCode, FiscalCertificateMaterial material, String environment) {
        String cleanIbge = ibgeCode == null ? "" : ibgeCode.replaceAll("\\D", "");
        if (cleanIbge.length() != 7) {
            return new AdnConvenioResult(false, 400, false, false, null, null, null,
                    "Código IBGE inválido. Informe os 7 dígitos do município (ex.: 3142304 para Moeda-MG).");
        }

        String baseUrl = "1".equals(environment) ? productionBaseUrl : homologationBaseUrl;
        String[] candidatePaths = {
                baseUrl + "/parametros_municipais/" + cleanIbge + "/convenio",
                baseUrl + "/parametrizacao/" + cleanIbge + "/convenio"
        };

        HttpClient client = HttpClient.newBuilder()
                .sslContext(material.sslContext())
                .connectTimeout(Duration.ofSeconds(15))
                .version(HttpClient.Version.HTTP_1_1)
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();

        int lastStatus = 0;
        String lastBody = null;
        for (String url : candidatePaths) {
            try {
                HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                        .timeout(Duration.ofSeconds(25))
                        .header("Accept", "application/json")
                        .GET()
                        .build();
                HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
                lastStatus = response.statusCode();
                lastBody = response.body();
                log.info("ADN Parâmetros Municipais GET {} -> HTTP {}", url, lastStatus);

                if (lastStatus >= 200 && lastStatus < 300 && lastBody != null && !lastBody.isBlank()) {
                    return parseConvenio(lastStatus, lastBody);
                }
                if (lastStatus == 404) {
                    continue;
                }
            } catch (Exception e) {
                log.warn("Erro ao consultar ADN ({}): {}", url, e.getMessage());
                lastBody = e.getMessage();
            }
        }

        return new AdnConvenioResult(
                false,
                lastStatus,
                false,
                false,
                null,
                null,
                lastBody,
                "Não foi possível obter os parâmetros municipais no ADN (HTTP " + lastStatus + "). Mantendo regra local cadastrada."
        );
    }

    private AdnConvenioResult parseConvenio(int status, String body) {
        try {
            JsonNode root = objectMapper.readTree(body);
            JsonNode params = root.has("parametrosConvenio") ? root.get("parametrosConvenio") : root;

            boolean aderente = readBool(params, "aderenteAmbienteNacional", true);
            boolean emissor = readBool(params, "aderenteEmissorNacional", aderente);
            String nome = readText(params, "nomeMunicipio", readText(root, "municipio", null));
            BigDecimal aliquota = readDecimal(params, "aliquotaPadrao", "aliquota");

            return new AdnConvenioResult(
                    true,
                    status,
                    aderente,
                    emissor,
                    nome,
                    aliquota,
                    body,
                    aderente
                            ? "Município confirmado no Ambiente Nacional (ADN)."
                            : "Município ainda não aderente ao Emissor Nacional no ADN — verifique provedor municipal (ABRASF)."
            );
        } catch (Exception e) {
            return new AdnConvenioResult(true, status, true, true, null, null, body,
                    "Resposta recebida do ADN (formato não padronizado).");
        }
    }

    private static boolean readBool(JsonNode node, String field, boolean fallback) {
        if (node == null) return fallback;
        JsonNode v = node.findValue(field);
        if (v == null || v.isNull()) return fallback;
        if (v.isBoolean()) return v.asBoolean();
        if (v.isInt()) return v.asInt() != 0;
        String txt = v.asText("").trim().toLowerCase();
        if ("sim".equals(txt) || "true".equals(txt) || "1".equals(txt) || "s".equals(txt)) return true;
        if ("nao".equals(txt) || "não".equals(txt) || "false".equals(txt) || "0".equals(txt) || "n".equals(txt)) return false;
        return fallback;
    }

    private static String readText(JsonNode node, String field, String fallback) {
        if (node == null) return fallback;
        JsonNode v = node.findValue(field);
        return (v != null && v.isTextual() && !v.asText().isBlank()) ? v.asText().trim() : fallback;
    }

    private static BigDecimal readDecimal(JsonNode node, String... fields) {
        if (node == null) return null;
        for (String f : fields) {
            JsonNode v = node.findValue(f);
            if (v != null && v.isNumber()) {
                return v.decimalValue();
            }
        }
        return null;
    }

    private static String stripTrailingSlash(String url) {
        if (url == null) return "";
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }
}
