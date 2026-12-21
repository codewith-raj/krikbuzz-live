ALTER TABLE users ADD COLUMN fan_team text;
CREATE TABLE fan_reactions (
  match_id text NOT NULL REFERENCES matches(id),
  target text NOT NULL,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji text,
  revision bigserial NOT NULL,
  PRIMARY KEY(match_id,target,user_id)
);
