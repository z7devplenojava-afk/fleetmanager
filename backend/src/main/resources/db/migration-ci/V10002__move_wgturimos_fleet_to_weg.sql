-- =============================================================================
-- CI ONLY: Corrige o tenant da frota WGTURIMOS importada em 23/09/2026.
--
-- Contexto:
--   A planilha da WGTURIMOS foi importada com sucesso em 23/09/2026 20:15
--   (203 registros criados em ~2 segundos, todos com fleet_number = placa),
--   porém gravada na empresa VSS (Viacao Sao Silvestre) ao invés da WEG.
--   O usuário wagner.silva está vinculado à WEG e por isso não visualizava
--   a frota.
--
-- Esta migration move SOMENTE esse lote de importação para a WEG.
-- Seeds/demos da VSS (criados em outras datas) e os CRLVs de 09/11/2026
-- permanecem na VSS.
--
-- Idempotente: após a primeira execução não restam linhas correspondentes
-- e a migration não altera nada nas execuções seguintes.
-- =============================================================================

DO $$
DECLARE
    v_weg        uuid := 'a2657280-ce71-4e6d-8e4e-3fea256269f4';
    v_vss        uuid := '13b4ae39-d332-46a3-8c40-8b9a2978356d';
    v_batch_day  date := DATE '2026-09-23';
    v_moved      integer := 0;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM companies WHERE id = v_weg)
       OR NOT EXISTS (SELECT 1 FROM companies WHERE id = v_vss) THEN
        RAISE NOTICE '[V10002] Empresas WEG (%) e/ou VSS (%) não encontradas neste banco. Migration ignorada.',
            v_weg, v_vss;
        RETURN;
    END IF;

    UPDATE vehicles v
       SET company_id = v_weg,
           updated_at = NOW()
     WHERE v.company_id = v_vss
       AND v.deleted_at IS NULL
       AND v.created_at::date = v_batch_day
       AND v.plate IS NOT NULL
       AND v.fleet_number IS NOT NULL
       -- Assinatura do lote importado: número de frota idêntico à placa
       AND UPPER(REGEXP_REPLACE(v.fleet_number, '[^A-Za-z0-9]', '', 'g')) =
           UPPER(REGEXP_REPLACE(v.plate,        '[^A-Za-z0-9]', '', 'g'))
       -- Evita conflito com o índice único parcial (company_id + placa) da WEG
       AND NOT EXISTS (
            SELECT 1
              FROM vehicles w
             WHERE w.company_id = v_weg
               AND w.deleted_at IS NULL
               AND w.id <> v.id
               AND UPPER(REGEXP_REPLACE(w.plate, '[^A-Za-z0-9]', '', 'g')) =
                   UPPER(REGEXP_REPLACE(v.plate, '[^A-Za-z0-9]', '', 'g'))
       );

    GET DIAGNOSTICS v_moved = ROW_COUNT;
    RAISE NOTICE '[V10002] Veículos movidos da VSS para a WEG: %', v_moved;
END $$;
