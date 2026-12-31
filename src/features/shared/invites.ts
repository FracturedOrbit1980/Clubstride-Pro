import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../core/supabaseClient';
import { normaliseShareCode } from '../coach/player/shareCode';
import { isInviteCode, type InviteRole } from './inviteCodes';

export {
  INVITE_CODE_PATTERN,
  inviteCodeFromUrl,
  inviteOpen,
  isInviteCode,
  parseInviteRows,
  type InviteRole,
  type TeamInvite,
} from './inviteCodes';

const PENDING_KEY = 'cs.pending.invite.v1';

export const inviteWebLink = (code: string): string => {
  if (typeof window !== 'undefined' && window.location?.href) {
    const url = new URL(window.location.href);
    url.searchParams.set('invite', normaliseShareCode(code));
    url.searchParams.delete('player');
    url.searchParams.delete('screen');
    return url.toString();
  }
  return `clubstride://invite?code=${encodeURIComponent(normaliseShareCode(code))}`;
};

export const savePendingInvite = async (code: string): Promise<void> => {
  const clean = normaliseShareCode(code);
  if (!isInviteCode(clean)) return;
  await AsyncStorage.setItem(PENDING_KEY, clean);
};

export const readPendingInvite = async (): Promise<string | null> => {
  const stored = await AsyncStorage.getItem(PENDING_KEY);
  return stored && isInviteCode(stored) ? stored : null;
};

export const clearPendingInvite = async (): Promise<void> => {
  await AsyncStorage.removeItem(PENDING_KEY);
};

export const redeemInvite = async (code: string): Promise<{ error: string | null; teamId: string | null; teamName: string | null; role: InviteRole | null }> => {
  const clean = normaliseShareCode(code);
  if (!isInviteCode(clean)) {
    return { error: 'An invite code is eight characters, without I, O, 0 or 1.', teamId: null, teamName: null, role: null };
  }
  const { data, error } = await supabase.rpc('redeem_team_invite', { p_code: clean });
  if (error) return { error: error.message, teamId: null, teamName: null, role: null };
  const row = Array.isArray(data) ? data[0] : data;
  const teamId = row && typeof row === 'object' && 'team_id' in row ? String((row as { team_id: unknown }).team_id ?? '') : '';
  const teamName = row && typeof row === 'object' && 'team_name' in row ? String((row as { team_name: unknown }).team_name ?? '') : '';
  const rawRole = row && typeof row === 'object' ? (row as { member_role?: unknown }).member_role : null;
  const role = rawRole === 'coach' || rawRole === 'parent' || rawRole === 'player' ? rawRole : null;
  await clearPendingInvite();
  return { error: null, teamId: teamId || null, teamName: teamName || null, role };
};

export { normaliseShareCode };
