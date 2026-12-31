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

## Hosted project

When the club is ready, apply the same files with `supabase db push` or the SQL editor, as the `postgres` role. Do not paste a service-role key into the app.
