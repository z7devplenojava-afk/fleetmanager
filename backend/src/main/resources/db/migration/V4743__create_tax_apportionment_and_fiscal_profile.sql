-- Módulo Fiscal: Perfil Tributário por Empresa/Município + Apuração e Lançamento de Impostos (Reforma Tributária LC 214/2025)

CREATE TABLE IF NOT EXISTS company_fiscal_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL UNIQUE,
    tax_regime VARCHAR(40) NOT NULL DEFAULT 'SIMPLES_NACIONAL',
    municipality_ibge VARCHAR(7),
    municipality_name VARCHAR(120),
    state_uf VARCHAR(2) DEFAULT 'MG',
    municipal_registration VARCHAR(40),
    state_registration VARCHAR(40),
    cnae_principal VARCHAR(20),
    default_nbs_code VARCHAR(20) DEFAULT '104011100',
    default_service_code VARCHAR(20) DEFAULT '16.01',
    default_iss_rate NUMERIC(6,4) DEFAULT 2.0000,
    default_icms_rate NUMERIC(6,4) DEFAULT 12.0000,
    default_pis_rate NUMERIC(6,4) DEFAULT 0.6500,
    default_cofins_rate NUMERIC(6,4) DEFAULT 3.0000,
    default_ibs_uf_rate NUMERIC(6,4) DEFAULT 0.0500,
    default_ibs_mun_rate NUMERIC(6,4) DEFAULT 0.0500,
    default_cbs_rate NUMERIC(6,4) DEFAULT 0.9000,
    default_ibscbs_cst VARCHAR(10) DEFAULT '000',
    default_c_class_trib VARCHAR(12) DEFAULT '000001',
    nfse_provider VARCHAR(40) DEFAULT 'ADN_NACIONAL',
    fiscal_environment VARCHAR(20) DEFAULT 'HOMOLOGACAO',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_company_fiscal_profiles_company ON company_fiscal_profiles(company_id);
CREATE INDEX IF NOT EXISTS idx_company_fiscal_profiles_ibge ON company_fiscal_profiles(municipality_ibge);

CREATE TABLE IF NOT EXISTS tax_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL,
    competence VARCHAR(7) NOT NULL,
    entry_type VARCHAR(20) NOT NULL DEFAULT 'DEBITO',
    tax_type VARCHAR(20) NOT NULL,
    source_document_type VARCHAR(30) DEFAULT 'MANUAL',
    source_document_id UUID,
    source_document_number VARCHAR(60),
    municipality_ibge VARCHAR(7),
    municipality_name VARCHAR(120),
    state_uf VARCHAR(2),
    c_class_trib VARCHAR(12),
    cst VARCHAR(10),
    nbs_or_ncm VARCHAR(20),
    calculation_base NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    rate NUMERIC(8,4) NOT NULL DEFAULT 0.0000,
    tax_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    status VARCHAR(20) NOT NULL DEFAULT 'APURADO',
    due_date DATE,
    paid_at TIMESTAMP,
    calculation_engine VARCHAR(40) DEFAULT 'LOCAL_LC214',
    calculation_memory TEXT,
    notes TEXT,
    created_by VARCHAR(120),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_tax_entries_company_comp ON tax_entries(company_id, competence);
CREATE INDEX IF NOT EXISTS idx_tax_entries_company_tax ON tax_entries(company_id, tax_type);
CREATE INDEX IF NOT EXISTS idx_tax_entries_source_doc ON tax_entries(company_id, source_document_type, source_document_id);
