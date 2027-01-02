-- Club isolation and parent consent for a child player login.
-- Hosted project qvslyhnwpdxqfzmjajki stays untouched until Robert asks to apply this.

CREATE TABLE IF NOT EXISTS public.clubs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.club_squads (
  club_id UUID NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  team_id UUID NOT NULL UNIQUE REFERENCES public.teams(id) ON DELETE CASCADE,
  PRIMARY KEY (club_id, team_id)
);

ALTER TABLE public.clubs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.club_squads ENABLE ROW LEVEL SECURITY;

-- One club per manager. A later squad founded by the same manager joins that club.
INSERT INTO public.clubs (name, created_by)
SELECT min(t.name), m.user_id
FROM public.team_members m
JOIN public.teams t ON t.id = m.team_id
WHERE m.member_role = 'manager'
  AND NOT EXISTS (SELECT 1 FROM public.clubs c WHERE c.created_by = m.user_id)
GROUP BY m.user_id;

INSERT INTO public.club_squads (club_id, team_id)
SELECT c.id, m.team_id
FROM public.clubs c
JOIN public.team_members m ON m.user_id = c.created_by AND m.member_role = 'manager'
ON CONFLICT (team_id) DO NOTHING;

INSERT INTO public.clubs (name, created_by)
SELECT t.name, t.created_by
FROM public.teams t
WHERE NOT EXISTS (SELECT 1 FROM public.club_squads s WHERE s.team_id = t.id);

INSERT INTO public.club_squads (club_id, team_id)
SELECT c.id, t.id
FROM public.teams t
JOIN public.clubs c ON c.created_by IS NOT DISTINCT FROM t.created_by AND c.name = t.name
WHERE NOT EXISTS (SELECT 1 FROM public.club_squads s WHERE s.team_id = t.id)
ON CONFLICT (team_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.attach_team_to_club()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_club UUID;
BEGIN
  SELECT s.club_id INTO v_club
  FROM public.club_squads s
  JOIN public.team_members m ON m.team_id = s.team_id
  WHERE m.user_id = NEW.created_by AND m.member_role = 'manager'
  LIMIT 1;

  IF v_club IS NULL THEN
    SELECT id INTO v_club FROM public.clubs WHERE created_by = NEW.created_by ORDER BY created_at LIMIT 1;
  END IF;

  IF v_club IS NULL THEN
    INSERT INTO public.clubs (name, created_by) VALUES (NEW.name, NEW.created_by) RETURNING id INTO v_club;
  END IF;

  INSERT INTO public.club_squads (club_id, team_id) VALUES (v_club, NEW.id)
  ON CONFLICT (team_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS teams_attach_club ON public.teams;
CREATE TRIGGER teams_attach_club
  AFTER INSERT ON public.teams
  FOR EACH ROW EXECUTE FUNCTION public.attach_team_to_club();

ALTER TABLE public.club_members ADD COLUMN IF NOT EXISTS club_id UUID REFERENCES public.clubs(id);
ALTER TABLE public.club_teams ADD COLUMN IF NOT EXISTS club_id UUID REFERENCES public.clubs(id);
ALTER TABLE public.club_fee_items ADD COLUMN IF NOT EXISTS club_id UUID REFERENCES public.clubs(id);
ALTER TABLE public.club_member_medical ADD COLUMN IF NOT EXISTS club_id UUID REFERENCES public.clubs(id);
ALTER TABLE public.club_ledger ADD COLUMN IF NOT EXISTS club_id UUID REFERENCES public.clubs(id);
ALTER TABLE public.club_team_assistants ADD COLUMN IF NOT EXISTS club_id UUID REFERENCES public.clubs(id);
ALTER TABLE public.club_coach_licences ADD COLUMN IF NOT EXISTS club_id UUID REFERENCES public.clubs(id);

UPDATE public.club_members member
SET club_id = squad.club_id
FROM public.club_squads squad
WHERE member.club_id IS NULL AND member.team_id = squad.team_id;

UPDATE public.club_teams team
SET club_id = member.club_id
FROM public.club_members member
WHERE team.club_id IS NULL AND team.head_coach_id = member.id AND member.club_id IS NOT NULL;

UPDATE public.club_member_medical medical
SET club_id = member.club_id
FROM public.club_members member
WHERE medical.club_id IS NULL AND medical.member_id = member.id;

UPDATE public.club_ledger entry
SET club_id = member.club_id
FROM public.club_members member
WHERE entry.club_id IS NULL AND entry.member_id = member.id;

UPDATE public.club_team_assistants assistant
SET club_id = team.club_id
FROM public.club_teams team
WHERE assistant.club_id IS NULL AND assistant.team_id = team.id;

UPDATE public.club_coach_licences licence
SET club_id = member.club_id
FROM public.club_members member
WHERE licence.club_id IS NULL AND licence.member_id = member.id;

-- Rows that still have no club get one holding club, so club_id can be required.
INSERT INTO public.clubs (name)
SELECT 'Unassigned club records'
WHERE EXISTS (SELECT 1 FROM public.club_members WHERE club_id IS NULL)
   OR EXISTS (SELECT 1 FROM public.club_teams WHERE club_id IS NULL)
   OR EXISTS (SELECT 1 FROM public.club_fee_items WHERE club_id IS NULL)
   OR EXISTS (SELECT 1 FROM public.club_member_medical WHERE club_id IS NULL)
   OR EXISTS (SELECT 1 FROM public.club_ledger WHERE club_id IS NULL)
   OR EXISTS (SELECT 1 FROM public.club_team_assistants WHERE club_id IS NULL)
   OR EXISTS (SELECT 1 FROM public.club_coach_licences WHERE club_id IS NULL);

UPDATE public.club_members SET club_id = (SELECT id FROM public.clubs WHERE name = 'Unassigned club records' ORDER BY created_at DESC LIMIT 1) WHERE club_id IS NULL;
UPDATE public.club_teams SET club_id = (SELECT id FROM public.clubs WHERE name = 'Unassigned club records' ORDER BY created_at DESC LIMIT 1) WHERE club_id IS NULL;
UPDATE public.club_fee_items SET club_id = (SELECT id FROM public.clubs WHERE name = 'Unassigned club records' ORDER BY created_at DESC LIMIT 1) WHERE club_id IS NULL;
UPDATE public.club_member_medical SET club_id = (SELECT id FROM public.clubs WHERE name = 'Unassigned club records' ORDER BY created_at DESC LIMIT 1) WHERE club_id IS NULL;
UPDATE public.club_ledger SET club_id = (SELECT id FROM public.clubs WHERE name = 'Unassigned club records' ORDER BY created_at DESC LIMIT 1) WHERE club_id IS NULL;
UPDATE public.club_team_assistants SET club_id = (SELECT id FROM public.clubs WHERE name = 'Unassigned club records' ORDER BY created_at DESC LIMIT 1) WHERE club_id IS NULL;
UPDATE public.club_coach_licences SET club_id = (SELECT id FROM public.clubs WHERE name = 'Unassigned club records' ORDER BY created_at DESC LIMIT 1) WHERE club_id IS NULL;

ALTER TABLE public.club_members ALTER COLUMN club_id SET NOT NULL;
ALTER TABLE public.club_teams ALTER COLUMN club_id SET NOT NULL;
ALTER TABLE public.club_fee_items ALTER COLUMN club_id SET NOT NULL;
ALTER TABLE public.club_member_medical ALTER COLUMN club_id SET NOT NULL;
ALTER TABLE public.club_ledger ALTER COLUMN club_id SET NOT NULL;
ALTER TABLE public.club_team_assistants ALTER COLUMN club_id SET NOT NULL;
ALTER TABLE public.club_coach_licences ALTER COLUMN club_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS club_members_club_idx ON public.club_members (club_id);
CREATE INDEX IF NOT EXISTS club_teams_club_idx ON public.club_teams (club_id);
CREATE INDEX IF NOT EXISTS club_fee_items_club_idx ON public.club_fee_items (club_id);
CREATE INDEX IF NOT EXISTS club_ledger_club_idx ON public.club_ledger (club_id);

CREATE OR REPLACE FUNCTION private.is_club_manager(p_club UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.club_squads squad
    JOIN public.team_members seat ON seat.team_id = squad.team_id
    WHERE squad.club_id = p_club
      AND seat.user_id = auth.uid()
      AND seat.member_role = 'manager'
  );
$$;

CREATE OR REPLACE FUNCTION private.is_club_staff(p_club UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.club_squads squad
    JOIN public.team_members seat ON seat.team_id = squad.team_id
    WHERE squad.club_id = p_club
      AND seat.user_id = auth.uid()
      AND seat.member_role IN ('manager', 'coach')
  );
$$;

GRANT EXECUTE ON FUNCTION private.is_club_manager(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_club_staff(UUID) TO authenticated;

DROP POLICY IF EXISTS clubs_member_read ON public.clubs;
CREATE POLICY clubs_member_read ON public.clubs
  FOR SELECT TO authenticated
  USING (private.is_club_staff(id) OR created_by = (SELECT auth.uid()));

DROP POLICY IF EXISTS club_squads_staff_read ON public.club_squads;
CREATE POLICY club_squads_staff_read ON public.club_squads
  FOR SELECT TO authenticated
  USING (private.is_club_staff(club_id));

DROP POLICY IF EXISTS club_members_manager ON public.club_members;
CREATE POLICY club_members_manager ON public.club_members
  FOR ALL TO authenticated
  USING (private.is_club_manager(club_id))
  WITH CHECK (private.is_club_manager(club_id));

DROP POLICY IF EXISTS club_members_coach_read ON public.club_members;
CREATE POLICY club_members_coach_read ON public.club_members
  FOR SELECT TO authenticated
  USING (private.is_club_staff(club_id));

DROP POLICY IF EXISTS club_medical_manager ON public.club_member_medical;
CREATE POLICY club_medical_manager ON public.club_member_medical
  FOR ALL TO authenticated
  USING (private.is_club_manager(club_id))
  WITH CHECK (private.is_club_manager(club_id));

DROP POLICY IF EXISTS club_medical_coach_read ON public.club_member_medical;
CREATE POLICY club_medical_coach_read ON public.club_member_medical
  FOR SELECT TO authenticated
  USING (private.is_club_staff(club_id));

DROP POLICY IF EXISTS club_ledger_manager ON public.club_ledger;
CREATE POLICY club_ledger_manager ON public.club_ledger
  FOR ALL TO authenticated
  USING (private.is_club_manager(club_id))
  WITH CHECK (private.is_club_manager(club_id));

DROP POLICY IF EXISTS club_teams_staff_read ON public.club_teams;
CREATE POLICY club_teams_staff_read ON public.club_teams
  FOR SELECT TO authenticated
  USING (private.is_club_staff(club_id));

DROP POLICY IF EXISTS club_teams_manager_write ON public.club_teams;
CREATE POLICY club_teams_manager_write ON public.club_teams
  FOR ALL TO authenticated
  USING (private.is_club_manager(club_id))
  WITH CHECK (private.is_club_manager(club_id));

DROP POLICY IF EXISTS club_fees_manager ON public.club_fee_items;
CREATE POLICY club_fees_manager ON public.club_fee_items
  FOR ALL TO authenticated
  USING (private.is_club_manager(club_id))
  WITH CHECK (private.is_club_manager(club_id));

DROP POLICY IF EXISTS club_assistants_manager ON public.club_team_assistants;
CREATE POLICY club_assistants_manager ON public.club_team_assistants
  FOR ALL TO authenticated
  USING (private.is_club_manager(club_id))
  WITH CHECK (private.is_club_manager(club_id));

DROP POLICY IF EXISTS club_licences_manager ON public.club_coach_licences;
CREATE POLICY club_licences_manager ON public.club_coach_licences
  FOR ALL TO authenticated
  USING (private.is_club_manager(club_id))
  WITH CHECK (private.is_club_manager(club_id));

GRANT SELECT ON public.clubs, public.club_squads TO authenticated;

CREATE OR REPLACE FUNCTION public.fill_club_id_from_squad()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.club_id IS NULL AND NEW.team_id IS NOT NULL THEN
    SELECT club_id INTO NEW.club_id FROM public.club_squads WHERE team_id = NEW.team_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.fill_club_id_from_member()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.club_id IS NULL THEN
    SELECT club_id INTO NEW.club_id FROM public.club_members WHERE id = NEW.member_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS club_members_fill_club ON public.club_members;
CREATE TRIGGER club_members_fill_club BEFORE INSERT OR UPDATE ON public.club_members
  FOR EACH ROW EXECUTE FUNCTION public.fill_club_id_from_squad();

DROP TRIGGER IF EXISTS club_medical_fill_club ON public.club_member_medical;
CREATE TRIGGER club_medical_fill_club BEFORE INSERT OR UPDATE ON public.club_member_medical
  FOR EACH ROW EXECUTE FUNCTION public.fill_club_id_from_member();

DROP TRIGGER IF EXISTS club_ledger_fill_club ON public.club_ledger;
CREATE TRIGGER club_ledger_fill_club BEFORE INSERT OR UPDATE ON public.club_ledger
  FOR EACH ROW EXECUTE FUNCTION public.fill_club_id_from_member();

-- Child player login consent. Under 13, or no date of birth on file, needs a parent.
ALTER TABLE public.players ADD COLUMN IF NOT EXISTS date_of_birth DATE;
ALTER TABLE public.player_accounts ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS public.player_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  guardian_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  consent_version TEXT NOT NULL,
  consented_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  withdrawn_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.player_login_requests (
  player_id UUID PRIMARY KEY REFERENCES public.players(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('waiting', 'approved', 'withdrawn')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS player_consents_one_active
  ON public.player_consents (player_id) WHERE withdrawn_at IS NULL;

ALTER TABLE public.player_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_login_requests ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION private.player_needs_consent(p_player UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT coalesce(
    (
      SELECT coalesce(p.date_of_birth, m.date_of_birth) IS NULL
        OR coalesce(p.date_of_birth, m.date_of_birth) > (CURRENT_DATE - INTERVAL '13 years')
      FROM public.players p
      LEFT JOIN public.club_members m ON m.squad_player_id = p.id
      WHERE p.id = p_player
      LIMIT 1
    ),
    true
  );
$$;

CREATE OR REPLACE FUNCTION private.has_active_consent(p_player UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.player_consents
    WHERE player_id = p_player AND withdrawn_at IS NULL
  );
$$;

CREATE OR REPLACE FUNCTION private.is_linked_player(p_player UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.player_accounts a
    WHERE a.player_id = p_player AND a.user_id = auth.uid() AND a.active
  );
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
    IF private.player_needs_consent(v_linked) AND NOT private.has_active_consent(v_linked) THEN
      INSERT INTO public.player_login_requests (player_id, user_id, team_id, status)
      VALUES (v_linked, v_uid, v_invite.team_id, 'waiting')
      ON CONFLICT (player_id) DO UPDATE
        SET user_id = EXCLUDED.user_id, status = 'waiting';
    ELSE
      INSERT INTO public.player_accounts (player_id, user_id, team_id, active)
      VALUES (v_linked, v_uid, v_invite.team_id, true)
      ON CONFLICT (player_id) DO UPDATE SET active = true, user_id = EXCLUDED.user_id;
    END IF;
  END IF;

  UPDATE public.team_invites SET use_count = use_count + 1 WHERE id = v_invite.id;

  SELECT name INTO v_name FROM public.teams WHERE id = v_invite.team_id;
  team_id := v_invite.team_id;
  team_name := coalesce(v_name, 'Your club');
  member_role := v_invite.invite_role;
  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.give_player_consent(p_player UUID, p_version TEXT, p_date_of_birth DATE DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_request public.player_login_requests%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in before giving consent.' USING ERRCODE = '42501';
  END IF;
  IF NOT public.is_guardian_of(p_player) THEN
    RAISE EXCEPTION 'Only a linked parent can approve this player login.' USING ERRCODE = '42501';
  END IF;
  IF p_version IS NULL OR length(trim(p_version)) = 0 THEN
    RAISE EXCEPTION 'The consent version is missing.' USING ERRCODE = '23514';
  END IF;

  IF p_date_of_birth IS NOT NULL THEN
    UPDATE public.players SET date_of_birth = p_date_of_birth WHERE id = p_player;
  END IF;

  INSERT INTO public.player_consents (player_id, guardian_id, consent_version)
  VALUES (p_player, v_uid, trim(p_version));

  SELECT * INTO v_request FROM public.player_login_requests WHERE player_id = p_player;
  IF FOUND THEN
    INSERT INTO public.player_accounts (player_id, user_id, team_id, active)
    VALUES (v_request.player_id, v_request.user_id, v_request.team_id, true)
    ON CONFLICT (player_id) DO UPDATE SET active = true, user_id = EXCLUDED.user_id;
    UPDATE public.player_login_requests SET status = 'approved' WHERE player_id = p_player;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.withdraw_player_consent(p_player UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in before withdrawing consent.' USING ERRCODE = '42501';
  END IF;
  IF NOT public.is_guardian_of(p_player) THEN
    RAISE EXCEPTION 'Only a linked parent can withdraw this consent.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.player_consents
     SET withdrawn_at = now()
   WHERE player_id = p_player AND withdrawn_at IS NULL;

  UPDATE public.player_accounts SET active = false WHERE player_id = p_player;
  UPDATE public.player_login_requests SET status = 'withdrawn' WHERE player_id = p_player;
END;
$$;

CREATE OR REPLACE FUNCTION public.player_login_state()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM public.player_accounts WHERE user_id = auth.uid() AND active) THEN 'active'
    WHEN EXISTS (SELECT 1 FROM public.player_login_requests WHERE user_id = auth.uid() AND status = 'waiting') THEN 'waiting'
    WHEN EXISTS (SELECT 1 FROM public.player_accounts WHERE user_id = auth.uid() AND NOT active) THEN 'disabled'
    ELSE 'none'
  END;
$$;

DROP POLICY IF EXISTS player_consents_read ON public.player_consents;
CREATE POLICY player_consents_read ON public.player_consents
  FOR SELECT TO authenticated
  USING (
    guardian_id = (SELECT auth.uid())
    OR public.is_guardian_of(player_id)
    OR private.is_team_member(private.player_team(player_id), 'manager')
  );

DROP POLICY IF EXISTS player_login_requests_read ON public.player_login_requests;
CREATE POLICY player_login_requests_read ON public.player_login_requests
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.is_guardian_of(player_id)
    OR private.is_team_member(team_id, 'manager')
  );

GRANT SELECT ON public.player_consents, public.player_login_requests TO authenticated;
REVOKE ALL ON FUNCTION public.give_player_consent(UUID, TEXT, DATE) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.withdraw_player_consent(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.player_login_state() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.give_player_consent(UUID, TEXT, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.withdraw_player_consent(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.player_login_state() TO authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_team_invite(TEXT) TO authenticated;
