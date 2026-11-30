-- Remove a restrição única global de name em units e aplica índice único composto por company_id e LOWER(name)
-- para permitir isolamento correto multi-empresa ou unidades com mesmo nome em empresas distintas.

DO $$
BEGIN
    -- 1. Remover constraint única global legada (units_name_key)
    IF EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'units_name_key'
    ) THEN
        ALTER TABLE units DROP CONSTRAINT units_name_key;
    END IF;

    -- 2. Remover também constraint de email único global em units caso exista
    IF EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'units_email_key'
    ) THEN
        ALTER TABLE units DROP CONSTRAINT units_email_key;
    END IF;
END $$;

-- 3. Criar índice único por empresa (evita colisão cruzada entre empresas)
CREATE UNIQUE INDEX IF NOT EXISTS uq_units_company_name 
ON units (company_id, LOWER(name)) 
WHERE company_id IS NOT NULL;
