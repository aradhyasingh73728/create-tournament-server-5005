-- Safe, non-destructive migration for Admin History soft-delete (archive).
-- Preserves all rows, foreign keys, triggers, registeruser, and wallet_ledger.
-- Players continue to see archived tournaments in their match history.

ALTER TABLE public.create_tournament
  ADD COLUMN IF NOT EXISTS archived_at timestamptz NULL;

CREATE INDEX IF NOT EXISTS idx_create_tournament_archived_at
  ON public.create_tournament (archived_at)
  WHERE archived_at IS NULL;
