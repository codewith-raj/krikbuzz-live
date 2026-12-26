ALTER TABLE balls ADD COLUMN producer text;
ALTER TABLE commentary_metrics ADD COLUMN attempts jsonb;
CREATE TABLE resident_process (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  beat timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX commentary_queue ON jobs(queued_at) WHERE kind='commentary';
CREATE INDEX generated_seq ON commentary_metrics(match_id, seq DESC) WHERE generated;
ALTER TABLE outbox ADD COLUMN reserved_until timestamptz;
ALTER TABLE jobs ADD COLUMN backfill boolean NOT NULL DEFAULT false;
