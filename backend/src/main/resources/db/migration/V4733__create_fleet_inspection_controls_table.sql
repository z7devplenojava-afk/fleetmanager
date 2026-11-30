-- Migration para tabela de Controle de Revisões Conforme Plano de Manutenção, Cronotacógrafos e Preventivas Mensais por Cliente
CREATE TABLE IF NOT EXISTS fleet_inspection_controls (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id),
    vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
    plate VARCHAR(20) NOT NULL,
    vehicle_equipment VARCHAR(100),
    category VARCHAR(50) NOT NULL DEFAULT 'REVISAO_OLEO_FILTROS', -- REVISAO_OLEO_FILTROS, CRONOTACOGRAFO, PREVENTIVA_MENSAL, CRACHA_ACESSO
    client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
    client_name VARCHAR(150),
    location_city VARCHAR(150),
    contract_id UUID,
    contract_info VARCHAR(150),
    is_aggregated BOOLEAN NOT NULL DEFAULT FALSE,
    aggregated_owner VARCHAR(100) DEFAULT 'VSS',
    labor_type VARCHAR(50) DEFAULT 'PROPRIA', -- PROPRIA, SEM_MAO_DE_OBRA, TERCEIRIZADA
    last_inspection_date DATE,
    next_inspection_date DATE,
    interval_days INTEGER DEFAULT 30,
    days_remaining INTEGER,
    date_status VARCHAR(30) NOT NULL DEFAULT 'OK', -- OK, ATENCAO, VENCIDO, SEM_INFORMACAO
    last_inspection_km INTEGER,
    current_km INTEGER,
    next_inspection_km INTEGER,
    interval_km INTEGER DEFAULT 20000,
    km_remaining INTEGER,
    km_status VARCHAR(30) NOT NULL DEFAULT 'OK', -- OK, ATENCAO, VENCIDO, SEM_INFORMACAO
    overall_status VARCHAR(30) NOT NULL DEFAULT 'OK', -- OK, ATENCAO, VENCIDO, SEM_INFORMACAO
    situation_notes TEXT,
    last_work_order_id UUID REFERENCES fleet_work_orders(id) ON DELETE SET NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW()
);

-- Índices para performance e isolamento estrito de tenant
CREATE INDEX IF NOT EXISTS idx_fleet_inspection_controls_company ON fleet_inspection_controls(company_id);
CREATE INDEX IF NOT EXISTS idx_fleet_inspection_controls_plate ON fleet_inspection_controls(plate);
CREATE INDEX IF NOT EXISTS idx_fleet_inspection_controls_category ON fleet_inspection_controls(category);
CREATE INDEX IF NOT EXISTS idx_fleet_inspection_controls_client ON fleet_inspection_controls(client_name);
CREATE INDEX IF NOT EXISTS idx_fleet_inspection_controls_status ON fleet_inspection_controls(overall_status);
