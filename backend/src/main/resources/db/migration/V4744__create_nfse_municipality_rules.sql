-- Fase 2 Fiscal: Catálogo e Roteador Municipal Automático de NFS-e (ADN Parâmetros Municipais + Provedores)

CREATE TABLE IF NOT EXISTS nfse_municipality_rules (
    ibge_code VARCHAR(7) PRIMARY KEY,
    municipality_name VARCHAR(120) NOT NULL,
    state_uf VARCHAR(2) NOT NULL DEFAULT 'MG',
    provider_type VARCHAR(40) NOT NULL DEFAULT 'ADN_NACIONAL',
    adn_convenio_ativo BOOLEAN NOT NULL DEFAULT TRUE,
    adn_emissor_publico BOOLEAN NOT NULL DEFAULT TRUE,
    default_iss_rate NUMERIC(6,4) DEFAULT 2.0000,
    default_service_code VARCHAR(20) DEFAULT '160101',
    default_nbs_code VARCHAR(20) DEFAULT '104011100',
    default_c_ind_op VARCHAR(10) DEFAULT '010101',
    default_ibscbs_cst VARCHAR(10) DEFAULT '000',
    default_c_class_trib VARCHAR(12) DEFAULT '000001',
    webservice_homologacao VARCHAR(255),
    webservice_producao VARCHAR(255),
    notes TEXT,
    adn_raw_payload TEXT,
    last_synced_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_nfse_municipality_rules_uf ON nfse_municipality_rules(state_uf);
CREATE INDEX IF NOT EXISTS idx_nfse_municipality_rules_name ON nfse_municipality_rules(municipality_name);

-- Seed inicial dos principais municípios de MG (Moeda, BH, Contagem, Betim e RMBH)
INSERT INTO nfse_municipality_rules (
    ibge_code, municipality_name, state_uf, provider_type, adn_convenio_ativo, adn_emissor_publico,
    default_iss_rate, default_service_code, default_nbs_code, default_c_ind_op, default_ibscbs_cst, default_c_class_trib,
    webservice_homologacao, webservice_producao, notes
) VALUES
    ('3142304', 'Moeda', 'MG', 'ADN_NACIONAL', TRUE, TRUE, 2.0000, '160101', '104011100', '010101', '000', '000001',
     'https://sefin.producaorestrita.nfse.gov.br/API/SefinNacional', 'https://sefin.nfse.gov.br/SefinNacional',
     'Município piloto de homologação. Sincronize com o ADN após subir o certificado A1 para confirmar convênio e alíquota vigente.'),
    ('3106200', 'Belo Horizonte', 'MG', 'ADN_NACIONAL', TRUE, TRUE, 2.0000, '160101', '104011100', '010101', '000', '000001',
     'https://sefin.producaorestrita.nfse.gov.br/API/SefinNacional', 'https://sefin.nfse.gov.br/SefinNacional',
     'Belo Horizonte integrada ao Padrão Nacional NFS-e (SEFIN/ADN) com suporte ao grupo IBSCBS.'),
    ('3118601', 'Contagem', 'MG', 'ADN_NACIONAL', TRUE, TRUE, 2.0000, '160101', '104011100', '010101', '000', '000001',
     'https://sefin.producaorestrita.nfse.gov.br/API/SefinNacional', 'https://sefin.nfse.gov.br/SefinNacional',
     'Contagem conveniada ao Emissor Nacional NFS-e (ADN/SEFIN).'),
    ('3106705', 'Betim', 'MG', 'ADN_NACIONAL', TRUE, TRUE, 2.0000, '160101', '104011100', '010101', '000', '000001',
     'https://sefin.producaorestrita.nfse.gov.br/API/SefinNacional', 'https://sefin.nfse.gov.br/SefinNacional',
     'Betim migrada obrigatoriamente para o Portal Nacional NFS-e (Decreto Municipal 51.670/2025, vigência 01/01/2026).'),
    ('3144805', 'Nova Lima', 'MG', 'ADN_NACIONAL', TRUE, TRUE, 2.0000, '160101', '104011100', '010101', '000', '000001',
     'https://sefin.producaorestrita.nfse.gov.br/API/SefinNacional', 'https://sefin.nfse.gov.br/SefinNacional',
     'Nova Lima configurada no Padrão Nacional NFS-e.'),
    ('3109006', 'Brumadinho', 'MG', 'ADN_NACIONAL', TRUE, TRUE, 2.0000, '160101', '104011100', '010101', '000', '000001',
     'https://sefin.producaorestrita.nfse.gov.br/API/SefinNacional', 'https://sefin.nfse.gov.br/SefinNacional',
     'Brumadinho configurada no Padrão Nacional NFS-e.'),
    ('3131901', 'Itabirito', 'MG', 'ADN_NACIONAL', TRUE, TRUE, 2.0000, '160101', '104011100', '010101', '000', '000001',
     'https://sefin.producaorestrita.nfse.gov.br/API/SefinNacional', 'https://sefin.nfse.gov.br/SefinNacional',
     'Itabirito configurada no Padrão Nacional NFS-e.'),
    ('3129806', 'Ibirité', 'MG', 'ADN_NACIONAL', TRUE, TRUE, 2.0000, '160101', '104011100', '010101', '000', '000001',
     'https://sefin.producaorestrita.nfse.gov.br/API/SefinNacional', 'https://sefin.nfse.gov.br/SefinNacional',
     'Ibirité configurada no Padrão Nacional NFS-e.')
ON CONFLICT (ibge_code) DO NOTHING;
