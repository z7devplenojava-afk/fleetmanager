-- Permite que o mesmo CPF/documento e CNH existam em empresas diferentes (isolamento multi-tenant),
-- trocando constraints globais em `employees` por índices únicos escopados por `company_id`.

-- 1) Remove qualquer constraint UNIQUE que incida somente sobre `document` ou `cnh_number` em `employees`.
DO $$
DECLARE
    c RECORD;
BEGIN
    FOR c IN
        SELECT con.conname
        FROM pg_constraint con
        WHERE con.conrelid = 'employees'::regclass
          AND con.contype = 'u'
          AND (
                SELECT array_agg(att.attname::text ORDER BY att.attname::text)
                FROM pg_attribute att
                WHERE att.attrelid = 'employees'::regclass
                  AND att.attnum = ANY (con.conkey)
              ) IN (ARRAY['document'], ARRAY['cnh_number'])
    LOOP
        EXECUTE format('ALTER TABLE employees DROP CONSTRAINT %I', c.conname);
        RAISE NOTICE 'Constraint única global removida de employees: %', c.conname;
    END LOOP;
END $$;

-- 2) Remove índices UNIQUE remanescentes de coluna única (`document` ou `cnh_number`).
DO $$
DECLARE
    idx RECORD;
BEGIN
    FOR idx IN
        SELECT ic.relname AS index_name
        FROM pg_index x
        JOIN pg_class ic ON ic.oid = x.indexrelid
        JOIN pg_class tc ON tc.oid = x.indrelid
        WHERE tc.relname = 'employees'
          AND x.indisunique
          AND x.indexprs IS NULL
          AND x.indnkeyatts = 1
          AND (
                SELECT att.attname
                FROM pg_attribute att
                WHERE att.attrelid = tc.oid
                  AND att.attnum = x.indkey[0]
              ) IN ('document', 'cnh_number')
    LOOP
        EXECUTE format('DROP INDEX IF EXISTS %I', idx.index_name);
        RAISE NOTICE 'Índice único global removido de employees: %', idx.index_name;
    END LOOP;
END $$;

-- 3) Cria unicidade por empresa + CPF normalizado (quando houver company_id e document preenchido).
DO $$
BEGIN
    BEGIN
        CREATE UNIQUE INDEX IF NOT EXISTS uq_employees_company_document
            ON employees (company_id, REGEXP_REPLACE(COALESCE(document, ''), '[^0-9]', '', 'g'))
            WHERE company_id IS NOT NULL AND COALESCE(TRIM(document), '') <> '';
    EXCEPTION WHEN unique_violation THEN
        RAISE NOTICE 'Existem CPFs duplicados na mesma empresa; criando índice não único.';
        CREATE INDEX IF NOT EXISTS idx_employees_company_document
            ON employees (company_id, document);
    END;
END $$;
