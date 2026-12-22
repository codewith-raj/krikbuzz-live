-- The singleton is both the durable timer and the cross-process writer lock.
CREATE TABLE broadcast (
  id boolean PRIMARY KEY CHECK (id),
  body jsonb,
  due bigint NOT NULL DEFAULT 0
);
INSERT INTO broadcast(id) VALUES(true);
CREATE TABLE bpl_slots (
  starts bigint PRIMARY KEY,
  day int NOT NULL,
  slot int NOT NULL CHECK(slot>=0),
  cycle int UNIQUE NOT NULL,
  UNIQUE(day,slot)
);
CREATE TABLE rsc_results (
  cycle int PRIMARY KEY,
  game int NOT NULL CHECK(game BETWEEN 1 AND 101),
  first int NOT NULL, second int NOT NULL, stats jsonb NOT NULL
);
CREATE TABLE season_archive (
  room text REFERENCES matches,
  start_cycle int,
  finished_at bigint NOT NULL,
  champion int NOT NULL,
  awards jsonb NOT NULL,
  PRIMARY KEY(room,start_cycle)
);
ALTER TABLE users ADD COLUMN rsc_team text;
