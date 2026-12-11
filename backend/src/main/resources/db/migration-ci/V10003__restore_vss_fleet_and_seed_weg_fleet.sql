-- =============================================================================
-- CI ONLY: Corrige a atribuição de frota entre VSS e WEG.
--
-- Contexto:
--   A migration V10002 moveu para a WEG o lote de 203 veículos criado em
--   23/09/2026 na VSS. Esse lote NÃO é da WGTURIMOS: ele é a frota operacional
--   da própria Viação São Silvestre (mesma base importada no ambiente local),
--   identificada pela assinatura "fleet_number == placa". Com isso o usuário
--   wagner.silva passou a visualizar a frota da VSS.
--
--   A frota real da WEG (WGTURIMOS) é o conjunto de 35 veículos com numeração
--   de frota própria (01, 02, 03, 2000, 2500, 3300, 5100 ... 9800), que no
--   ambiente local está corretamente vinculado à WEG e que no CI ficou órfão
--   (company_id NULL) por ter sido importado antes do isolamento multi-tenant.
--
-- Esta migration:
--   1. Remove da WEG os duplicados do lote de 23/09/2026 cuja placa já existe
--      ativa na VSS (soft delete).
--   2. Devolve o restante do lote de 23/09/2026 (frota == placa) para a VSS.
--   3. Adota para a WEG os veículos órfãos (company_id NULL) cujas placas
--      pertencem à frota WGTURIMOS.
--   4. Insere os veículos da frota WGTURIMOS que ainda não existam no CI.
--
-- Idempotente: executada novamente, os passos 1 a 3 não encontram linhas e o
-- passo 4 é bloqueado pelo NOT EXISTS por placa ativa da WEG.
-- =============================================================================

DO $$
DECLARE
    v_weg        uuid := 'a2657280-ce71-4e6d-8e4e-3fea256269f4';
    v_vss        uuid := '13b4ae39-d332-46a3-8c40-8b9a2978356d';
    v_deduped    integer := 0;
    v_reverted   integer := 0;
    v_reassigned integer := 0;
    v_inserted   integer := 0;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM companies WHERE id = v_weg)
       OR NOT EXISTS (SELECT 1 FROM companies WHERE id = v_vss) THEN
        RAISE NOTICE '[V10003] Empresas WEG (%) e/ou VSS (%) não encontradas neste banco. Migration ignorada.',
            v_weg, v_vss;
        RETURN;
    END IF;

    -- -------------------------------------------------------------------------
    -- 1a) Duplicidades: placas do lote de 23/09 que já existem ativas na VSS
    --     (mesma frota importada duas vezes, com e sem máscara). Mantém o
    --     registro já pertencente à VSS e faz soft delete do duplicado que
    --     ficou na WEG, evitando que o Wagner veja veículo da VSS.
    -- -------------------------------------------------------------------------
    UPDATE vehicles v
       SET deleted_at = NOW(),
           updated_at = NOW()
     WHERE v.company_id = v_weg
       AND v.deleted_at IS NULL
       AND v.created_at::date = DATE '2026-09-23'
       AND v.plate IS NOT NULL
       AND v.fleet_number IS NOT NULL
       AND UPPER(REGEXP_REPLACE(v.fleet_number, '[^A-Za-z0-9]', '', 'g')) =
           UPPER(REGEXP_REPLACE(v.plate,        '[^A-Za-z0-9]', '', 'g'))
       AND EXISTS (
            SELECT 1
              FROM vehicles x
             WHERE x.company_id = v_vss
               AND x.deleted_at IS NULL
               AND x.id <> v.id
               AND UPPER(REGEXP_REPLACE(x.plate, '[^A-Za-z0-9]', '', 'g')) =
                   UPPER(REGEXP_REPLACE(v.plate, '[^A-Za-z0-9]', '', 'g'))
       );

    GET DIAGNOSTICS v_deduped = ROW_COUNT;

    -- -------------------------------------------------------------------------
    -- 1b) Desfaz o movimento indevido de V10002: lote de 23/09/2026
    --     (frota = placa) volta para a VSS. Respeita o índice único parcial
    --     (empresa + placa).
    -- -------------------------------------------------------------------------
    UPDATE vehicles v
       SET company_id = v_vss,
           updated_at = NOW()
     WHERE v.company_id = v_weg
       AND v.deleted_at IS NULL
       AND v.created_at::date = DATE '2026-09-23'
       AND v.plate IS NOT NULL
       AND v.fleet_number IS NOT NULL
       AND UPPER(REGEXP_REPLACE(v.fleet_number, '[^A-Za-z0-9]', '', 'g')) =
           UPPER(REGEXP_REPLACE(v.plate,        '[^A-Za-z0-9]', '', 'g'))
       AND NOT EXISTS (
            SELECT 1
              FROM vehicles x
             WHERE x.company_id = v_vss
               AND x.deleted_at IS NULL
               AND x.id <> v.id
               AND UPPER(REGEXP_REPLACE(x.plate, '[^A-Za-z0-9]', '', 'g')) =
                   UPPER(REGEXP_REPLACE(v.plate, '[^A-Za-z0-9]', '', 'g'))
       );

    GET DIAGNOSTICS v_reverted = ROW_COUNT;

    -- -------------------------------------------------------------------------
    -- 2) Adota para a WEG os veículos órfãos (company_id NULL) que são da frota
    --    WGTURIMOS (não toca em registros de outras empresas).
    -- -------------------------------------------------------------------------
    --    Protegido contra o índice único (empresa + placa): adota apenas UM órfão
    --    por placa (o mais recente) e somente se a WEG ainda não tiver essa placa
    --    ativa. Sem isso, órfãos duplicados quebravam a migration e o backend
    --    do CI não subia.
    UPDATE vehicles v
       SET company_id = v_weg,
           updated_at = NOW()
     WHERE v.id IN (
            SELECT DISTINCT ON (UPPER(REGEXP_REPLACE(o.plate, '[^A-Za-z0-9]', '', 'g'))) o.id
              FROM vehicles o
             WHERE o.company_id IS NULL
               AND o.deleted_at IS NULL
               AND o.plate IS NOT NULL
             ORDER BY UPPER(REGEXP_REPLACE(o.plate, '[^A-Za-z0-9]', '', 'g')),
                      o.updated_at DESC NULLS LAST, o.created_at DESC NULLS LAST
       )
       AND NOT EXISTS (
            SELECT 1
              FROM vehicles w
             WHERE w.company_id = v_weg
               AND w.deleted_at IS NULL
               AND UPPER(REPLACE(REPLACE(w.plate, '-', ''), ' ', '')) =
                   UPPER(REPLACE(REPLACE(v.plate, '-', ''), ' ', ''))
       )
       AND UPPER(REGEXP_REPLACE(v.plate, '[^A-Za-z0-9]', '', 'g')) IN (
            'QUA3506', 'TCM2C57', 'SYK3J06', 'KVD4465', 'EJZ8G58',
            'HMV4G17', 'GYS3750', 'OPF1408', 'PYG8043', 'OQH0241',
            'HIJ1186', 'HIJ1205', 'HIJ1182', 'PWL3690', 'QQI6800',
            'QQI6900', 'QUC7200', 'QUC7300', 'QXI7500', 'RTL5F23',
            'OTW8903', 'SHG0I14', 'LTV4H39', 'OTW8H33', 'SHH4F94',
            'RMH2E73', 'SYS2E39', 'TCJ9I00', 'HOA1B63', 'OPV9J01',
            'OPT7B12', 'HGJ6482', 'OTW8I33', 'UVY1J66', 'UVY4C97'
       );

    GET DIAGNOSTICS v_reassigned = ROW_COUNT;

    -- -------------------------------------------------------------------------
    -- 3) Insere os veículos da frota WGTURIMOS que ainda não existem na WEG.
    -- -------------------------------------------------------------------------
    WITH incoming (plate, fleet_number, brand, model, year, color, vehicle_type,
                   fuel_type, capacity, current_mileage, chassis_number, renavan, status) AS (
        VALUES
            ('QUA3506', '01', 'HYUNDAI', 'HR HDB', 2020, 'Branco', 'CAR_UTILITY', 'DIESEL', 3, 456, '95PZBN7KPLB083704', '01194459550', 'ACTIVE'),
            ('TCM2C57', '02', 'HONDA', 'PCX 160 ABS', 2024, 'Branco', 'MOTORCYCLE', 'DIESEL', 2, 522239, '9C2KF5210RR014037', '01412093853', 'ACTIVE'),
            ('SYK3J06', '03', 'M. BENZ', '417 SPRINTER M', 2024, 'Branco', 'VAN', 'DIESEL', 15, 0, '8AC907843RE240642', '01377152186', 'ACTIVE'),
            ('KVD4465', '04', 'M BENZ', 'MPOLO IDEALE R', 2009, 'Branco', 'BUS_ROAD', 'DIESEL', 45, 0, '9BM3840789B649293', '00162253346', 'ACTIVE'),
            ('EJZ8G58', '05', 'M BENZ', 'MPOLO IDEALE R', 2010, 'Branco', 'BUS_ROAD', 'DIESEL', 48, 0, '9BM384067AB705945', '00204590914', 'ACTIVE'),
            ('HMV4G17', '2000', 'VOLARE', 'MPOLO/VOLAREW8', 2010, 'Branco', 'MINIBUS', 'DIESEL', 28, 0, '93PB40E3PAC033760', '00218261241', 'ACTIVE'),
            ('GYS3750', '2500', 'MBB', 'MPOLO/VIAGGIO', 2011, 'Branco', 'BUS_ROAD', 'DIESEL', 48, 0, '9BM384078BB790357', '338764682', 'ACTIVE'),
            ('OPF1408', '3300', 'MBB', 'MPOLO SENIOR', 2011, 'Branco', 'MINIBUS', 'DIESEL', 28, 522115, '9BM688277CB844037', '507265580', 'ACTIVE'),
            ('PYG8043', '5100', 'VOLARE', 'MPOLO/VOLAREW8', 2017, 'Branco', 'MINIBUS', 'DIESEL', 29, 0, '93PB43M32HC057584', '1096437551', 'ACTIVE'),
            ('OQH0241', '5300', 'VOLARE', 'MPOLO/W9ON', 2012, 'Branco', 'MINIBUS', 'DIESEL', 33, 0, '93PB40N31CC041239', '549766570', 'ACTIVE'),
            ('HIJ1186', '5400', 'VOLARE', 'MPOLO/VOLAREW8', 2012, 'Branco', 'MINIBUS', 'DIESEL', 20, 0, '93PB25M1MCC041650', '462576019', 'ACTIVE'),
            ('HIJ1205', '5500', 'VOLARE', 'MPOLO/VOLAREW8', 2012, 'Branco', 'MINIBUS', 'DIESEL', 20, 0, '93PB25M1MCC041685', '462567923', 'ACTIVE'),
            ('HIJ1182', '6100', 'VOLARE', 'MPOLO/VOLAREW8', 2012, 'Branco', 'MINIBUS', 'DIESEL', 20, 0, '93BP25M1MCC041658', '462578305', 'ACTIVE'),
            ('PWL3690', '6400', 'VOLARE', 'MPOLO/VOLAREW8', 2015, 'Branco', 'MINIBUS', 'DIESEL', 27, 0, '93PB43M32GC056665', '1058423115', 'ACTIVE'),
            ('QQI6800', '6800', 'VOLARE', 'MPOLO/VOLAREV8L', 2019, 'Branco', 'MINIBUS', 'DIESEL', 29, 0, '93PB43M32KC098646', '1184728060', 'ACTIVE'),
            ('QQI6900', '6900', 'VOLARE', 'MPOLO/VOLAREV8L', 2019, 'Branco', 'MINIBUS', 'DIESEL', 29, 0, '93PB43M32KC060858', '1184728752', 'ACTIVE'),
            ('QUC7200', '7200', 'VOLARE', 'MPOLO/VOLAREV8L', 2019, 'Branco', 'MINIBUS', 'DIESEL', 29, 0, '93PB43M32LC061420', '1195589961', 'ACTIVE'),
            ('QUC7300', '7300', 'VOLARE', 'MPOLO/VOLAREV8L', 2019, 'Branco', 'MINIBUS', 'DIESEL', 29, 0, '93PB43M32LC061421', '1195590021', 'ACTIVE'),
            ('QXI7500', '7500', 'SCANIA', 'MPLO PARADISO DD', 2020, 'Branco', 'BUS_ROAD', 'DIESEL', 66, 0, '9BSK8X200L3963532', '01219863820', 'ACTIVE'),
            ('RTL5F23', '8000', 'VOLARE', 'MPOLO/VOLARE DW9', 2021, 'Branco', 'MINIBUS', 'DIESEL', 33, 0, '93PBC1P31NC066897', '01284565910', 'ACTIVE'),
            ('OTW8903', '8400', 'MBB', 'MPOLOLO SEN MIDI ON', 2013, 'Branco', 'BUS_ROAD', 'DIESEL', 43, 0, '9BM384067EB944557', '00999550918', 'ACTIVE'),
            ('SHG0I14', '8500', 'SCANIA', 'MPOLO PARADISO DD', 2023, 'Branco', 'BUS_ROAD', 'DIESEL', 66, 0, '9BSK8X200P4032945', '01340739817', 'ACTIVE'),
            ('LTV4H39', '8600', 'MBB', 'MPOLOLO SEN MIDI ON', 2012, 'Branco', 'BUS_ROAD', 'DIESEL', 43, 0, '9BM384067DB880494', '00526678780', 'ACTIVE'),
            ('OTW8H33', '8700', 'MBB', 'MPOLOLO SEN MIDI ON', 2013, 'Branco', 'BUS_ROAD', 'DIESEL', 43, 0, '9BM384067EB944556', '00999546317', 'ACTIVE'),
            ('SHH4F94', '8800', 'MBB', 'MPOLO/SENIOR R', 2023, 'Branco', 'MINIBUS', 'DIESEL', 31, 0, '9BM979277PB300228', '01341460301', 'ACTIVE'),
            ('RMH2E73', '8900', 'VOLARE', 'MPOLO/VOLAREV8L', 2020, 'Branco', 'MINIBUS', 'DIESEL', 44, 0, '93PB43M32MC064475', '01251043760', 'ACTIVE'),
            ('SYS2E39', '9000', 'VW', 'MPOLO SENIOR FR', 2023, 'Branco', 'MINIBUS', 'DIESEL', 44, 0, '953AD6TFXRR068841', '01383274506', 'ACTIVE'),
            ('TCJ9I00', '9100', 'VW', 'MPOLO SENIOR FR', 2024, 'Branco', 'MINIBUS', 'DIESEL', 44, 0, '953AD6TF2SR009840', '01404769509', 'ACTIVE'),
            ('HOA1B63', '9200', 'M BENZ', 'COMIL CAMPIONE R', 2010, 'Branco', 'BUS_ROAD', 'DIESEL', 48, 0, '9BM384078AB737302', '00232016313', 'ACTIVE'),
            ('OPV9J01', '9300', 'M BENZ', 'MPOLO/VIAGGIO R', 2013, 'Branco', 'BUS_ROAD', 'DIESEL', 48, 0, '9BM384078DB890756', '00534881319', 'ACTIVE'),
            ('OPT7B12', '9400', 'M BENZ', 'MPOLO/VIAGGIO R', 2013, 'Branco', 'BUS_ROAD', 'DIESEL', 48, 0, '9BM384078DB890143', '00533218489', 'ACTIVE'),
            ('HGJ6482', '9500', 'M BENZ', 'MPOLO/VIAGGIO R', 2011, 'Branco', 'BUS_ROAD', 'DIESEL', 46, 0, '9BM382176BB780532', '00333203011', 'ACTIVE'),
            ('OTW8I33', '9600', 'MBB', 'MPOLOLO SEN MIDI ON', 2013, 'Branco', 'BUS_ROAD', 'DIESEL', 43, 0, NULL, NULL, 'ACTIVE'),
            ('UVY1J66', '9700', 'VOLARE', 'MPOLO/VOLARE V10L R', 2026, 'Branco', 'BUS_ROAD', 'DIESEL', 39, 0, '93PBF8936VC106836', '01518846332', 'ACTIVE'),
            ('UVY4C97', '9800', 'VOLARE', 'MPOLO/VOLARE V10L R', 2026, 'Branco', 'BUS_ROAD', 'DIESEL', 39, 0, '93PBF8936VC106837', '01518845328', 'ACTIVE')
    )
    INSERT INTO vehicles (
        id, plate, fleet_number, brand, model, year, color, vehicle_type,
        fuel_type, capacity, current_mileage, chassis_number, renavan, status,
        company_id, created_at, updated_at
    )
    SELECT gen_random_uuid(), i.plate, i.fleet_number, i.brand, i.model, i.year,
           i.color, i.vehicle_type, i.fuel_type, i.capacity, i.current_mileage,
           i.chassis_number, i.renavan, i.status,
           v_weg, TIMESTAMP '2026-11-24 22:55:28', NOW()
      FROM incoming i
     WHERE NOT EXISTS (
            SELECT 1
              FROM vehicles w
             WHERE w.company_id = v_weg
               AND w.deleted_at IS NULL
               AND UPPER(REGEXP_REPLACE(w.plate, '[^A-Za-z0-9]', '', 'g')) =
                   UPPER(REGEXP_REPLACE(i.plate, '[^A-Za-z0-9]', '', 'g'))
     );

    GET DIAGNOSTICS v_inserted = ROW_COUNT;

    RAISE NOTICE '[V10003] Duplicados removidos da WEG: % | Devolvidos para VSS: % | Adotados para WEG: % | Inseridos na WEG: %',
        v_deduped, v_reverted, v_reassigned, v_inserted;
END $$;
