-- Amplia colunas de employees preenchidas na importacao de fichas PDF/Excel
-- Evita erro "valor e muito longo para tipo character varying(50)" (ex: grau_instrucao)

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'employees' AND column_name = 'grau_instrucao') THEN
        ALTER TABLE employees ALTER COLUMN grau_instrucao TYPE VARCHAR(255);
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'employees' AND column_name = 'nationality') THEN
        ALTER TABLE employees ALTER COLUMN nationality TYPE VARCHAR(100);
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'employees' AND column_name = 'empresa_nome') THEN
        ALTER TABLE employees ALTER COLUMN empresa_nome TYPE VARCHAR(255);
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'employees' AND column_name = 'empresa_cnpj') THEN
        ALTER TABLE employees ALTER COLUMN empresa_cnpj TYPE VARCHAR(30);
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'employees' AND column_name = 'name') THEN
        ALTER TABLE employees ALTER COLUMN name TYPE VARCHAR(255);
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'employees' AND column_name = 'document') THEN
        ALTER TABLE employees ALTER COLUMN document TYPE VARCHAR(20);
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'employees' AND column_name = 'cpf') THEN
        ALTER TABLE employees ALTER COLUMN cpf TYPE VARCHAR(20);
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'employees' AND column_name = 'rg') THEN
        ALTER TABLE employees ALTER COLUMN rg TYPE VARCHAR(30);
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'employees' AND column_name = 'ctps_series') THEN
        ALTER TABLE employees ALTER COLUMN ctps_series TYPE VARCHAR(20);
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'employees' AND column_name = 'cnh_category') THEN
        ALTER TABLE employees ALTER COLUMN cnh_category TYPE VARCHAR(10);
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'employees' AND column_name = 'titulo_eleitor') THEN
        ALTER TABLE employees ALTER COLUMN titulo_eleitor TYPE VARCHAR(30);
    END IF;
END $$;
