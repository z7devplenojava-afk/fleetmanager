-- Assinatura digital/eletrônica do holerite pelo funcionário.
ALTER TABLE payslips ADD COLUMN IF NOT EXISTS signed BOOLEAN DEFAULT FALSE;
ALTER TABLE payslips ADD COLUMN IF NOT EXISTS signed_by UUID;
ALTER TABLE payslips ADD COLUMN IF NOT EXISTS signed_at TIMESTAMP;
ALTER TABLE payslips ADD COLUMN IF NOT EXISTS signature_data TEXT;
ALTER TABLE payslips ADD COLUMN IF NOT EXISTS signature_hash VARCHAR(64);
ALTER TABLE payslips ADD COLUMN IF NOT EXISTS signature_ip VARCHAR(50);
