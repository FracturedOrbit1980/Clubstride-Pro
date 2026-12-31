-- RLS checks for player login, photos, and official cards.
-- Safe to re-run: fixture rows are upserted and player-login leftovers are cleared first.

CREATE OR REPLACE FUNCTION pg_temp.expect(p_label TEXT, p_ok BOOLEAN) RETURNS VOID AS $$
BEGIN
  IF NOT p_ok THEN RAISE EXCEPTION 'FAIL %', p_label; END IF;
  RAISE NOTICE 'ok   %', p_label;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE
  manager UUID := '11111111-1111-4111-8111-111111111111';
  coach UUID := '22222222-2222-4222-8222-222222222222';
  parent UUID := '33333333-3333-4333-8333-333333333333';
  player_user UUID := '88888888-8888-4888-8888-888888888888';
  other_coach UUID := '99999999-9999-4999-8999-999999999999';
  team UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  other_team UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab';
  child UUID := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3';
  other_child UUID := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
  invite_code TEXT;
  seen INT;
  photo_path TEXT;
  card_path TEXT;
BEGIN
  INSERT INTO auth.users (id, email) VALUES
    (manager, 'manager@clubstride.test'),
    (coach, 'coach@clubstride.test'),
    (parent, 'parent@clubstride.test'),
    (player_user, 'riley@clubstride.test'),
    (other_coach, 'other@clubstride.test')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.users (id, email, first_name, last_name) VALUES
    (manager, 'manager@clubstride.test', 'Morgan', 'Manager'),
    (coach, 'coach@clubstride.test', 'Casey', 'Coach'),
    (parent, 'parent@clubstride.test', 'Pat', 'Parent'),
    (player_user, 'riley@clubstride.test', 'Riley', 'Chen'),
    (other_coach, 'other@clubstride.test', 'Other', 'Coach')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.teams (id, name, created_by) VALUES
    (team, 'Walkthrough FC', manager),
    (other_team, 'Other FC', other_coach)
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.team_members (team_id, user_id, member_role) VALUES
    (team, coach, 'coach'),
    (team, parent, 'parent'),
    (other_team, other_coach, 'coach')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.players (id, team_id, full_name, shirt_number, position_tag) VALUES
    (child, team, 'Riley Chen', 8, 'Midfielder'),
    (other_child, team, 'Sam Okonkwo', 4, 'Defender')
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.player_guardians (player_id, user_id, relationship)
  VALUES (child, parent, 'Parent')
  ON CONFLICT DO NOTHING;

  DELETE FROM public.player_official_cards WHERE player_id IN (child, other_child);
  DELETE FROM public.player_photos WHERE player_id IN (child, other_child);
  DELETE FROM public.player_accounts WHERE player_id = child OR user_id = player_user;
  DELETE FROM public.team_members WHERE user_id = player_user;
  DELETE FROM storage.objects WHERE bucket_id IN ('player-photos', 'official-cards');

  photo_path := team::text || '/' || child::text || '/photo.jpg';
  card_path := team::text || '/' || child::text || '/front.jpg';

  PERFORM set_config('request.jwt.claim.sub', parent::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', parent, 'role', 'authenticated')::text, true);
  SET ROLE authenticated;
  SELECT code INTO invite_code FROM public.create_player_invite(child, 24);
  PERFORM pg_temp.expect('a linked parent can mint a player invite', invite_code ~ '^[A-HJ-NP-Z2-9]{8}$');
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub', player_user::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', player_user, 'role', 'authenticated')::text, true);
  SET ROLE authenticated;
  PERFORM public.redeem_team_invite(invite_code);
  SELECT count(*) INTO seen FROM public.players;
  PERFORM pg_temp.expect('a player sees only their own squad row', seen = 1);
  SELECT count(*) INTO seen FROM public.players WHERE id = other_child;
  PERFORM pg_temp.expect('a player cannot read another child', seen = 0);
  PERFORM public.save_player_photo(child, photo_path);
  SELECT count(*) INTO seen FROM public.player_photos WHERE player_id = child AND status = 'pending';
  PERFORM pg_temp.expect('a player photo starts pending', seen = 1);
  BEGIN
    PERFORM public.save_official_card(child, 'front', card_path, 'image/jpeg');
    PERFORM pg_temp.expect('a player cannot upload an official card', false);
  EXCEPTION WHEN insufficient_privilege THEN
    PERFORM pg_temp.expect('a player cannot upload an official card', true);
  END;
  BEGIN
    INSERT INTO storage.objects (bucket_id, name) VALUES ('official-cards', card_path);
    PERFORM pg_temp.expect('a player cannot write an official card object', false);
  EXCEPTION WHEN insufficient_privilege THEN
    PERFORM pg_temp.expect('a player cannot write an official card object', true);
  END;
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub', parent::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', parent, 'role', 'authenticated')::text, true);
  SET ROLE authenticated;
  PERFORM public.approve_player_photo(child);
  SELECT count(*) INTO seen FROM public.player_photos WHERE player_id = child AND status = 'approved';
  PERFORM pg_temp.expect('a linked parent can approve the photo', seen = 1);
  BEGIN
    PERFORM public.save_official_card(child, 'front', card_path, 'image/jpeg');
    PERFORM pg_temp.expect('a parent cannot upload an official card', false);
  EXCEPTION WHEN insufficient_privilege THEN
    PERFORM pg_temp.expect('a parent cannot upload an official card', true);
  END;
  BEGIN
    INSERT INTO storage.objects (bucket_id, name) VALUES ('official-cards', card_path);
    PERFORM pg_temp.expect('a parent cannot write an official card object', false);
  EXCEPTION WHEN insufficient_privilege THEN
    PERFORM pg_temp.expect('a parent cannot write an official card object', true);
  END;
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub', coach::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', coach, 'role', 'authenticated')::text, true);
  SET ROLE authenticated;
  INSERT INTO storage.objects (bucket_id, name) VALUES ('official-cards', card_path);
  PERFORM public.save_official_card(child, 'front', card_path, 'image/jpeg');
  SELECT count(*) INTO seen FROM public.player_official_cards WHERE player_id = child AND side = 'front';
  PERFORM pg_temp.expect('a coach of the team can upload the official card', seen = 1);
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub', other_coach::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', other_coach, 'role', 'authenticated')::text, true);
  SET ROLE authenticated;
  SELECT count(*) INTO seen FROM public.player_official_cards WHERE player_id = child;
  PERFORM pg_temp.expect('a coach from another team cannot see the official card', seen = 0);
  SELECT count(*) INTO seen FROM storage.objects WHERE bucket_id = 'official-cards' AND name = card_path;
  PERFORM pg_temp.expect('a coach from another team cannot read the official card object', seen = 0);
  BEGIN
    PERFORM public.save_official_card(child, 'back', team::text || '/' || child::text || '/back.jpg', 'image/jpeg');
    PERFORM pg_temp.expect('a coach from another team cannot upload the official card', false);
  EXCEPTION WHEN insufficient_privilege THEN
    PERFORM pg_temp.expect('a coach from another team cannot upload the official card', true);
  END;
  BEGIN
    INSERT INTO storage.objects (bucket_id, name) VALUES ('official-cards', team::text || '/' || child::text || '/back.jpg');
    PERFORM pg_temp.expect('a coach from another team cannot write the official card object', false);
  EXCEPTION WHEN insufficient_privilege THEN
    PERFORM pg_temp.expect('a coach from another team cannot write the official card object', true);
  END;
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub', player_user::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', player_user, 'role', 'authenticated')::text, true);
  SET ROLE authenticated;
  SELECT count(*) INTO seen FROM public.player_official_cards WHERE player_id = child;
  PERFORM pg_temp.expect('the player can view their official card', seen = 1);
  SELECT count(*) INTO seen FROM storage.objects WHERE bucket_id = 'official-cards' AND name = card_path;
  PERFORM pg_temp.expect('the player can read their official card object', seen = 1);
  RESET ROLE;
END $$;
