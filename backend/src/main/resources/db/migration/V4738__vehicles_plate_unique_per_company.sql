-- Permite que a mesma placa exista em empresas diferentes (isolamento multi-tenant).
-- A unicidade de placa passa a ser POR EMPRESA, considerando apenas veículos ativos
-- e a placa normalizada (sem hífens/espaços e em maiúsculas).
--
-- Motivo: a constraint global `vehicles_plate_key` impedia a importação de veículos
-- da WGTURIMOS quando a mesma placa já existia em outra empresa (ex.: VSS), fazendo
-- o import retornar "Veículo placa XXXX não inserido: duplicate key value violates
-- unique constraint vehicles_plate_key".

-- 1) Remove qualquer constraint UNIQUE que incida somente sobre a coluna plate.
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

-- 2) Remove índices UNIQUE remanescentes que incidam somente sobre a coluna plate
--    (por exemplo, criados manualmente como CREATE UNIQUE INDEX).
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

-- 3) Cria a unicidade por empresa + placa normalizada (somente ativos).
--    Se já existirem placas duplicadas dentro da mesma empresa (dados legados),
--    cria um índice não único para não bloquear o deploy.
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
