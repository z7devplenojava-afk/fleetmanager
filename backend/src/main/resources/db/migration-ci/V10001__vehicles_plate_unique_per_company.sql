-- Espelho de db/migration/V4738 para o ambiente CI (que também carrega db/migration-ci).
-- Idempotente: pode ser executado mesmo se V4738 já tiver sido aplicado.
-- Permite que a mesma placa exista em empresas diferentes (isolamento multi-tenant).

DO $$
DECLARE
    c RECORD;
BEGIN
    FOR c IN
        SELECT con.conname
        FROM pg_constraint con
        WHERE con.conrelid = 'vehicles'::regclass
          AND con.contype = 'u'
          AND (
                SELECT array_agg(att.attname::text ORDER BY att.attname::text)
                FROM pg_attribute att
                WHERE att.attrelid = 'vehicles'::regclass
                  AND att.attnum = ANY (con.conkey)
              ) = ARRAY['plate']
    LOOP
        EXECUTE format('ALTER TABLE vehicles DROP CONSTRAINT %I', c.conname);
        RAISE NOTICE 'Constraint única global de placa removida: %', c.conname;
    END LOOP;
END $$;

DO $$
DECLARE
    idx RECORD;
BEGIN
    FOR idx IN
        SELECT ic.relname AS index_name
        FROM pg_index x
        JOIN pg_class ic ON ic.oid = x.indexrelid
        JOIN pg_class tc ON tc.oid = x.indrelid
        WHERE tc.relname = 'vehicles'
          AND x.indisunique
          AND x.indexprs IS NULL
          AND x.indnkeyatts = 1
          AND (
                SELECT att.attname
                FROM pg_attribute att
                WHERE att.attrelid = tc.oid
                  AND att.attnum = x.indkey[0]
              ) = 'plate'
    LOOP
        EXECUTE format('DROP INDEX IF EXISTS %I', idx.index_name);
        RAISE NOTICE 'Índice único global de placa removido: %', idx.index_name;
    END LOOP;
END $$;

DO $$
BEGIN
    BEGIN
        CREATE UNIQUE INDEX IF NOT EXISTS uq_vehicles_company_plate_active
            ON vehicles (company_id, UPPER(REPLACE(REPLACE(plate, '-', ''), ' ', '')))
            WHERE company_id IS NOT NULL AND deleted_at IS NULL;
    EXCEPTION WHEN unique_violation THEN
        RAISE NOTICE 'Existem placas duplicadas na mesma empresa; criando índice não único.';
        CREATE INDEX IF NOT EXISTS idx_vehicles_company_plate
            ON vehicles (company_id, plate);
    END;
END $$;
