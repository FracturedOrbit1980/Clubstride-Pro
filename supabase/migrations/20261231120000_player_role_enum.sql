-- Add the player seat before the next migration uses it.
-- Postgres will not let a new enum value be referenced in the same transaction
-- that adds it, so this file only extends the type.
ALTER TYPE public.team_member_role ADD VALUE IF NOT EXISTS 'player';
