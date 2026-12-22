CREATE TABLE ask_history (
  id bigserial PRIMARY KEY,
  match_id text NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body jsonb NOT NULL
);
CREATE INDEX ask_recent ON ask_history (user_id, match_id, id DESC);
