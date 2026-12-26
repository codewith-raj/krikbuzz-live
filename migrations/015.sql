CREATE TABLE demo_heartbeat (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  beat timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE commentary_metrics ADD COLUMN timed_out boolean;
