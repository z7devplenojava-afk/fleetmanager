-- Migration para isolamento de FinancialTransaction por tenant (company_id)
ALTER TABLE financial_transactions ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id);

-- Preencher company_id das transações existentes a partir da unidade vinculada
UPDATE financial_transactions ft
SET company_id = u.company_id
FROM units u
WHERE ft.unit_id = u.id AND ft.company_id IS NULL;

-- Criar índice para performance de consultas filtradas por empresa
CREATE INDEX IF NOT EXISTS idx_financial_transactions_company_id ON financial_transactions(company_id);
