-- A manager who has just founded a squad must be able to read that row back.
-- The membership trigger runs, but INSERT ... RETURNING still failed the old
-- SELECT policy, so any client asking for the new row was refused.
DROP POLICY IF EXISTS "teams_read_members" ON public.teams;
CREATE POLICY "teams_read_members" ON public.teams
  FOR SELECT USING (
    created_by = (SELECT auth.uid())
    OR public.can_access_team(id)
  );

-- Club office policies previously treated any manager, coach, or player seat
-- as access to every club row. Scope each policy to the member's squad.
DROP POLICY IF EXISTS club_members_manager ON public.club_members;
CREATE POLICY club_members_manager ON public.club_members
  FOR ALL TO authenticated
  USING (team_id IS NOT NULL AND private.is_team_member(team_id, 'manager'))
  WITH CHECK (team_id IS NOT NULL AND private.is_team_member(team_id, 'manager'));

DROP POLICY IF EXISTS club_members_coach_read ON public.club_members;
CREATE POLICY club_members_coach_read ON public.club_members
  FOR SELECT TO authenticated
  USING (team_id IS NOT NULL AND private.is_team_staff(team_id));

DROP POLICY IF EXISTS club_members_family_read ON public.club_members;
CREATE POLICY club_members_family_read ON public.club_members
  FOR SELECT TO authenticated
  USING (
    squad_player_id IS NOT NULL AND (
      public.is_guardian_of(squad_player_id)
      OR private.is_linked_player(squad_player_id)
    )
  );

DROP POLICY IF EXISTS club_medical_manager ON public.club_member_medical;
CREATE POLICY club_medical_manager ON public.club_member_medical
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.club_members member
    WHERE member.id = club_member_medical.member_id
      AND member.team_id IS NOT NULL
      AND private.is_team_member(member.team_id, 'manager')
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.club_members member
    WHERE member.id = club_member_medical.member_id
      AND member.team_id IS NOT NULL
      AND private.is_team_member(member.team_id, 'manager')
  ));

DROP POLICY IF EXISTS club_medical_coach_read ON public.club_member_medical;
CREATE POLICY club_medical_coach_read ON public.club_member_medical
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.club_members member
    WHERE member.id = club_member_medical.member_id
      AND member.team_id IS NOT NULL
      AND private.is_team_staff(member.team_id)
  ));

DROP POLICY IF EXISTS club_ledger_manager ON public.club_ledger;
CREATE POLICY club_ledger_manager ON public.club_ledger
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.club_members member
    WHERE member.id = club_ledger.member_id
      AND member.team_id IS NOT NULL
      AND private.is_team_member(member.team_id, 'manager')
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.club_members member
    WHERE member.id = club_ledger.member_id
      AND member.team_id IS NOT NULL
      AND private.is_team_member(member.team_id, 'manager')
  ));

-- Fee items and club team rows have no squad column, so they cannot yet be
-- isolated per club. Member, medical, and ledger rows are scoped above.
DROP POLICY IF EXISTS club_fees_manager ON public.club_fee_items;
CREATE POLICY club_fees_manager ON public.club_fee_items
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.team_members seat
    WHERE seat.user_id = (SELECT auth.uid()) AND seat.member_role = 'manager'
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.team_members seat
    WHERE seat.user_id = (SELECT auth.uid()) AND seat.member_role = 'manager'
  ));
