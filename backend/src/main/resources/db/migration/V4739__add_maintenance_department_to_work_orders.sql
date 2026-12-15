-- Add maintenance department column to fleet work orders
ALTER TABLE fleet_work_orders
    ADD COLUMN IF NOT EXISTS maintenance_department VARCHAR(100);
