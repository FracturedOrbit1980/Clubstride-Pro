-- Club office: members, age groups, teams, coaches, and the fee ledger.
-- DO NOT APPLY from this change. The hosted project is paused and the database work is deferred.
-- Medical notes live in their own table so a parent or player policy cannot read them by accident.

CREATE TABLE IF NOT EXISTS public.club_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID REFERENCES public.teams(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('player', 'coach', 'staff')),
  full_name TEXT NOT NULL,
  date_of_birth DATE,
  gender TEXT NOT NULL DEFAULT 'unspecified' CHECK (gender IN ('girl', 'boy', 'unspecified')),
  parent_name TEXT NOT NULL DEFAULT '',
  parent_contact TEXT NOT NULL DEFAULT '',
  registration_status TEXT NOT NULL DEFAULT 'pending' CHECK (registration_status IN ('pending', 'active', 'lapsed', 'archived')),
  season TEXT NOT NULL,
  age_group TEXT,
  age_override_reason TEXT NOT NULL DEFAULT '',
  squad_player_id UUID REFERENCES public.players(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.club_member_medical (
  member_id UUID PRIMARY KEY REFERENCES public.club_members(id) ON DELETE CASCADE,
  notes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.club_teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  age_group TEXT NOT NULL,
  season TEXT NOT NULL,
  target_size INTEGER NOT NULL DEFAULT 14,
  head_coach_id UUID REFERENCES public.club_members(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.club_team_assistants (
  team_id UUID NOT NULL REFERENCES public.club_teams(id) ON DELETE CASCADE,
  coach_id UUID NOT NULL REFERENCES public.club_members(id) ON DELETE CASCADE,
  PRIMARY KEY (team_id, coach_id)
);

CREATE TABLE IF NOT EXISTS public.club_coach_licences (
  member_id UUID PRIMARY KEY REFERENCES public.club_members(id) ON DELETE CASCADE,
  licence TEXT NOT NULL DEFAULT '',
  expires_on DATE
);

CREATE TABLE IF NOT EXISTS public.club_fee_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season TEXT NOT NULL,
  age_group TEXT,
  label TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
  due_date DATE NOT NULL
);

CREATE TABLE IF NOT EXISTS public.club_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES public.club_members(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('invoice', 'payment', 'discount', 'adjustment')),
  label TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  entry_date DATE NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  method TEXT CHECK (method IN ('eft', 'cash', 'card_machine')),
  -- Card numbers, CVV, and gateway tokens are never stored. Online collection is a later hook.
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.club_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.club_member_medical ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.club_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.club_team_assistants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.club_coach_licences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.club_fee_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.club_ledger ENABLE ROW LEVEL SECURITY;

-- Managers read and write the register. Coaches read members on teams they coach.
-- Parents and players read only the member row linked to their own player.
CREATE POLICY club_members_manager ON public.club_members
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.team_members seat
    WHERE seat.user_id = auth.uid() AND seat.member_role = 'manager'
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.team_members seat
    WHERE seat.user_id = auth.uid() AND seat.member_role = 'manager'
  ));

CREATE POLICY club_members_coach_read ON public.club_members
  FOR SELECT TO authenticated
  USING (
    kind <> 'player'
    OR EXISTS (
      SELECT 1 FROM public.club_teams team
      JOIN public.club_members coach ON coach.id = team.head_coach_id
      WHERE team.id = club_members.team_id
        AND coach.squad_player_id IS NULL
        AND EXISTS (
          SELECT 1 FROM public.team_members seat
          WHERE seat.user_id = auth.uid() AND seat.member_role = 'coach'
        )
    )
  );

CREATE POLICY club_members_family_read ON public.club_members
  FOR SELECT TO authenticated
  USING (
    squad_player_id IS NOT NULL AND (
      EXISTS (
        SELECT 1 FROM public.player_guardians link
        WHERE link.player_id = club_members.squad_player_id AND link.user_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM public.team_members seat
        WHERE seat.user_id = auth.uid() AND seat.member_role = 'player'
      )
    )
  );

CREATE POLICY club_medical_manager ON public.club_member_medical
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.team_members seat WHERE seat.user_id = auth.uid() AND seat.member_role = 'manager'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.team_members seat WHERE seat.user_id = auth.uid() AND seat.member_role = 'manager'));

CREATE POLICY club_medical_coach_read ON public.club_member_medical
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1
    FROM public.club_members member
    JOIN public.club_teams team ON team.id = member.team_id
    JOIN public.team_members seat ON seat.user_id = auth.uid() AND seat.member_role = 'coach'
    WHERE member.id = club_member_medical.member_id
  ));

CREATE POLICY club_ledger_manager ON public.club_ledger
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.team_members seat WHERE seat.user_id = auth.uid() AND seat.member_role = 'manager'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.team_members seat WHERE seat.user_id = auth.uid() AND seat.member_role = 'manager'));

CREATE POLICY club_ledger_family_read ON public.club_ledger
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.club_members member
    WHERE member.id = club_ledger.member_id
      AND member.squad_player_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.player_guardians link
        WHERE link.player_id = member.squad_player_id AND link.user_id = auth.uid()
      )
  ));

CREATE POLICY club_teams_staff_read ON public.club_teams
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.team_members seat WHERE seat.user_id = auth.uid() AND seat.member_role IN ('manager', 'coach')));

CREATE POLICY club_teams_manager_write ON public.club_teams
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.team_members seat WHERE seat.user_id = auth.uid() AND seat.member_role = 'manager'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.team_members seat WHERE seat.user_id = auth.uid() AND seat.member_role = 'manager'));

CREATE POLICY club_fees_manager ON public.club_fee_items
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.team_members seat WHERE seat.user_id = auth.uid() AND seat.member_role = 'manager'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.team_members seat WHERE seat.user_id = auth.uid() AND seat.member_role = 'manager'));
