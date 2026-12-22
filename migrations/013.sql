-- Existing picks keep their original scoring rules and generated token balance.
ALTER TABLE predictions
  ADD COLUMN question text NOT NULL DEFAULT 'runs'
    CHECK (question IN ('runs','boundaries','wickets','sixes','dots','first')),
  DROP CONSTRAINT predictions_pkey,
  ADD PRIMARY KEY (match_id,cycle,innings,over_no,user_id,question);
