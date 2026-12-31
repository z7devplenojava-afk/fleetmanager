package com.z7design.fleet_manager.service;

import com.z7design.fleet_manager.dto.fiscal.CteEmissionDtos.CteFiscalContext;
import com.z7design.fleet_manager.fiscal.*;
import com.z7design.fleet_manager.model.Company;
import com.z7design.fleet_manager.model.ElectronicCte;
import com.z7design.fleet_manager.repository.CompanyRepository;
import com.z7design.fleet_manager.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.xhtmlrenderer.pdf.ITextRenderer;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.NumberFormat;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * Serviço de Teste Local (Prévia) para CT-e (Modelo 57) e CT-e OS (Modelo 67 — Passageiros/Fretamento).
 * Gera XML completo v4.00, valida contra os XSDs oficiais empacotados, calcula IBS/CBS via Calculadora RTC
 * e gera PDF DACTE / DACTE OS com marca d'água de Teste Local — sem exigir certificado A1 e sem transmitir à SEFAZ.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class CteLocalTestService {

    private final CteXmlBuilder cteXmlBuilder;
    private final CteOsXmlBuilder cteOsXmlBuilder;
    private final FiscalXmlValidator xmlValidator;
    private final CteSefazEndpointRegistry endpointRegistry;
    private final RtcCalculatorClient rtcCalculatorClient;
    private final CompanyRepository companyRepository;

    public record CteLocalPreviewRequest(
            String model, // "57" ou "67"
            String series,
            String cfop,
            String natureOperation,
            String serviceTaker,
            String senderName,
            String senderTaxId,
            String senderAddress,
            String senderCity,
            String senderState,
            String senderZip,
            String senderStateRegistration,
            String senderMunicipalityCode,
            String recipientName,
            String recipientTaxId,
            String recipientAddress,
            String recipientCity,
            String recipientState,
            String recipientZip,
            String recipientStateRegistration,
            String recipientMunicipalityCode,
            String originCity,
            String originState,
            String originMunicipalityCode,
            String destinationCity,
            String destinationState,
            String destinationMunicipalityCode,
            String vehiclePlate,
            String rntrc,
            String cargoDescription,
            BigDecimal cargoWeight,
            BigDecimal cargoValue,
            BigDecimal freightValue,
            BigDecimal icmsRate,
            String notes,
            String environment,
            boolean includeIbscbs,
            String ibscbsCst,
            String ibscbsCClassTrib,
            BigDecimal ibsUfRate,
            BigDecimal ibsMunRate,
            BigDecimal cbsRate
    ) {}

    public record CteLocalPreviewResponse(
            String model,
            String modelLabel,
            String accessKey,
            boolean schemaValid,
            List<String> validationMessages,
            String xml,
            CteSefazEndpointRegistry.SefazEndpointInfo sefazEndpoint,
            RtcCalculatorClient.RtcSimulationResult taxSimulation
    ) {}

    public CteLocalPreviewResponse previewLocal(CteLocalPreviewRequest req) {
        String model = "67".equals(req.model()) ? "67" : "57";
        Company company = resolveCompany();
        String issuerUf = firstNonBlank(company != null ? company.getState() : null, firstNonBlank(req.originState(), "MG")).toUpperCase();
        String issuerCity = firstNonBlank(company != null ? company.getCity() : null, firstNonBlank(req.originCity(), "Moeda"));
        String issuerCnpj = digits(company != null && company.getCnpj() != null ? company.getCnpj() : "00000000000191");
        if (issuerCnpj.length() != 14) issuerCnpj = "00000000000191";
        String issuerName = firstNonBlank(company != null ? company.getName() : null, "EMPRESA TESTE FLUXBUS LTDA");
        String issuerIe = firstNonBlank(company != null ? company.getInscricaoEstadual() : null, "0010000000001");
        String issuerZip = firstNonBlank(company != null ? company.getZipCode() : null, "35470000");
        String issuerAddress = firstNonBlank(company != null ? company.getAddress() : null, "RUA PRINCIPAL 100");
        String issuerIbge = firstNonBlank(
                company != null ? company.getCodigoMunicipio() : null,
                firstNonBlank(req.originMunicipalityCode(), "3142304")
        );

        BigDecimal freight = req.freightValue() != null && req.freightValue().compareTo(BigDecimal.ZERO) > 0
                ? req.freightValue().setScale(2, RoundingMode.HALF_UP)
                : new BigDecimal("1000.00");
        BigDecimal icmsRate = req.icmsRate() != null ? req.icmsRate() : new BigDecimal("12.00");
        BigDecimal icmsVal = freight.multiply(icmsRate).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);

        LocalDateTime now = LocalDateTime.now();
        String series = firstNonBlank(req.series(), "1");
        String number = "1";
        String accessKey = CteAccessKey.generate(issuerUf, now, issuerCnpj, model, series, number);

        ElectronicCte cte = new ElectronicCte();
        cte.setNumber(number);
        cte.setSeries(series);
        cte.setAccessKey(accessKey);
        cte.setEmissionDate(now);
        cte.setCfop(firstNonBlank(req.cfop(), "67".equals(model) ? "5357" : "5353"));
        cte.setNatureOperation(firstNonBlank(req.natureOperation(),
                "67".equals(model) ? "PRESTACAO DE SERVICO DE TRANSPORTE DE PESSOAS" : "PRESTACAO DE SERVICO DE TRANSPORTE RODOVIARIO"));
        cte.setServiceTaker(firstNonBlank(req.serviceTaker(), "REMETENTE"));
        cte.setIssuerName(issuerName);
        cte.setIssuerTaxId(issuerCnpj);
        cte.setIssuerStateRegistration(issuerIe);
        cte.setIssuerAddress(issuerAddress);
        cte.setIssuerCity(issuerCity);
        cte.setIssuerState(issuerUf);
        cte.setIssuerZip(issuerZip);
        cte.setSenderName(firstNonBlank(req.senderName(), issuerName));
        cte.setSenderTaxId(digits(firstNonBlank(req.senderTaxId(), issuerCnpj)));
        cte.setSenderAddress(firstNonBlank(req.senderAddress(), issuerAddress));
        cte.setSenderCity(firstNonBlank(req.senderCity(), issuerCity));
        cte.setSenderState(firstNonBlank(req.senderState(), issuerUf));
        cte.setSenderZip(firstNonBlank(req.senderZip(), issuerZip));
        cte.setSenderStateRegistration(req.senderStateRegistration());
        cte.setRecipientName(firstNonBlank(req.recipientName(), "TOMADOR TESTE LTDA"));
        cte.setRecipientTaxId(digits(firstNonBlank(req.recipientTaxId(), "11222333000181")));
        cte.setRecipientAddress(firstNonBlank(req.recipientAddress(), "AV CENTRAL 500"));
        cte.setRecipientCity(firstNonBlank(req.recipientCity(), firstNonBlank(req.destinationCity(), "Belo Horizonte")));
        cte.setRecipientState(firstNonBlank(req.recipientState(), firstNonBlank(req.destinationState(), "MG")));
        cte.setRecipientZip(firstNonBlank(req.recipientZip(), "30110000"));
        cte.setRecipientStateRegistration(req.recipientStateRegistration());
        cte.setOriginCity(firstNonBlank(req.originCity(), issuerCity));
        cte.setOriginState(firstNonBlank(req.originState(), issuerUf));
        cte.setDestinationCity(firstNonBlank(req.destinationCity(), "Belo Horizonte"));
        cte.setDestinationState(firstNonBlank(req.destinationState(), "MG"));
        cte.setVehiclePlate(firstNonBlank(req.vehiclePlate(), "SYN9A56"));
        cte.setRntrc(firstNonBlank(req.rntrc(), "12345678"));
        cte.setCargoDescription(firstNonBlank(req.cargoDescription(),
                "67".equals(model) ? "TRANSPORTE RODOVIARIO DE PASSAGEIROS / FRETAMENTO" : "CARGA GERAL"));
        cte.setCargoWeight(req.cargoWeight() != null ? req.cargoWeight() : BigDecimal.ONE);
        cte.setCargoValue(req.cargoValue() != null ? req.cargoValue() : freight);
        cte.setFreightValue(freight);
        cte.setIcmsBase(freight);
        cte.setIcmsRate(icmsRate);
        cte.setIcmsValue(icmsVal);
        cte.setNotes(req.notes());

        String env = "1".equals(req.environment()) ? "1" : "2";
        CteFiscalContext ctx = new CteFiscalContext(
                issuerIbge,
                firstNonBlank(req.originMunicipalityCode(), issuerIbge),
                firstNonBlank(req.destinationMunicipalityCode(), "3106200"),
                firstNonBlank(req.senderMunicipalityCode(), issuerIbge),
                firstNonBlank(req.recipientMunicipalityCode(), "3106200"),
                env
        );

        // Simulação tributária RTC (ICMS + IBS UF + IBS Mun + CBS)
        RtcCalculatorClient.RtcSimulationResult taxSim = rtcCalculatorClient.simulate(
                new RtcCalculatorClient.RtcSimulationInput(
                        "LUCRO_PRESUMIDO",
                        "67".equals(model) ? "CTE_OS" : "CTE",
                        ctx.originMunicipalityCode(),
                        issuerUf,
                        "104011100",
                        firstNonBlank(req.ibscbsCst(), "000"),
                        firstNonBlank(req.ibscbsCClassTrib(), "000001"),
                        freight,
                        BigDecimal.ZERO,
                        icmsRate,
                        new BigDecimal("0.65"),
                        new BigDecimal("3.00"),
                        req.ibsUfRate() != null ? req.ibsUfRate() : new BigDecimal("0.05"),
                        req.ibsMunRate() != null ? req.ibsMunRate() : new BigDecimal("0.05"),
                        req.cbsRate() != null ? req.cbsRate() : new BigDecimal("0.90")
                )
        );

        CteOsXmlBuilder.CteIbscbsValues ibscbs = req.includeIbscbs()
                ? new CteOsXmlBuilder.CteIbscbsValues(
                        firstNonBlank(req.ibscbsCst(), "000"),
                        firstNonBlank(req.ibscbsCClassTrib(), "000001"),
                        freight,
                        req.ibsUfRate() != null ? req.ibsUfRate() : new BigDecimal("0.05"),
                        taxSim.ibsUfAmount(),
                        req.ibsMunRate() != null ? req.ibsMunRate() : new BigDecimal("0.05"),
                        taxSim.ibsMunAmount(),
                        req.cbsRate() != null ? req.cbsRate() : new BigDecimal("0.90"),
                        taxSim.cbsAmount())
                : null;

        String xml = "67".equals(model)
                ? cteOsXmlBuilder.build(cte, ctx, ibscbs)
                : cteXmlBuilder.build(cte, ctx);

        String schemaFile = "67".equals(model) ? "cteOS_v4.00.xsd" : "cte_v4.00.xsd";
        List<String> messages = xmlValidator.validate("fiscal/xsd/cte", schemaFile, xml);
        boolean valid = !FiscalXmlValidator.hasErrors(messages);
        CteSefazEndpointRegistry.SefazEndpointInfo endpoint = endpointRegistry.resolve(issuerUf, model, env);

        return new CteLocalPreviewResponse(
                model,
                "67".equals(model) ? "CT-e OS (Modelo 67 — Passageiros / Fretamento)" : "CT-e (Modelo 57 — Transporte de Cargas)",
                accessKey,
                valid,
                messages,
                xml,
                endpoint,
                taxSim
        );
    }

    public byte[] generatePreviewPdf(CteLocalPreviewRequest req) {
        CteLocalPreviewResponse preview = previewLocal(req);
        NumberFormat brl = NumberFormat.getCurrencyInstance(new Locale("pt", "BR"));
        String nowStr = LocalDateTime.now().format(DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm"));
        RtcCalculatorClient.RtcSimulationResult sim = preview.taxSimulation();
        CteSefazEndpointRegistry.SefazEndpointInfo ep = preview.sefazEndpoint();

        String html = """
                <!DOCTYPE html>
                <html xmlns="http://www.w3.org/1999/xhtml">
                <head>
                  <meta charset="UTF-8" />
                  <style>
                    @page { size: A4 portrait; margin: 12mm; }
                    body { font-family: Arial, Helvetica, sans-serif; font-size: 9px; color: #111; }
                    .banner { background: #fff3cd; border: 2px solid #d97706; color: #92400e; padding: 6px 10px; text-align: center; font-weight: bold; font-size: 10px; margin-bottom: 10px; }
                    .header { border: 1px solid #222; padding: 8px; margin-bottom: 8px; }
                    .title { font-size: 14px; font-weight: bold; color: #991b1b; }
                    .subtitle { font-size: 9px; color: #444; margin-top: 2px; }
                    .key { font-family: monospace; font-size: 10px; background: #f3f4f6; padding: 4px 6px; border: 1px solid #d1d5db; margin-top: 6px; }
                    table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
                    th, td { border: 1px solid #9ca3af; padding: 4px 6px; text-align: left; }
                    th { background: #f3f4f6; font-size: 8px; text-transform: uppercase; color: #374151; }
                    .sec { font-weight: bold; background: #1f2937; color: #fff; padding: 4px 8px; font-size: 9px; margin-top: 6px; }
                    .ok { color: #166534; font-weight: bold; }
                    .err { color: #991b1b; font-weight: bold; }
                  </style>
                </head>
                <body>
                  <div class="banner">AMBIENTE DE TESTE LOCAL — PRÉVIA DE DOCUMENTO SEM VALOR FISCAL (NÃO TRANSMITIDO À SEFAZ)</div>
                  <div class="header">
                    <div class="title">DACTE PRÉVIA — %s</div>
                    <div class="subtitle">Gerado em %s • FluxBus Fiscal v4.00 • Autorizador previsto: %s (%s)</div>
                    <div class="key"><strong>Chave de Acesso Simulada (44 dígitos):</strong> %s</div>
                  </div>
                  <div class="sec">1. DADOS DO TRANSPORTE E ROTA</div>
                  <table>
                    <tr>
                      <th>Origem</th><td>%s / %s</td>
                      <th>Destino</th><td>%s / %s</td>
                    </tr>
                    <tr>
                      <th>Remetente / Emitente</th><td>%s</td>
                      <th>Tomador / Destinatário</th><td>%s</td>
                    </tr>
                    <tr>
                      <th>CFOP / Natureza</th><td>%s — %s</td>
                      <th>Placa / RNTRC</th><td>%s / %s</td>
                    </tr>
                    <tr>
                      <th>Descrição do Serviço / Carga</th><td colspan="3">%s</td>
                    </tr>
                  </table>
                  <div class="sec">2. TRIBUTAÇÃO — ICMS + REFORMA TRIBUTÁRIA (IBS / CBS — LC 214/2025)</div>
                  <table>
                    <tr>
                      <th>Valor Prestação / Frete</th><th>ICMS</th><th>IBS Estadual (UF)</th><th>IBS Municipal</th><th>CBS (Federal)</th><th>Total Tributos</th>
                    </tr>
                    <tr>
                      <td><strong>%s</strong></td>
                      <td>%s</td>
                      <td>%s</td>
                      <td>%s</td>
                      <td>%s</td>
                      <td><strong>%s</strong></td>
                    </tr>
                  </table>
                  <div class="sec">3. AUDITORIA TÉCNICA (XSD OFICIAL + ENDPOINT SEFAZ)</div>
                  <table>
                    <tr>
                      <th>Validação XSD v4.00</th>
                      <td class="%s">%s</td>
                    </tr>
                    <tr>
                      <th>Motor de Cálculo</th>
                      <td>%s</td>
                    </tr>
                    <tr>
                      <th>WebService SEFAZ Previsto</th>
                      <td>%s</td>
                    </tr>
                  </table>
                </body>
                </html>
                """.formatted(
                esc(preview.modelLabel()),
                esc(nowStr),
                esc(ep.authorizer()),
                esc(ep.environmentLabel()),
                esc(preview.accessKey()),
                esc(firstNonBlank(req.originCity(), "Moeda")), esc(firstNonBlank(req.originState(), "MG")),
                esc(firstNonBlank(req.destinationCity(), "Belo Horizonte")), esc(firstNonBlank(req.destinationState(), "MG")),
                esc(firstNonBlank(req.senderName(), "Emitente")),
                esc(firstNonBlank(req.recipientName(), "Tomador / Destinatário")),
                esc(firstNonBlank(req.cfop(), "67".equals(preview.model()) ? "5357" : "5353")),
                esc(firstNonBlank(req.natureOperation(), "PRESTACAO DE SERVICO DE TRANSPORTE")),
                esc(firstNonBlank(req.vehiclePlate(), "—")), esc(firstNonBlank(req.rntrc(), "—")),
                esc(firstNonBlank(req.cargoDescription(), "TRANSPORTE RODOVIARIO")),
                esc(brl.format(sim.baseValue())),
                esc(brl.format(sim.icmsAmount())),
                esc(brl.format(sim.ibsUfAmount())),
                esc(brl.format(sim.ibsMunAmount())),
                esc(brl.format(sim.cbsAmount())),
                esc(brl.format(sim.totalCombinedTaxes())),
                preview.schemaValid() ? "ok" : "err",
                preview.schemaValid()
                        ? "APROVADO — XML 100% compatível com o XSD oficial"
                        : "PENDÊNCIAS XSD: " + esc(String.join(" | ", preview.validationMessages())),
                esc(sim.engine() + " — " + sim.note()),
                esc(ep.recepcaoUrl())
        );

        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            ITextRenderer renderer = new ITextRenderer();
            renderer.setDocumentFromString(html);
            renderer.layout();
            renderer.createPDF(out);
            return out.toByteArray();
        } catch (Exception e) {
            log.error("Erro ao gerar PDF de prévia do CT-e: {}", e.getMessage(), e);
            throw new RuntimeException("Falha ao gerar PDF de prévia do CT-e: " + e.getMessage(), e);
        }
    }

    private Company resolveCompany() {
        UUID companyId = TenantContext.get();
        return companyId != null ? companyRepository.findById(companyId).orElse(null) : null;
    }

    private static String esc(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }

    private static String firstNonBlank(String a, String b) {
        return (a != null && !a.isBlank()) ? a.trim() : (b != null ? b.trim() : "");
    }

    private static String digits(String s) {
        return s == null ? "" : s.replaceAll("\\D", "");
    }
}
