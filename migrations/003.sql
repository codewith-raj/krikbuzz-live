-- Only foreground classification jobs need to cross the web/daemon boundary.
CREATE TABLE inference(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), lane text NOT NULL, payload jsonb,
 answer text, claimed boolean DEFAULT false, created timestamptz DEFAULT now()
);
CREATE INDEX pending_inference ON inference(created) WHERE NOT claimed;
CREATE INDEX outbox_time ON outbox(at);
