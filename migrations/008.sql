ALTER TABLE predictions ADD COLUMN runs integer CHECK (runs >= 0);
