package com.z7design.fleet_manager.fiscal;

import com.z7design.fleet_manager.dto.fiscal.CteEmissionDtos.CteFiscalContext;
import com.z7design.fleet_manager.model.ElectronicCte;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

/**
 * Monta o XML do CT-e OS (Modelo 67, leiaute 4.00 — Transporte de Passageiros / Fretamento)
 * conforme os XSDs oficiais cteOS_v4.00.xsd e cteModalRodoviarioOS_v4.00.xsd,
 * com suporte opcional ao grupo IBSCBS (Reforma Tributária — NT 2025.001 / LC 214/2025).
 */
@Component
public class CteOsXmlBuilder {

    public static final String NAMESPACE = "http://www.portalfiscal.inf.br/cte";
    public static final String VERSION = "4.00";
    private static final ZoneId ZONE = ZoneId.of("America/Sao_Paulo");
    private static final DateTimeFormatter XML_DATE = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ssXXX");

    public record CteIbscbsValues(
            String cst,
            String cClassTrib,
            BigDecimal vBc,
            BigDecimal pIbsUf,
            BigDecimal vIbsUf,
            BigDecimal pIbsMun,
            BigDecimal vIbsMun,
            BigDecimal pCbs,
            BigDecimal vCbs
    ) {}

    public String build(ElectronicCte cte, CteFiscalContext context, CteIbscbsValues ibscbs) {
        if (cte == null || context == null) {
            throw new IllegalArgumentException("Dados do CT-e OS não informados para gerar o XML.");
        }
        String key = cte.getAccessKey();
        if (key == null || key.length() != 44) {
            throw new IllegalArgumentException("Chave de acesso do CT-e OS inválida.");
        }
        String cCt = key.substring(35, 43);
        String cDv = key.substring(43);
        String environment = "1".equals(context.environment()) ? "1" : "2";
        String dhEmi = cte.getEmissionDate().atZone(ZONE).format(XML_DATE);

        StringBuilder xml = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\"?>");
        xml.append("<CTeOS xmlns=\"").append(NAMESPACE).append("\">");
        xml.append("<infCte versao=\"").append(VERSION).append("\" Id=\"CTe").append(key).append("\">");

        // <ide>
        String takerIe = cte.getRecipientStateRegistration();
        String indIeToma = blank(takerIe) ? "9" : "1";
        xml.append("<ide>");
        xml.append(FiscalXml.tag("cUF", CteAccessKey.ufCode(cte.getIssuerState())));
        xml.append(FiscalXml.tag("cCT", cCt));
        xml.append(FiscalXml.tag("CFOP", digits(firstNonBlank(cte.getCfop(), "5357"))));
        xml.append(FiscalXml.tag("natOp", firstNonBlank(cte.getNatureOperation(), "PRESTACAO DE SERVICO DE TRANSPORTE DE PESSOAS")));
        xml.append(FiscalXml.tag("mod", "67"));
        xml.append(FiscalXml.tag("serie", firstNonBlank(cte.getSeries(), "1")));
        xml.append(FiscalXml.tag("nCT", firstNonBlank(cte.getNumber(), "1")));
        xml.append(FiscalXml.tag("dhEmi", dhEmi));
        xml.append(FiscalXml.tag("tpImp", "1"));
        xml.append(FiscalXml.tag("tpEmis", "1"));
        xml.append(FiscalXml.tag("cDV", cDv));
        xml.append(FiscalXml.tag("tpAmb", environment));
        xml.append(FiscalXml.tag("tpCTe", "0"));
        xml.append(FiscalXml.tag("procEmi", "0"));
        xml.append(FiscalXml.tag("verProc", "FluxBus-4.00"));
        xml.append(FiscalXml.tag("cMunEnv", onlyDigits(context.issuerMunicipalityCode(), 7)));
        xml.append(FiscalXml.tag("xMunEnv", firstNonBlank(cte.getIssuerCity(), cte.getOriginCity())));
        xml.append(FiscalXml.tag("UFEnv", upper(cte.getIssuerState())));
        xml.append(FiscalXml.tag("modal", "01"));
        xml.append(FiscalXml.tag("tpServ", "6")); // 6 = Transporte de Pessoas
        xml.append(FiscalXml.tag("indIEToma", indIeToma));
        xml.append(FiscalXml.tag("cMunIni", onlyDigits(context.originMunicipalityCode(), 7)));
        xml.append(FiscalXml.tag("xMunIni", cte.getOriginCity()));
        xml.append(FiscalXml.tag("UFIni", upper(cte.getOriginState())));
        xml.append(FiscalXml.tag("cMunFim", onlyDigits(context.destinationMunicipalityCode(), 7)));
        xml.append(FiscalXml.tag("xMunFim", cte.getDestinationCity()));
        xml.append(FiscalXml.tag("UFFim", upper(cte.getDestinationState())));
        xml.append("</ide>");

        // <compl>
        if (!blank(cte.getNotes())) {
            xml.append("<compl>").append(FiscalXml.tag("xObs", cte.getNotes().trim())).append("</compl>");
        }

        // <emit>
        xml.append("<emit>");
        xml.append(FiscalXml.tag("CNPJ", digits(cte.getIssuerTaxId())));
        xml.append(FiscalXml.tag("IE", digits(firstNonBlank(cte.getIssuerStateRegistration(), "ISENTO"))));
        xml.append(FiscalXml.tag("xNome", cte.getIssuerName()));
        xml.append("<enderEmit>");
        xml.append(FiscalXml.tag("xLgr", firstNonBlank(cte.getIssuerAddress(), "NAO INFORMADO")));
        xml.append(FiscalXml.tag("nro", "S/N"));
        xml.append(FiscalXml.tag("xBairro", "CENTRO"));
        xml.append(FiscalXml.tag("cMun", onlyDigits(context.issuerMunicipalityCode(), 7)));
        xml.append(FiscalXml.tag("xMun", firstNonBlank(cte.getIssuerCity(), cte.getOriginCity())));
        xml.append(FiscalXml.tag("CEP", onlyDigits(firstNonBlank(cte.getIssuerZip(), "35470000"), 8)));
        xml.append(FiscalXml.tag("UF", upper(cte.getIssuerState())));
        xml.append("</enderEmit>");
        xml.append(FiscalXml.tag("CRT", "1"));
        xml.append("</emit>");

        // <toma> (Tomador do serviço de fretamento / passageiros)
        String tomaDoc = digits(firstNonBlank(cte.getRecipientTaxId(), cte.getSenderTaxId()));
        xml.append("<toma>");
        if (tomaDoc.length() == 11) {
            xml.append(FiscalXml.tag("CPF", tomaDoc));
        } else {
            xml.append(FiscalXml.tag("CNPJ", tomaDoc));
        }
        if (!blank(takerIe)) {
            xml.append(FiscalXml.tag("IE", digits(takerIe)));
        }
        xml.append(FiscalXml.tag("xNome", firstNonBlank(cte.getRecipientName(), cte.getSenderName())));
        xml.append("<enderToma>");
        xml.append(FiscalXml.tag("xLgr", firstNonBlank(cte.getRecipientAddress(), "NAO INFORMADO")));
        xml.append(FiscalXml.tag("nro", "S/N"));
        xml.append(FiscalXml.tag("xBairro", "CENTRO"));
        xml.append(FiscalXml.tag("cMun", onlyDigits(context.recipientMunicipalityCode(), 7)));
        xml.append(FiscalXml.tag("xMun", firstNonBlank(cte.getRecipientCity(), cte.getDestinationCity())));
        xml.append(FiscalXml.tag("CEP", onlyDigits(firstNonBlank(cte.getRecipientZip(), "30110000"), 8)));
        xml.append(FiscalXml.tag("UF", upper(firstNonBlank(cte.getRecipientState(), cte.getDestinationState()))));
        xml.append("</enderToma>");
        xml.append("</toma>");

        // <vPrest>
        xml.append("<vPrest>");
        xml.append(FiscalXml.tag("vTPrest", FiscalXml.money(cte.getFreightValue())));
        xml.append(FiscalXml.tag("vRec", FiscalXml.money(cte.getFreightValue())));
        xml.append("<Comp>");
        xml.append(FiscalXml.tag("xNome", "FRETAMENTO / TRANSPORTE DE PASSAGEIROS"));
        xml.append(FiscalXml.tag("vComp", FiscalXml.money(cte.getFreightValue())));
        xml.append("</Comp>");
        xml.append("</vPrest>");

        // <imp> (ICMS + grupo IBSCBS opcional)
        xml.append("<imp><ICMS>");
        BigDecimal icmsVal = cte.getIcmsValue() != null ? cte.getIcmsValue() : BigDecimal.ZERO;
        if (icmsVal.compareTo(BigDecimal.ZERO) > 0) {
            xml.append("<ICMS00>");
            xml.append(FiscalXml.tag("CST", "00"));
            xml.append(FiscalXml.tag("vBC", FiscalXml.money(cte.getIcmsBase())));
            xml.append(FiscalXml.tag("pICMS", FiscalXml.money(cte.getIcmsRate())));
            xml.append(FiscalXml.tag("vICMS", FiscalXml.money(icmsVal)));
            xml.append("</ICMS00>");
        } else {
            xml.append("<ICMSSN>");
            xml.append(FiscalXml.tag("CST", "90"));
            xml.append(FiscalXml.tag("indSN", "1"));
            xml.append("</ICMSSN>");
        }
        xml.append("</ICMS>");

        if (ibscbs != null && ibscbs.vBc() != null && ibscbs.vBc().compareTo(BigDecimal.ZERO) > 0) {
            xml.append("<IBSCBS>");
            xml.append(FiscalXml.tag("CST", firstNonBlank(ibscbs.cst(), "000")));
            xml.append(FiscalXml.tag("cClassTrib", firstNonBlank(ibscbs.cClassTrib(), "000001")));
            xml.append("<gIBSCBS>");
            xml.append(FiscalXml.tag("vBC", FiscalXml.money(ibscbs.vBc())));
            xml.append("<gIBSUF>");
            xml.append(FiscalXml.tag("pIBSUF", FiscalXml.money(ibscbs.pIbsUf())));
            xml.append(FiscalXml.tag("vIBSUF", FiscalXml.money(ibscbs.vIbsUf())));
            xml.append("</gIBSUF>");
            xml.append("<gIBSMun>");
            xml.append(FiscalXml.tag("pIBSMun", FiscalXml.money(ibscbs.pIbsMun())));
            xml.append(FiscalXml.tag("vIBSMun", FiscalXml.money(ibscbs.vIbsMun())));
            xml.append("</gIBSMun>");
            xml.append("<gCBS>");
            xml.append(FiscalXml.tag("pCBS", FiscalXml.money(ibscbs.pCbs())));
            xml.append(FiscalXml.tag("vCBS", FiscalXml.money(ibscbs.vCbs())));
            xml.append("</gCBS>");
            xml.append("</gIBSCBS>");
            xml.append("</IBSCBS>");
        }
        xml.append("</imp>");

        // <infCTeNorm> (serviço de transporte de passageiros + modal rodoviário OS)
        xml.append("<infCTeNorm>");
        xml.append("<infServico>");
        xml.append(FiscalXml.tag("xDescServ", firstNonBlank(cte.getCargoDescription(), "TRANSPORTE RODOVIARIO DE PASSAGEIROS / FRETAMENTO")));
        xml.append("<infQ>");
        xml.append(FiscalXml.tag("qCarga", "1.0000"));
        xml.append("</infQ>");
        xml.append("</infServico>");
        xml.append("<infModal versaoModal=\"").append(VERSION).append("\">");
        xml.append("<rodoOS>");
        String tafOrReg = digits(firstNonBlank(cte.getRntrc(), "000000000000"));
        if (tafOrReg.length() == 12) {
            xml.append(FiscalXml.tag("TAF", tafOrReg));
        } else {
            xml.append(FiscalXml.tag("NroRegEstadual", String.format("%25s", tafOrReg).replace(' ', '0')));
        }
        if (!blank(cte.getVehiclePlate())) {
            xml.append("<veic>");
            xml.append(FiscalXml.tag("placa", cte.getVehiclePlate().replaceAll("[^A-Za-z0-9]", "").toUpperCase()));
            xml.append(FiscalXml.tag("UF", upper(cte.getIssuerState())));
            xml.append("</veic>");
        }
        xml.append("</rodoOS>");
        xml.append("</infModal>");
        xml.append("</infCTeNorm>");

        xml.append("</infCte></CTeOS>");
        return xml.toString();
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }

    private static String firstNonBlank(String a, String b) {
        return !blank(a) ? a.trim() : (!blank(b) ? b.trim() : "");
    }

    private static String digits(String s) {
        return s == null ? "" : s.replaceAll("\\D", "");
    }

    private static String onlyDigits(String s, int len) {
        String d = digits(s);
        if (d.length() >= len) return d.substring(0, len);
        return String.format("%" + len + "s", d).replace(' ', '0');
    }

    private static String upper(String s) {
        return s == null ? "MG" : s.trim().toUpperCase();
    }
}
