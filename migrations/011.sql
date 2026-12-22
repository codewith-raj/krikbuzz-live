-- One settled prediction is the unique source of its reward, including historical wins.
ALTER TABLE predictions ADD COLUMN tokens smallint GENERATED ALWAYS AS
  (CASE WHEN status='settled' AND bucket=actual THEN 1 ELSE 0 END) STORED;
CREATE INDEX fan_predictions ON predictions(user_id,match_id,cycle DESC,innings DESC,over_no DESC);
CREATE TABLE match_reports (
  match_id text NOT NULL,
  cycle int NOT NULL,
  facts jsonb NOT NULL,
  PRIMARY KEY(match_id,cycle),
  FOREIGN KEY(match_id,cycle) REFERENCES cycles(match_id,cycle)
);
