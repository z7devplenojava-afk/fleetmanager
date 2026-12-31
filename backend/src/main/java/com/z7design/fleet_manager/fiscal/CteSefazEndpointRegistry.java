package com.z7design.fleet_manager.fiscal;

import org.springframework.stereotype.Component;

import java.util.Locale;

/**
 * Registro oficial de WebServices SEFAZ para CT-e (Modelo 57) e CT-e OS (Modelo 67)
 * por UF e ambiente (2 = Homologação/Sandbox, 1 = Produção).
 */
@Component
public class CteSefazEndpointRegistry {

    public record SefazEndpointInfo(
            String uf,
            String model,
            String environment,
            String environmentLabel,
            String authorizer,
            String recepcaoUrl,
            String consultaUrl,
            String eventoUrl
    ) {}

    public SefazEndpointInfo resolve(String ufRaw, String modelRaw, String envRaw) {
        String uf = (ufRaw == null || ufRaw.isBlank()) ? "MG" : ufRaw.trim().toUpperCase(Locale.ROOT);
        String model = "67".equals(modelRaw) ? "67" : "57";
        String env = "1".equals(envRaw) ? "1" : "2";
        boolean isProd = "1".equals(env);
        boolean isOs = "67".equals(model);

        if ("MG".equals(uf)) {
            String host = isProd ? "https://cte.fazenda.mg.gov.br" : "https://hcte.fazenda.mg.gov.br";
            return new SefazEndpointInfo(
                    uf, model, env, isProd ? "PRODUÇÃO" : "HOMOLOGAÇÃO (SANDBOX)", "SEFAZ-MG",
                    host + "/cte/services/" + (isOs ? "CTeRecepcaoOSV4" : "CTeRecepcaoSincV4"),
                    host + "/cte/services/CTeConsultaV4",
                    host + "/cte/services/CTeRecepcaoEventoV4"
            );
        }

        if ("SP".equals(uf)) {
            String host = isProd ? "https://nfe.fazenda.sp.gov.br" : "https://homologacao.nfe.fazenda.sp.gov.br";
            return new SefazEndpointInfo(
                    uf, model, env, isProd ? "PRODUÇÃO" : "HOMOLOGAÇÃO (SANDBOX)", "SEFAZ-SP",
                    host + "/cteWEB/services/" + (isOs ? "CTeRecepcaoOSV4.asmx" : "CTeRecepcaoSincV4.asmx"),
                    host + "/cteWEB/services/CTeConsultaV4.asmx",
                    host + "/cteWEB/services/CTeRecepcaoEventoV4.asmx"
            );
        }

        if ("PR".equals(uf)) {
            String host = isProd ? "https://cte.fazenda.pr.gov.br" : "https://homologacao.cte.fazenda.pr.gov.br";
            return new SefazEndpointInfo(
                    uf, model, env, isProd ? "PRODUÇÃO" : "HOMOLOGAÇÃO (SANDBOX)", "SEFAZ-PR",
                    host + "/cte4/" + (isOs ? "CTeRecepcaoOSV4" : "CTeRecepcaoSincV4"),
                    host + "/cte4/CTeConsultaV4",
                    host + "/cte4/CTeRecepcaoEventoV4"
            );
        }

        // Demais UFs (RJ, ES, SC, BA, GO, DF, PE, CE, RS, etc.) -> SVRS
        String host = isProd ? "https://cte.svrs.rs.gov.br" : "https://cte-homologacao.svrs.rs.gov.br";
        return new SefazEndpointInfo(
                uf, model, env, isProd ? "PRODUÇÃO" : "HOMOLOGAÇÃO (SANDBOX)", "SVRS",
                host + "/ws/" + (isOs ? "CTeRecepcaoOSV4/CTeRecepcaoOSV4.asmx" : "CTeRecepcaoSincV4/CTeRecepcaoSincV4.asmx"),
                host + "/ws/CTeConsultaV4/CTeConsultaV4.asmx",
                host + "/ws/CTeRecepcaoEventoV4/CTeRecepcaoEventoV4.asmx"
        );
    }
}
