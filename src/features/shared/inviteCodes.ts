import { normaliseShareCode } from '../coach/player/shareCode';

export const INVITE_CODE_PATTERN = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;

export type InviteRole = 'coach' | 'parent' | 'player';

export interface TeamInvite {
  id: string;
  teamId: string;
  role: InviteRole;
  code: string;
  expiresAt: string;
  useCount: number;
  maxUses: number;
  revokedAt: string | null;
  playerIds: string[];
}

export const isInviteCode = (value: unknown): boolean =>
  INVITE_CODE_PATTERN.test(normaliseShareCode(value));

const queryParam = (text: string, key: string): string => {
  const start = text.indexOf('?');
  if (start < 0) return '';
  const query = text.slice(start + 1).split('#')[0] ?? '';
  for (const pair of query.split('&')) {
    const equals = pair.indexOf('=');
    if (equals < 0) continue;
    if (pair.slice(0, equals) === key) return pair.slice(equals + 1);
  }
  return '';
};

export const inviteCodeFromUrl = (value: unknown): string | null => {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const queried = normaliseShareCode(queryParam(raw, 'invite') || (raw.includes('invite') ? queryParam(raw, 'code') : ''));
  return INVITE_CODE_PATTERN.test(queried) ? queried : null;
};

export const parseInviteRows = (invites: unknown, links: unknown): TeamInvite[] => {
  if (!Array.isArray(invites)) return [];
  const playersByInvite = new Map<string, string[]>();
  if (Array.isArray(links)) {
    for (const item of links) {
      if (!item || typeof item !== 'object') continue;
      const raw = item as Record<string, unknown>;
      const inviteId = typeof raw.invite_id === 'string' ? raw.invite_id : '';
      const playerId = typeof raw.player_id === 'string' ? raw.player_id : '';
      if (!inviteId || !playerId) continue;
      playersByInvite.set(inviteId, [...(playersByInvite.get(inviteId) ?? []), playerId]);
    }
  }
  const rows: TeamInvite[] = [];
  for (const item of invites) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Record<string, unknown>;
    const id = typeof raw.id === 'string' ? raw.id : '';
    const teamId = typeof raw.team_id === 'string' ? raw.team_id : '';
    const role = raw.invite_role === 'coach' || raw.invite_role === 'parent' || raw.invite_role === 'player' ? raw.invite_role : null;
    const code = typeof raw.code === 'string' ? raw.code : '';
    const expiresAt = typeof raw.expires_at === 'string' ? raw.expires_at : '';
    if (!id || !teamId || !role || !isInviteCode(code) || !expiresAt) continue;
    rows.push({
      id,
      teamId,
      role,
      code,
      expiresAt,
      useCount: typeof raw.use_count === 'number' ? raw.use_count : 0,
      maxUses: typeof raw.max_uses === 'number' ? raw.max_uses : 1,
      revokedAt: typeof raw.revoked_at === 'string' ? raw.revoked_at : null,
      playerIds: playersByInvite.get(id) ?? [],
    });
  }
  return rows;
};

export const inviteOpen = (invite: TeamInvite, now = Date.now()): boolean =>
  !invite.revokedAt && invite.useCount < invite.maxUses && Date.parse(invite.expiresAt) > now;
