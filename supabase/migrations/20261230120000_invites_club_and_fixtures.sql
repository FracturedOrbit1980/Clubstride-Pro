-- ===============================================================================
-- Clubstride Pro - invites, club management, and fixture details
-- 20261230120000
--
-- A manager could already read seats and family links, but could not invite a coach
-- or a parent, change a seat, or move a child. Those writes go through SECURITY
-- DEFINER RPCs so the client never gets a broad INSERT on team_members or
-- player_guardians.
--
-- Helpers on the applied database live in schema `private`. This file creates that
-- schema and wrappers when they are missing, so a fresh local database that applied
-- the public-qualified baseline can still run later migrations and these RPCs.
-- ===============================================================================

CREATE SCHEMA IF NOT EXISTS private;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'private' AND p.proname = 'is_team_member'
  ) THEN
    CREATE FUNCTION private.is_team_member(p_team UUID, p_role public.team_member_role DEFAULT NULL)
    RETURNS BOOLEAN
    LANGUAGE sql
    STABLE
    SECURITY DEFINER
    SET search_path = public, pg_temp
    AS $fn$
      SELECT EXISTS (
        SELECT 1 FROM public.team_members m
        WHERE m.team_id = p_team
          AND m.user_id = auth.uid()
          AND (p_role IS NULL OR m.member_role = p_role)
      );
    $fn$;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'private' AND p.proname = 'is_team_staff'
  ) THEN
    CREATE FUNCTION private.is_team_staff(p_team UUID)
    RETURNS BOOLEAN
    LANGUAGE sql
    STABLE
    SECURITY DEFINER
    SET search_path = public, pg_temp
    AS $fn$
      SELECT private.is_team_member(p_team, 'manager') OR private.is_team_member(p_team, 'coach');
    $fn$;
  END IF;
END $$;

GRANT USAGE ON SCHEMA private TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_team_member(UUID, public.team_member_role) TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_team_staff(UUID) TO authenticated;

-- ------------------------------------------------------------------------------
-- Fixture details the Pro match-day screen records
-- ------------------------------------------------------------------------------
ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS kickoff_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS venue TEXT,
  ADD COLUMN IF NOT EXISTS home_away TEXT;

DO $$ BEGIN
  ALTER TABLE public.matches
    ADD CONSTRAINT matches_home_away_check CHECK (home_away IS NULL OR home_away IN ('home', 'away'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.matches
    ADD CONSTRAINT matches_venue_length CHECK (venue IS NULL OR length(trim(venue)) <= 120);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ------------------------------------------------------------------------------
-- Invites
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.team_invites (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id     UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  invite_role public.team_member_role NOT NULL,
  code        TEXT NOT NULL UNIQUE,
  created_by  UUID REFERENCES public.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  expires_at  TIMESTAMPTZ NOT NULL,
  max_uses    INT NOT NULL DEFAULT 1 CHECK (max_uses >= 1),
  use_count   INT NOT NULL DEFAULT 0 CHECK (use_count >= 0),
  revoked_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT team_invites_role CHECK (invite_role IN ('coach', 'parent')),
  CONSTRAINT team_invites_code_shape CHECK (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  CONSTRAINT team_invites_uses CHECK (use_count <= max_uses)
);

CREATE TABLE IF NOT EXISTS public.team_invite_players (
  invite_id UUID NOT NULL REFERENCES public.team_invites(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  PRIMARY KEY (invite_id, player_id)
);

CREATE INDEX IF NOT EXISTS team_invites_team_idx ON public.team_invites (team_id, created_at DESC);
CREATE INDEX IF NOT EXISTS team_invite_players_player_idx ON public.team_invite_players (player_id);

ALTER TABLE public.team_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_invite_players ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "invites_read_manager" ON public.team_invites;
CREATE POLICY "invites_read_manager" ON public.team_invites
  FOR SELECT USING (private.is_team_member(team_id, 'manager'));

DROP POLICY IF EXISTS "invite_players_read_manager" ON public.team_invite_players;
CREATE POLICY "invite_players_read_manager" ON public.team_invite_players
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.team_invites i
      WHERE i.id = invite_id AND private.is_team_member(i.team_id, 'manager')
    )
  );

GRANT SELECT ON public.team_invites, public.team_invite_players TO authenticated;
REVOKE ALL ON public.team_invites, public.team_invite_players FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON public.team_invites, public.team_invite_players FROM authenticated;

-- Privileged seat and family writes go through the RPCs below. A manager who still
-- holds the old INSERT/UPDATE policies could skip the last-manager guard.
DROP POLICY IF EXISTS "members_insert_manager" ON public.team_members;
DROP POLICY IF EXISTS "members_update_manager" ON public.team_members;
DROP POLICY IF EXISTS "members_delete_self_or_manager" ON public.team_members;
DROP POLICY IF EXISTS "members_delete_self" ON public.team_members;
CREATE POLICY "members_delete_self" ON public.team_members
  FOR DELETE USING (user_id = auth.uid() AND member_role <> 'manager');

DROP POLICY IF EXISTS "guardians_staff_write" ON public.player_guardians;

-- ------------------------------------------------------------------------------
-- Invite code minting
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mint_invite_code()
RETURNS TEXT
LANGUAGE plpgsql
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  alphabet CONSTANT TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes BYTEA := gen_random_bytes(8);
  code TEXT := '';
  i INT;
BEGIN
  FOR i IN 0..7 LOOP
    code := code || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  END LOOP;
  RETURN code;
END;
$$;

-- ------------------------------------------------------------------------------
-- RPCs
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_team_invite(
  p_team UUID,
  p_role public.team_member_role,
  p_player_ids UUID[] DEFAULT '{}'::UUID[],
  p_expires_hours INT DEFAULT 168
)
RETURNS TABLE (invite_id UUID, code TEXT, expires_at TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_code TEXT;
  v_id UUID;
  v_expires TIMESTAMPTZ;
  v_player UUID;
  v_attempt INT := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in before creating an invite.' USING ERRCODE = '42501';
  END IF;
  IF NOT private.is_team_member(p_team, 'manager') THEN
    RAISE EXCEPTION 'Only a manager can invite someone to this squad.' USING ERRCODE = '42501';
  END IF;
  IF p_role NOT IN ('coach', 'parent') THEN
    RAISE EXCEPTION 'Invite a coach or a parent.' USING ERRCODE = '23514';
  END IF;
  IF p_expires_hours IS NULL OR p_expires_hours < 1 OR p_expires_hours > 720 THEN
    RAISE EXCEPTION 'An invite lasts between 1 hour and 30 days.' USING ERRCODE = '23514';
  END IF;
  IF p_role = 'parent' AND (p_player_ids IS NULL OR coalesce(array_length(p_player_ids, 1), 0) = 0) THEN
    RAISE EXCEPTION 'Pick the child or children this parent can see.' USING ERRCODE = '23514';
  END IF;
  IF p_role = 'coach' AND coalesce(array_length(p_player_ids, 1), 0) > 0 THEN
    RAISE EXCEPTION 'A coach invite does not link children.' USING ERRCODE = '23514';
  END IF;

  IF p_role = 'parent' THEN
    FOREACH v_player IN ARRAY p_player_ids LOOP
      IF NOT EXISTS (
        SELECT 1 FROM public.players p
        WHERE p.id = v_player AND p.team_id = p_team AND p.deleted_at IS NULL
      ) THEN
        RAISE EXCEPTION 'Every linked child must be on this squad.' USING ERRCODE = '23514';
      END IF;
    END LOOP;
  END IF;

  v_expires := NOW() + make_interval(hours => p_expires_hours);
  LOOP
    v_attempt := v_attempt + 1;
    v_code := private.mint_invite_code();
    BEGIN
      INSERT INTO public.team_invites (team_id, invite_role, code, created_by, expires_at, max_uses)
      VALUES (p_team, p_role, v_code, v_uid, v_expires, 1)
      RETURNING id INTO v_id;
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      IF v_attempt >= 8 THEN
        RAISE EXCEPTION 'Could not mint a unique invite code.';
      END IF;
    END;
  END LOOP;

  IF p_role = 'parent' THEN
    INSERT INTO public.team_invite_players (invite_id, player_id)
    SELECT DISTINCT v_id, player_id FROM unnest(p_player_ids) AS player_id;
  END IF;

  invite_id := v_id;
  code := v_code;
  expires_at := v_expires;
  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_team_invite(p_invite UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_team UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in before revoking an invite.' USING ERRCODE = '42501';
  END IF;
  SELECT team_id INTO v_team FROM public.team_invites WHERE id = p_invite;
  IF v_team IS NULL THEN
    RAISE EXCEPTION 'That invite is not on file.' USING ERRCODE = 'P0002';
  END IF;
  IF NOT private.is_team_member(v_team, 'manager') THEN
    RAISE EXCEPTION 'Only a manager can revoke this invite.' USING ERRCODE = '42501';
  END IF;
  UPDATE public.team_invites
     SET revoked_at = coalesce(revoked_at, NOW())
   WHERE id = p_invite;
END;
$$;

CREATE OR REPLACE FUNCTION public.redeem_team_invite(p_code TEXT)
RETURNS TABLE (team_id UUID, team_name TEXT, member_role public.team_member_role)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_code TEXT := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_invite public.team_invites%ROWTYPE;
  v_name TEXT;
  v_player UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in before joining with an invite.' USING ERRCODE = '42501';
  END IF;
  IF v_code !~ '^[A-HJ-NP-Z2-9]{8}$' THEN
    RAISE EXCEPTION 'An invite code is eight characters, without I, O, 0 or 1.' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO v_invite
    FROM public.team_invites
   WHERE code = v_code
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'That invite code is not valid.' USING ERRCODE = 'P0002';
  END IF;
  IF v_invite.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'That invite has been revoked.' USING ERRCODE = '42501';
  END IF;
  IF v_invite.expires_at <= NOW() THEN
    RAISE EXCEPTION 'That invite has expired.' USING ERRCODE = '42501';
  END IF;
  IF v_invite.use_count >= v_invite.max_uses THEN
    RAISE EXCEPTION 'That invite has already been used.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.team_members (team_id, user_id, member_role)
  SELECT v_invite.team_id, v_uid, v_invite.invite_role
  WHERE NOT EXISTS (
    SELECT 1 FROM public.team_members m
    WHERE m.team_id = v_invite.team_id
      AND m.user_id = v_uid
      AND m.member_role = v_invite.invite_role
  );

  IF v_invite.invite_role = 'parent' THEN
    FOR v_player IN
      SELECT player_id FROM public.team_invite_players WHERE invite_id = v_invite.id
    LOOP
      INSERT INTO public.player_guardians (player_id, user_id, relationship)
      VALUES (v_player, v_uid, 'Parent')
      ON CONFLICT (player_id, user_id) DO NOTHING;
    END LOOP;
  END IF;

  UPDATE public.team_invites
     SET use_count = use_count + 1
   WHERE id = v_invite.id;

  SELECT name INTO v_name FROM public.teams WHERE id = v_invite.team_id;
  team_id := v_invite.team_id;
  team_name := coalesce(v_name, 'Your club');
  member_role := v_invite.invite_role;
  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_team_member_role(
  p_team UUID,
  p_user UUID,
  p_role public.team_member_role
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_managers INT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in before changing a seat.' USING ERRCODE = '42501';
  END IF;
  IF NOT private.is_team_member(p_team, 'manager') THEN
    RAISE EXCEPTION 'Only a manager can change a seat.' USING ERRCODE = '42501';
  END IF;
  IF p_role NOT IN ('manager', 'coach', 'parent') THEN
    RAISE EXCEPTION 'A seat is manager, coach or parent.' USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.team_members WHERE team_id = p_team AND user_id = p_user
  ) THEN
    RAISE EXCEPTION 'That account is not on this squad.' USING ERRCODE = 'P0002';
  END IF;

  SELECT count(*) INTO v_managers
    FROM public.team_members
   WHERE team_id = p_team AND member_role = 'manager';

  IF p_user = v_uid AND p_role <> 'manager' AND v_managers <= 1 THEN
    RAISE EXCEPTION 'Hand the squad to another manager before leaving the manager seat.'
      USING ERRCODE = '45001';
  END IF;

  IF p_role = 'manager' THEN
    -- One manager per squad: promoting someone else hands the seat over.
    UPDATE public.team_members
       SET member_role = 'coach'
     WHERE team_id = p_team
       AND member_role = 'manager'
       AND user_id <> p_user;
  END IF;

  DELETE FROM public.team_members
   WHERE team_id = p_team AND user_id = p_user AND member_role <> p_role;

  INSERT INTO public.team_members (team_id, user_id, member_role)
  VALUES (p_team, p_user, p_role)
  ON CONFLICT (team_id, user_id, member_role) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_team_member(p_team UUID, p_user UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_managers INT;
  v_is_manager BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in before removing a seat.' USING ERRCODE = '42501';
  END IF;
  IF NOT private.is_team_member(p_team, 'manager') THEN
    RAISE EXCEPTION 'Only a manager can remove a seat.' USING ERRCODE = '42501';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.team_members
     WHERE team_id = p_team AND user_id = p_user AND member_role = 'manager'
  ) INTO v_is_manager;

  SELECT count(*) INTO v_managers
    FROM public.team_members
   WHERE team_id = p_team AND member_role = 'manager';

  IF v_is_manager AND v_managers <= 1 THEN
    RAISE EXCEPTION 'A squad keeps one manager. Appoint a replacement first.'
      USING ERRCODE = '45001';
  END IF;

  DELETE FROM public.player_guardians g
   USING public.players p
   WHERE g.player_id = p.id
     AND p.team_id = p_team
     AND g.user_id = p_user;

  DELETE FROM public.team_members
   WHERE team_id = p_team AND user_id = p_user;
END;
$$;

CREATE OR REPLACE FUNCTION public.link_player_guardian(
  p_player UUID,
  p_user UUID,
  p_relationship TEXT DEFAULT 'Parent'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_team UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in before linking a family.' USING ERRCODE = '42501';
  END IF;
  SELECT team_id INTO v_team FROM public.players WHERE id = p_player AND deleted_at IS NULL;
  IF v_team IS NULL THEN
    RAISE EXCEPTION 'That child is not on a squad.' USING ERRCODE = 'P0002';
  END IF;
  IF NOT private.is_team_member(v_team, 'manager') THEN
    RAISE EXCEPTION 'Only a manager can link a family.' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.team_members WHERE team_id = v_team AND user_id = p_user
  ) THEN
    RAISE EXCEPTION 'Invite that account to the squad before linking a child.' USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.team_members (team_id, user_id, member_role)
  VALUES (v_team, p_user, 'parent')
  ON CONFLICT (team_id, user_id, member_role) DO NOTHING;

  INSERT INTO public.player_guardians (player_id, user_id, relationship)
  VALUES (p_player, p_user, nullif(trim(p_relationship), ''))
  ON CONFLICT (player_id, user_id) DO UPDATE
    SET relationship = EXCLUDED.relationship;
END;
$$;

CREATE OR REPLACE FUNCTION public.unlink_player_guardian(p_link UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_team UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in before unlinking a family.' USING ERRCODE = '42501';
  END IF;
  SELECT p.team_id INTO v_team
    FROM public.player_guardians g
    JOIN public.players p ON p.id = g.player_id
   WHERE g.id = p_link;
  IF v_team IS NULL THEN
    RAISE EXCEPTION 'That family link is not on file.' USING ERRCODE = 'P0002';
  END IF;
  IF NOT private.is_team_member(v_team, 'manager') THEN
    RAISE EXCEPTION 'Only a manager can unlink a family.' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.player_guardians WHERE id = p_link;
END;
$$;

CREATE OR REPLACE FUNCTION public.move_player_to_team(p_player UUID, p_to_team UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_from UUID;
  v_shirt INT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in before moving a child.' USING ERRCODE = '42501';
  END IF;
  SELECT team_id, shirt_number INTO v_from, v_shirt
    FROM public.players
   WHERE id = p_player AND deleted_at IS NULL;
  IF v_from IS NULL THEN
    RAISE EXCEPTION 'That child is not on a squad.' USING ERRCODE = 'P0002';
  END IF;
  IF v_from = p_to_team THEN
    RAISE EXCEPTION 'That child is already on this squad.' USING ERRCODE = '23514';
  END IF;
  IF NOT private.is_team_member(v_from, 'manager') OR NOT private.is_team_member(p_to_team, 'manager') THEN
    RAISE EXCEPTION 'Move a child only between squads you manage.' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.players
     WHERE team_id = p_to_team AND shirt_number = v_shirt AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Shirt number % is already taken on the other squad.', v_shirt
      USING ERRCODE = '23505';
  END IF;

  UPDATE public.players
     SET team_id = p_to_team, updated_at = NOW()
   WHERE id = p_player;
END;
$$;

REVOKE ALL ON FUNCTION public.create_team_invite(UUID, public.team_member_role, UUID[], INT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.revoke_team_invite(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.redeem_team_invite(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_team_member_role(UUID, UUID, public.team_member_role) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.remove_team_member(UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.link_player_guardian(UUID, UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.unlink_player_guardian(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.move_player_to_team(UUID, UUID) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.create_team_invite(UUID, public.team_member_role, UUID[], INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_team_invite(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_team_invite(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_team_member_role(UUID, UUID, public.team_member_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_team_member(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.link_player_guardian(UUID, UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unlink_player_guardian(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.move_player_to_team(UUID, UUID) TO authenticated;
