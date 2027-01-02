# Apply Clubstride Pro migrations

Do not apply these to the hosted project `qvslyhnwpdxqfzmjajki` from this change. That project was inactive and is left alone.

## Local database

1. Start Postgres (Supabase local or the official Postgres image).
2. Apply the files in `supabase/migrations` in filename order.
3. The baseline writes helpers as `public.*`. Later files call `private.*`. After the baseline, create the private wrappers if they are missing:

```sql
CREATE SCHEMA IF NOT EXISTS private;
-- then apply 20261025120000 onward
```

`20261230120000_invites_club_and_fixtures.sql` creates the private schema and the missing helpers itself, then adds invites, club RPCs, and fixture columns.

4. Confirm the new RPCs exist:

```sql
SELECT proname FROM pg_proc WHERE proname IN (
  'create_team_invite', 'redeem_team_invite', 'revoke_team_invite',
  'set_team_member_role', 'remove_team_member',
  'link_player_guardian', 'unlink_player_guardian', 'move_player_to_team'
);
```

## What the new migration adds

- `team_invites` and `team_invite_players`, readable by the squad manager only
- `matches.kickoff_at`, `matches.venue`, `matches.home_away`
- SECURITY DEFINER RPCs for redeeming invites and for seat, family, and squad-move changes
- Narrower table policies: managers no longer insert or update `team_members` directly

## Player login, photos, and official cards

Apply these after the invite migration, in this order:

1. `supabase/migrations/20261231120000_player_role_enum.sql` — adds the `player` seat. It must commit before the next file, because Postgres cannot use a new enum value in the same transaction.
2. `supabase/migrations/20261231121000_player_cards_and_storage.sql` — player accounts, photo approval, official cards, read policies, and private Storage buckets `player-photos` and `official-cards`. Storage paths are `{team_id}/{player_id}/…`, and the policies check that the player belongs to that team.

Confirm:

```sql
SELECT proname FROM pg_proc WHERE proname IN (
  'create_player_invite', 'save_player_photo', 'approve_player_photo',
  'remove_player_photo', 'save_official_card', 'remove_official_card'
);
SELECT id, public FROM storage.buckets WHERE id IN ('player-photos', 'official-cards');
```

Both buckets must stay private. The app reads them with signed URLs.

## Club office

Do not apply `supabase/migrations/20270101180000_club_office.sql` until the club database is ready. It adds the member register, restricted medical notes, club teams, coach licences, fee items, and the payment ledger. Row-level security lets managers write, coaches read their teams, and families read only their own child's payment rows. Medical notes have no parent or player policy. The ledger stores EFT, cash, and card-machine references only. It has no card-number column.

The expected checks are in `scripts/club-office-rls.sql`. Run them only on a local database after the migration is applied.

## Club isolation and child player consent

Apply `supabase/migrations/20270102120000_club_isolation_and_player_consent.sql` after the club office migration.

It adds `clubs` and `club_squads`, backfills a club for each existing squad, and requires `club_id` on the club office tables. Row-level security then keeps one club from reading or writing another club's fees, teams, members, ledger, or medical notes.

It also adds `players.date_of_birth`, parent consent records, and a waiting state for an under-13 player login. A missing date of birth is treated as needing consent. Consent stores the parent, the time, the version, and the child. Withdrawing consent turns the player login off.

Confirm:

```sql
SELECT proname FROM pg_proc WHERE proname IN (
  'give_player_consent', 'withdraw_player_consent', 'player_login_state'
);
SELECT column_name FROM information_schema.columns
WHERE table_name = 'club_fee_items' AND column_name = 'club_id';
```

## Hosted project

When the club is ready, apply the same files with `supabase db push` or the SQL editor, as the `postgres` role. Do not paste a service-role key into the app.
