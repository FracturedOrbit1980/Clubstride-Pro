-- ===============================================================================
-- Clubstride Pro - player login, photos, and official cards
-- 20261231121000
--
-- A player account is tied to one squad player record through a player invite.
-- Photos of minors stay pending until a linked parent or the squad manager
-- approves them. Official registration cards are written only by staff of that
-- team. Storage buckets are private; signed URLs are the only read path.
-- ===============================================================================

CREATE TABLE IF NOT EXISTS public.player_accounts (
  player_id  UUID PRIMARY KEY REFERENCES public.players(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  team_id    UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.player_photos (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id    UUID NOT NULL UNIQUE REFERENCES public.players(id) ON DELETE CASCADE,
  team_id      UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  status       TEXT NOT NULL CHECK (status IN ('pending', 'approved')),
  uploaded_by  UUID REFERENCES public.users(id) ON DELETE SET NULL,
  approved_by  UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.player_official_cards (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id    UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  team_id      UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  side         TEXT NOT NULL CHECK (side IN ('front', 'back')),
  storage_path TEXT NOT NULL,
  mime_type    TEXT NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  uploaded_by  UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (player_id, side)
);

CREATE INDEX IF NOT EXISTS player_accounts_user_idx ON public.player_accounts (user_id);
CREATE INDEX IF NOT EXISTS player_photos_team_idx ON public.player_photos (team_id);
CREATE INDEX IF NOT EXISTS player_official_cards_team_idx ON public.player_official_cards (team_id);

ALTER TABLE public.team_invites DROP CONSTRAINT IF EXISTS team_invites_role;
ALTER TABLE public.team_invites
  ADD CONSTRAINT team_invites_role CHECK (invite_role IN ('coach', 'parent', 'player'));

CREATE OR REPLACE FUNCTION private.is_linked_player(p_player UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.player_accounts a
    WHERE a.player_id = p_player AND a.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION private.player_team(p_player UUID)
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT team_id FROM public.players WHERE id = p_player AND deleted_at IS NULL;
$$;

CREATE OR REPLACE FUNCTION private.can_view_player_media(p_player UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT private.is_linked_player(p_player)
      OR public.is_guardian_of(p_player)
      OR private.is_team_staff(private.player_team(p_player));
$$;

GRANT EXECUTE ON FUNCTION private.is_linked_player(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION private.player_team(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_view_player_media(UUID) TO authenticated;

ALTER TABLE public.player_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_official_cards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "player_accounts_read" ON public.player_accounts;
CREATE POLICY "player_accounts_read" ON public.player_accounts
  FOR SELECT USING (
    user_id = auth.uid()
    OR private.is_team_staff(team_id)
    OR public.is_guardian_of(player_id)
  );

DROP POLICY IF EXISTS "player_photos_read" ON public.player_photos;
CREATE POLICY "player_photos_read" ON public.player_photos
  FOR SELECT USING (private.can_view_player_media(player_id));

DROP POLICY IF EXISTS "player_official_cards_read" ON public.player_official_cards;
CREATE POLICY "player_official_cards_read" ON public.player_official_cards
  FOR SELECT USING (private.can_view_player_media(player_id));

-- Writes go through RPCs so a player cannot approve their own photo and a parent
-- cannot upload an official card.
GRANT SELECT ON public.player_accounts, public.player_photos, public.player_official_cards TO authenticated;
REVOKE ALL ON public.player_accounts, public.player_photos, public.player_official_cards FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON public.player_accounts, public.player_photos, public.player_official_cards FROM authenticated;

-- A signed-in player sees only their own squad row, not the rest of the team.
DROP POLICY IF EXISTS "players_read_own_or_staff" ON public.players;
CREATE POLICY "players_read_own_or_staff" ON public.players
  FOR SELECT USING (
    private.is_team_staff(team_id)
    OR public.is_guardian_of(id)
    OR private.is_linked_player(id)
  );

DROP POLICY IF EXISTS "assessments_read" ON public.player_assessments;
CREATE POLICY "assessments_read" ON public.player_assessments
  FOR SELECT USING (
    private.is_team_staff(team_id)
    OR public.is_guardian_of(player_id)
    OR private.is_linked_player(player_id)
  );

DROP POLICY IF EXISTS "attendance_read" ON public.attendance;
CREATE POLICY "attendance_read" ON public.attendance
  FOR SELECT USING (
    private.is_team_staff(team_id)
    OR public.is_guardian_of(player_id)
    OR private.is_linked_player(player_id)
  );

DROP POLICY IF EXISTS "matches_read_own_or_staff" ON public.matches;
CREATE POLICY "matches_read_own_or_staff" ON public.matches
  FOR SELECT USING (
    private.is_team_staff(team_id)
    OR public.child_on_team(team_id)
    OR public.child_in_match(id)
    OR EXISTS (
      SELECT 1 FROM public.player_accounts a
      WHERE a.team_id = matches.team_id AND a.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "match_players_read_own_or_staff" ON public.match_players;
CREATE POLICY "match_players_read_own_or_staff" ON public.match_players
  FOR SELECT USING (
    private.is_team_staff(public.team_of_match(match_id))
    OR public.is_guardian_of(player_id)
    OR private.is_linked_player(player_id)
  );

DROP POLICY IF EXISTS "match_events_read_own_or_staff" ON public.match_events;
CREATE POLICY "match_events_read_own_or_staff" ON public.match_events
  FOR SELECT USING (
    private.is_team_staff(public.team_of_match(match_id))
    OR public.is_guardian_of(actor_player_id)
    OR public.is_guardian_of(second_player_id)
    OR private.is_linked_player(actor_player_id)
    OR private.is_linked_player(second_player_id)
  );

DROP POLICY IF EXISTS "invites_read_manager" ON public.team_invites;
CREATE POLICY "invites_read_manager" ON public.team_invites
  FOR SELECT USING (
    private.is_team_member(team_id, 'manager')
    OR created_by = auth.uid()
  );

-- A player login is a squad member, but the drill library is a coaching tool.
DROP POLICY IF EXISTS "drills_read_team" ON public.drills;
CREATE POLICY "drills_read_team" ON public.drills
  FOR SELECT USING (
    team_id IS NULL
    OR private.is_team_staff(team_id)
    OR public.child_on_team(team_id)
  );

-- ------------------------------------------------------------------------------
-- RPCs
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_player_invite(p_player UUID, p_expires_hours INT DEFAULT 168)
RETURNS TABLE (invite_id UUID, code TEXT, expires_at TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_team UUID;
  v_code TEXT;
  v_id UUID;
  v_expires TIMESTAMPTZ;
  v_attempt INT := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in before inviting a player.' USING ERRCODE = '42501';
  END IF;
  SELECT team_id INTO v_team FROM public.players WHERE id = p_player AND deleted_at IS NULL;
  IF v_team IS NULL THEN
    RAISE EXCEPTION 'That player is not on a squad.' USING ERRCODE = 'P0002';
  END IF;
  IF NOT (private.is_team_member(v_team, 'manager') OR public.is_guardian_of(p_player)) THEN
    RAISE EXCEPTION 'Only a manager or a linked parent can invite this player.' USING ERRCODE = '42501';
  END IF;
  IF p_expires_hours IS NULL OR p_expires_hours < 1 OR p_expires_hours > 720 THEN
    RAISE EXCEPTION 'An invite lasts between 1 hour and 30 days.' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM public.player_accounts WHERE player_id = p_player) THEN
    RAISE EXCEPTION 'This player already has a login.' USING ERRCODE = '23505';
  END IF;

  v_expires := NOW() + make_interval(hours => p_expires_hours);
  LOOP
    v_attempt := v_attempt + 1;
    v_code := private.mint_invite_code();
    BEGIN
      INSERT INTO public.team_invites (team_id, invite_role, code, created_by, expires_at, max_uses)
      VALUES (v_team, 'player', v_code, v_uid, v_expires, 1)
      RETURNING id INTO v_id;
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      IF v_attempt >= 8 THEN
        RAISE EXCEPTION 'Could not mint a unique invite code.';
      END IF;
    END;
  END LOOP;

  INSERT INTO public.team_invite_players (invite_id, player_id) VALUES (v_id, p_player);
  invite_id := v_id;
  code := v_code;
  expires_at := v_expires;
  RETURN NEXT;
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
  v_linked UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in before joining with an invite.' USING ERRCODE = '42501';
  END IF;
  IF v_code !~ '^[A-HJ-NP-Z2-9]{8}$' THEN
    RAISE EXCEPTION 'An invite code is eight characters, without I, O, 0 or 1.' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO v_invite FROM public.team_invites WHERE code = v_code FOR UPDATE;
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

  IF v_invite.invite_role = 'player' THEN
    SELECT player_id INTO v_linked FROM public.team_invite_players WHERE invite_id = v_invite.id;
    IF v_linked IS NULL THEN
      RAISE EXCEPTION 'That player invite is not tied to a squad player.' USING ERRCODE = '23514';
    END IF;
    IF EXISTS (SELECT 1 FROM public.player_accounts WHERE player_id = v_linked AND user_id <> v_uid) THEN
      RAISE EXCEPTION 'This player already has a login.' USING ERRCODE = '23505';
    END IF;
    IF EXISTS (SELECT 1 FROM public.player_accounts WHERE user_id = v_uid AND player_id <> v_linked) THEN
      RAISE EXCEPTION 'This account is already linked to another player.' USING ERRCODE = '23505';
    END IF;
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
      SELECT tip.player_id FROM public.team_invite_players tip WHERE tip.invite_id = v_invite.id
    LOOP
      INSERT INTO public.player_guardians (player_id, user_id, relationship)
      VALUES (v_player, v_uid, 'Parent')
      ON CONFLICT (player_id, user_id) DO NOTHING;
    END LOOP;
  END IF;

  IF v_invite.invite_role = 'player' THEN
    INSERT INTO public.player_accounts (player_id, user_id, team_id)
    VALUES (v_linked, v_uid, v_invite.team_id)
    ON CONFLICT (player_id) DO NOTHING;
  END IF;

  UPDATE public.team_invites SET use_count = use_count + 1 WHERE id = v_invite.id;

  SELECT name INTO v_name FROM public.teams WHERE id = v_invite.team_id;
  team_id := v_invite.team_id;
  team_name := coalesce(v_name, 'Your club');
  member_role := v_invite.invite_role;
  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_player_photo(p_player UUID, p_path TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_team UUID;
  v_status TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in before uploading a photo.' USING ERRCODE = '42501';
  END IF;
  v_team := private.player_team(p_player);
  IF v_team IS NULL THEN
    RAISE EXCEPTION 'That player is not on a squad.' USING ERRCODE = 'P0002';
  END IF;
  IF NOT (
    private.is_linked_player(p_player)
    OR public.is_guardian_of(p_player)
    OR private.is_team_staff(v_team)
  ) THEN
    RAISE EXCEPTION 'You cannot upload a photo for this player.' USING ERRCODE = '42501';
  END IF;
  IF p_path IS NULL OR p_path !~ ('^' || v_team::text || '/' || p_player::text || '/') THEN
    RAISE EXCEPTION 'The photo path does not belong to this player.' USING ERRCODE = '23514';
  END IF;

  -- A player upload waits for a parent or manager. A parent or coach upload is already trusted.
  v_status := CASE
    WHEN private.is_linked_player(p_player) AND NOT public.is_guardian_of(p_player) AND NOT private.is_team_staff(v_team)
      THEN 'pending'
    ELSE 'approved'
  END;

  INSERT INTO public.player_photos (player_id, team_id, storage_path, status, uploaded_by, approved_by)
  VALUES (p_player, v_team, p_path, v_status, v_uid, CASE WHEN v_status = 'approved' THEN v_uid ELSE NULL END)
  ON CONFLICT (player_id) DO UPDATE
    SET storage_path = EXCLUDED.storage_path,
        status = EXCLUDED.status,
        uploaded_by = EXCLUDED.uploaded_by,
        approved_by = EXCLUDED.approved_by,
        updated_at = NOW();
  RETURN v_status;
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_player_photo(p_player UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_team UUID := private.player_team(p_player);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in before approving a photo.' USING ERRCODE = '42501';
  END IF;
  IF NOT (public.is_guardian_of(p_player) OR private.is_team_member(v_team, 'manager')) THEN
    RAISE EXCEPTION 'Only a linked parent or the manager can approve this photo.' USING ERRCODE = '42501';
  END IF;
  UPDATE public.player_photos
     SET status = 'approved', approved_by = auth.uid(), updated_at = NOW()
   WHERE player_id = p_player;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'There is no photo waiting for approval.' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_player_photo(p_player UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_path TEXT;
  v_team UUID := private.player_team(p_player);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in before removing a photo.' USING ERRCODE = '42501';
  END IF;
  IF NOT (
    public.is_guardian_of(p_player)
    OR private.is_team_member(v_team, 'manager')
    OR private.is_linked_player(p_player)
  ) THEN
    RAISE EXCEPTION 'You cannot remove this photo.' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.player_photos WHERE player_id = p_player RETURNING storage_path INTO v_path;
  RETURN v_path;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_official_card(p_player UUID, p_side TEXT, p_path TEXT, p_mime TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_team UUID := private.player_team(p_player);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in before uploading an official card.' USING ERRCODE = '42501';
  END IF;
  IF NOT private.is_team_staff(v_team) THEN
    RAISE EXCEPTION 'Only a coach or manager of this team can upload the official card.' USING ERRCODE = '42501';
  END IF;
  IF p_side NOT IN ('front', 'back') THEN
    RAISE EXCEPTION 'An official card side is front or back.' USING ERRCODE = '23514';
  END IF;
  IF p_mime NOT IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf') THEN
    RAISE EXCEPTION 'Use a JPEG, PNG, WebP or PDF.' USING ERRCODE = '23514';
  END IF;
  IF p_path IS NULL OR p_path !~ ('^' || v_team::text || '/' || p_player::text || '/') THEN
    RAISE EXCEPTION 'The card path does not belong to this player.' USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.player_official_cards (player_id, team_id, side, storage_path, mime_type, uploaded_by)
  VALUES (p_player, v_team, p_side, p_path, p_mime, auth.uid())
  ON CONFLICT (player_id, side) DO UPDATE
    SET storage_path = EXCLUDED.storage_path,
        mime_type = EXCLUDED.mime_type,
        uploaded_by = EXCLUDED.uploaded_by,
        updated_at = NOW();
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_official_card(p_player UUID, p_side TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_path TEXT;
  v_team UUID := private.player_team(p_player);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in before removing an official card.' USING ERRCODE = '42501';
  END IF;
  IF NOT private.is_team_staff(v_team) THEN
    RAISE EXCEPTION 'Only a coach or manager of this team can remove the official card.' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.player_official_cards
   WHERE player_id = p_player AND side = p_side
   RETURNING storage_path INTO v_path;
  RETURN v_path;
END;
$$;

REVOKE ALL ON FUNCTION public.create_player_invite(UUID, INT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.save_player_photo(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.approve_player_photo(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.remove_player_photo(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.save_official_card(UUID, TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.remove_official_card(UUID, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.create_player_invite(UUID, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_player_photo(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_player_photo(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_player_photo(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_official_card(UUID, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_official_card(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_team_invite(TEXT) TO authenticated;

-- ------------------------------------------------------------------------------
-- Private storage. Skipped when this database has no Storage tables yet.
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NULL OR to_regclass('storage.objects') IS NULL THEN
    RAISE NOTICE 'Storage tables are not installed; bucket policies were not created.';
    RETURN;
  END IF;

  INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  VALUES
    ('player-photos', 'player-photos', false, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp']),
    ('official-cards', 'official-cards', false, 8388608, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
  ON CONFLICT (id) DO UPDATE
    SET public = false,
        file_size_limit = EXCLUDED.file_size_limit,
        allowed_mime_types = EXCLUDED.allowed_mime_types;

  EXECUTE 'DROP POLICY IF EXISTS "player_photos_insert" ON storage.objects';
  EXECUTE $p$
    CREATE POLICY "player_photos_insert" ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (
        bucket_id = 'player-photos'
        AND private.player_team(((storage.foldername(name))[2])::uuid)
            = ((storage.foldername(name))[1])::uuid
        AND private.can_view_player_media(((storage.foldername(name))[2])::uuid)
      )
  $p$;

  EXECUTE 'DROP POLICY IF EXISTS "player_photos_select" ON storage.objects';
  EXECUTE $p$
    CREATE POLICY "player_photos_select" ON storage.objects
      FOR SELECT TO authenticated
      USING (
        bucket_id = 'player-photos'
        AND private.player_team(((storage.foldername(name))[2])::uuid)
            = ((storage.foldername(name))[1])::uuid
        AND private.can_view_player_media(((storage.foldername(name))[2])::uuid)
      )
  $p$;

  EXECUTE 'DROP POLICY IF EXISTS "player_photos_delete" ON storage.objects';
  EXECUTE $p$
    CREATE POLICY "player_photos_delete" ON storage.objects
      FOR DELETE TO authenticated
      USING (
        bucket_id = 'player-photos'
        AND private.player_team(((storage.foldername(name))[2])::uuid)
            = ((storage.foldername(name))[1])::uuid
        AND (
          public.is_guardian_of(((storage.foldername(name))[2])::uuid)
          OR private.is_team_member(((storage.foldername(name))[1])::uuid, 'manager')
          OR private.is_linked_player(((storage.foldername(name))[2])::uuid)
        )
      )
  $p$;

  EXECUTE 'DROP POLICY IF EXISTS "official_cards_insert" ON storage.objects';
  EXECUTE $p$
    CREATE POLICY "official_cards_insert" ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (
        bucket_id = 'official-cards'
        AND private.is_team_staff(((storage.foldername(name))[1])::uuid)
        AND private.player_team(((storage.foldername(name))[2])::uuid)
            = ((storage.foldername(name))[1])::uuid
      )
  $p$;

  EXECUTE 'DROP POLICY IF EXISTS "official_cards_update" ON storage.objects';
  EXECUTE $p$
    CREATE POLICY "official_cards_update" ON storage.objects
      FOR UPDATE TO authenticated
      USING (
        bucket_id = 'official-cards'
        AND private.is_team_staff(((storage.foldername(name))[1])::uuid)
        AND private.player_team(((storage.foldername(name))[2])::uuid)
            = ((storage.foldername(name))[1])::uuid
      )
      WITH CHECK (
        bucket_id = 'official-cards'
        AND private.is_team_staff(((storage.foldername(name))[1])::uuid)
        AND private.player_team(((storage.foldername(name))[2])::uuid)
            = ((storage.foldername(name))[1])::uuid
      )
  $p$;

  EXECUTE 'DROP POLICY IF EXISTS "official_cards_select" ON storage.objects';
  EXECUTE $p$
    CREATE POLICY "official_cards_select" ON storage.objects
      FOR SELECT TO authenticated
      USING (
        bucket_id = 'official-cards'
        AND private.player_team(((storage.foldername(name))[2])::uuid)
            = ((storage.foldername(name))[1])::uuid
        AND private.can_view_player_media(((storage.foldername(name))[2])::uuid)
      )
  $p$;

  EXECUTE 'DROP POLICY IF EXISTS "official_cards_delete" ON storage.objects';
  EXECUTE $p$
    CREATE POLICY "official_cards_delete" ON storage.objects
      FOR DELETE TO authenticated
      USING (
        bucket_id = 'official-cards'
        AND private.is_team_staff(((storage.foldername(name))[1])::uuid)
        AND private.player_team(((storage.foldername(name))[2])::uuid)
            = ((storage.foldername(name))[1])::uuid
      )
  $p$;
END $$;
