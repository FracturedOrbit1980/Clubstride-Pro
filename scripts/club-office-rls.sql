-- RLS checks for the club office migration. Do not run these against the paused hosted project.
-- They describe the expected result once 20270101180000_club_office.sql is applied on a local database.

-- A manager can read medical notes.
-- Expected: one row for a manager session.
-- SELECT notes FROM public.club_member_medical LIMIT 1;

-- A parent session returns no medical rows.
-- Expected: 0 rows, not an error.
-- SELECT notes FROM public.club_member_medical;

-- A parent reads only ledger rows for a linked child.
-- Expected: every returned member_id belongs to a player linked in player_guardians.

-- A coach cannot insert a payment.
-- Expected: new row violates row-level security policy for table club_ledger.

-- The ledger has no column for a card number, CVV, or payment token.
SELECT column_name
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'club_ledger'
  AND column_name IN ('card_number', 'cvv', 'pan', 'payment_token');
-- Expected: zero rows.
