-- Backfill company_id em registros de abastecimento antigos/sem tenant usando o company_id do veículo vinculado
UPDATE fuel_records fr
SET company_id = v.company_id
FROM vehicles v
WHERE fr.vehicle_id = v.id
  AND fr.company_id IS NULL
  AND v.company_id IS NOT NULL;
