ALTER TABLE users ADD COLUMN is_qa boolean NOT NULL DEFAULT false;
UPDATE users SET is_qa=true WHERE name='Krikbuzz QA' AND email ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}@example\.invalid$';
CREATE VIEW prediction_rewards AS
SELECT p.*,
 CASE WHEN status='settled' AND question='runs' THEN points ELSE 0 END AS official,
 CASE WHEN status='settled' AND question<>'runs' THEN points ELSE 0 END AS xp
FROM predictions p;
CREATE INDEX official_ranks ON predictions(match_id,user_id) INCLUDE(points) WHERE question='runs' AND status='settled';
ALTER TABLE jobs ADD COLUMN queued_at timestamptz NOT NULL DEFAULT now();
CREATE TABLE commentary_metrics(
 match_id text NOT NULL,seq integer NOT NULL,provider text NOT NULL,generated boolean NOT NULL,
 latency_ms integer NOT NULL,queue_ms bigint NOT NULL,validation_failures integer NOT NULL,
 retries integer NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(match_id,seq),FOREIGN KEY(match_id,seq) REFERENCES balls
);
CREATE INDEX unannotated ON balls(match_id,seq) WHERE commentary IS NULL;
CREATE VIEW commentary_coverage AS
 SELECT match_id,count(*) AS deliveries,count(commentary) AS annotated,count(*) FILTER(WHERE commentary IS NULL) AS pending
 FROM balls GROUP BY match_id;
INSERT INTO jobs(match_id,seq,kind) SELECT match_id,seq,'commentary' FROM balls WHERE commentary IS NULL ON CONFLICT DO NOTHING;
