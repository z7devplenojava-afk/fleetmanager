-- =============================================================================
-- CI ONLY: Reativa a frota WGTURIMOS da WEG que ficou excluída (soft delete).
--
-- Contexto:
--   A importação da planilha WG encontrava os veículos pela placa incluindo
--   registros excluídos (deleted_at preenchido) e os contava como
--   "Atualizados" sem limpar deleted_at. Resultado: "35 atualizados", mas a
--   listagem (que filtra deleted_at IS NULL) continuava vazia.
--
-- Esta migration reativa, para cada placa da frota WGTURIMOS, o registro mais
-- recente da WEG, somente quando a WEG ainda não possui essa placa ativa
-- (respeita o índice único uq_vehicles_company_plate_active).
--
-- Idempotente: após reativar, o NOT EXISTS impede novas alterações.
-- =============================================================================

DO $$
DECLARE
    v_weg      uuid := 'a2657280-ce71-4e6d-8e4e-3fea256269f4';
    v_restored integer := 0;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM companies WHERE id = v_weg) THEN
        SELECT c.id INTO v_weg
          FROM companies c
         WHERE REGEXP_REPLACE(COALESCE(c.cnpj, ''), '[^0-9]', '', 'g') = '04674482000116'
            OR UPPER(COALESCE(c.sigla, '')) = 'WGTUR'
         LIMIT 1;
    END IF;

    IF v_weg IS NULL OR NOT EXISTS (SELECT 1 FROM companies WHERE id = v_weg) THEN
        RAISE NOTICE '[V10004] Empresa WEG não encontrada. Migration ignorada.';
        RETURN;
    END IF;

    UPDATE vehicles v
       SET deleted_at = NULL,
           status     = CASE WHEN v.status IS NULL OR v.status = 'INACTIVE' THEN 'ACTIVE' ELSE v.status END,
           updated_at = NOW()
     WHERE v.id IN (
            SELECT DISTINCT ON (UPPER(REPLACE(REPLACE(d.plate, '-', ''), ' ', ''))) d.id
              FROM vehicles d
             WHERE d.company_id = v_weg
               AND d.deleted_at IS NOT NULL
               AND d.plate IS NOT NULL
               AND UPPER(REPLACE(REPLACE(d.plate, '-', ''), ' ', '')) IN (
                    'QUA3506', 'TCM2C57', 'SYK3J06', 'KVD4465', 'EJZ8G58',
                    'HMV4G17', 'GYS3750', 'OPF1408', 'PYG8043', 'OQH0241',
                    'HIJ1186', 'HIJ1205', 'HIJ1182', 'PWL3690', 'QQI6800',
                    'QQI6900', 'QUC7200', 'QUC7300', 'QXI7500', 'RTL5F23',
                    'OTW8903', 'SHG0I14', 'LTV4H39', 'OTW8H33', 'SHH4F94',
                    'RMH2E73', 'SYS2E39', 'TCJ9I00', 'HOA1B63', 'OPV9J01',
                    'OPT7B12', 'HGJ6482', 'OTW8I33', 'UVY1J66', 'UVY4C97'
               )
             ORDER BY UPPER(REPLACE(REPLACE(d.plate, '-', ''), ' ', '')),
                      d.updated_at DESC NULLS LAST, d.created_at DESC NULLS LAST
       )
       AND NOT EXISTS (
            SELECT 1
              FROM vehicles a
             WHERE a.company_id = v_weg
               AND a.deleted_at IS NULL
               AND UPPER(REPLACE(REPLACE(a.plate, '-', ''), ' ', '')) =
                   UPPER(REPLACE(REPLACE(v.plate, '-', ''), ' ', ''))
       );

    GET DIAGNOSTICS v_restored = ROW_COUNT;
    RAISE NOTICE '[V10004] Veículos da frota WGTURIMOS reativados na WEG: %', v_restored;
END $$;
