-- RLS and RPC checks for invites, club management, and fixture reads.
-- Run as postgres against a local database that has the Clubstride migrations applied.

CREATE TEMP TABLE rls_results (label TEXT, ok BOOLEAN);
GRANT INSERT, SELECT ON rls_results TO authenticated;

CREATE OR REPLACE FUNCTION pg_temp.expect(p_label TEXT, p_ok BOOLEAN) RETURNS VOID AS $$
BEGIN
  INSERT INTO rls_results VALUES (p_label, p_ok);
  IF NOT p_ok THEN
    RAISE EXCEPTION 'FAIL %', p_label;
  END IF;
  RAISE NOTICE 'ok   %', p_label;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE
  manager UUID := '11111111-1111-4111-8111-111111111111';
  coach UUID := '22222222-2222-4222-8222-222222222222';
  parent UUID := '33333333-3333-4333-8333-333333333333';
  outsider UUID := '55555555-5555-4555-8555-555555555555';
  team UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  child UUID := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
  invite_code TEXT;
  seen INT;
BEGIN
  INSERT INTO auth.users (id, email) VALUES
    (manager, 'manager@clubstride.test'),
    (coach, 'coach@clubstride.test'),
    (parent, 'parent@clubstride.test'),
    (outsider, 'outsider@clubstride.test')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.users (id, email, first_name, last_name) VALUES
    (manager, 'manager@clubstride.test', 'Morgan', 'Manager'),
    (coach, 'coach@clubstride.test', 'Casey', 'Coach'),
    (parent, 'parent@clubstride.test', 'Pat', 'Parent'),
    (outsider, 'outsider@clubstride.test', 'Nia', 'Coach')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.teams (id, name, created_by) VALUES (team, 'Walkthrough FC', manager)
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.team_members (team_id, user_id, member_role) VALUES
    (team, coach, 'coach'),
    (team, parent, 'parent')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.players (id, team_id, full_name, shirt_number, position_tag) VALUES
    (child, team, 'Sam Okonkwo', 4, 'Defender')
  ON CONFLICT (id) DO NOTHING;

  PERFORM set_config('request.jwt.claim.sub', manager::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', manager, 'role', 'authenticated')::text, true);
  SET ROLE authenticated;
  SELECT code INTO invite_code FROM public.create_team_invite(team, 'coach', '{}'::uuid[], 24);
  PERFORM pg_temp.expect('a manager can mint a coach invite', invite_code ~ '^[A-HJ-NP-Z2-9]{8}$');
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub', coach::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', coach, 'role', 'authenticated')::text, true);
  SET ROLE authenticated;
  BEGIN
    PERFORM public.create_team_invite(team, 'coach', '{}'::uuid[], 24);
    PERFORM pg_temp.expect('a coach cannot mint an invite', false);
  EXCEPTION WHEN insufficient_privilege THEN
    PERFORM pg_temp.expect('a coach cannot mint an invite', true);
  END;
  SELECT count(*) INTO seen FROM public.team_invites;
  PERFORM pg_temp.expect('a coach cannot read invite rows', seen = 0);
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub', outsider::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', outsider, 'role', 'authenticated')::text, true);
  SET ROLE authenticated;
  PERFORM public.redeem_team_invite(invite_code);
  SELECT count(*) INTO seen FROM public.team_members WHERE user_id = outsider AND member_role = 'coach';
  PERFORM pg_temp.expect('redeeming a coach invite writes the coach seat', seen = 1);
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub', manager::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', manager, 'role', 'authenticated')::text, true);
  SET ROLE authenticated;
  SELECT code INTO invite_code FROM public.create_team_invite(team, 'parent', ARRAY[child], 24);
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub', parent::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', parent, 'role', 'authenticated')::text, true);
  SET ROLE authenticated;
  -- Existing parent account can redeem a second parent invite for another child.
  PERFORM public.redeem_team_invite(invite_code);
  SELECT count(*) INTO seen FROM public.player_guardians WHERE user_id = parent AND player_id = child;
  PERFORM pg_temp.expect('a parent invite links the named child', seen = 1);
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub', coach::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', coach, 'role', 'authenticated')::text, true);
  SET ROLE authenticated;
  BEGIN
    PERFORM public.remove_team_member(team, manager);
    PERFORM pg_temp.expect('a coach cannot remove the manager', false);
  EXCEPTION WHEN insufficient_privilege THEN
    PERFORM pg_temp.expect('a coach cannot remove the manager', true);
  END;
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub', manager::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', manager, 'role', 'authenticated')::text, true);
  SET ROLE authenticated;
  BEGIN
    PERFORM public.remove_team_member(team, manager);
    PERFORM pg_temp.expect('the last manager cannot be removed', false);
  EXCEPTION WHEN others THEN
    PERFORM pg_temp.expect('the last manager cannot be removed', SQLERRM LIKE '%one manager%');
  END;
  RESET ROLE;
END $$;
