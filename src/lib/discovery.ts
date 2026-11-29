 import { supabase } from './supabase';
import type { GenderOption } from './auth';
import type { PresenceMeta } from './presence';

export type GenderFilterOption = 'all' | 'male' | 'female' | 'other' | 'opposite';

export interface DiscoverableUser {
  id: string;
  username: string;
  full_name: string;
  bio?: string | null;
  avatar_url?: string | null;
  gender?: GenderOption | string | null;
  birth_year?: number | null;
  preferred_language?: string | null;
  is_online?: boolean | null;
  last_seen?: string | null;
  updated_at?: string | null;
}

export interface FetchDiscoverableUsersOptions {
  onlineUserIds?: string[];
  presenceMetaByUser?: Record<string, PresenceMeta>;
  genderFilter?: GenderFilterOption;
  currentUserGender?: GenderOption | null;
  currentUserId?: string | null;
  blockedIds?: string[];
  limit?: number;
}

function normalizeGender(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function matchesGenderFilter(
  userGender: GenderOption | string | null | undefined,
  filter: GenderFilterOption,
  currentUserGender?: GenderOption | null
): boolean {
  if (filter === 'all') return true;

  const target = normalizeGender(userGender);
  const mine = normalizeGender(currentUserGender);

  if (filter === 'opposite') {
    if (mine === 'male') return target === 'female';
    if (mine === 'female') return target === 'male';
    return target === 'male' || target === 'female';
  }

  return target === filter;
}

export async function fetchOnlineDiscoverableUsers(
  options: FetchDiscoverableUsersOptions = {}
): Promise<DiscoverableUser[]> {
  const {
    onlineUserIds = [],
    presenceMetaByUser = {},
    genderFilter = 'all',
    currentUserGender = null,
    currentUserId = null,
    blockedIds = [],
    limit = 60
  } = options;

  const onlineSet = new Set(onlineUserIds.filter(Boolean));
  const blockedSet = new Set(blockedIds.filter(Boolean));

  const { data: authData } = await supabase.auth.getUser();
  const activeUserId = currentUserId ?? authData?.user?.id ?? null;

  let query = supabase
    .from('profiles')
    .select('*')
    .order('updated_at', { ascending: false })
    .limit(Math.max(limit * 2, 60));

  if (onlineSet.size > 0) {
    query = query.in('id', Array.from(onlineSet));
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(error.message || 'Could not load discoverable users.');
  }

  const rows = (data ?? []) as Array<Record<string, unknown>>;

  const mapped: DiscoverableUser[] = rows
    .map((row) => {
      const id = String(row.id ?? '');
      const meta = presenceMetaByUser[id];
      const username =
        String(row.username ?? meta?.username ?? '').trim() ||
        `user_${id.slice(0, 6)}`;
      const fullName =
        String(
          row.full_name ?? row.display_name ?? meta?.full_name ?? username
        ).trim() || username;

      return {
        id,
        username,
        full_name: fullName,
        bio: typeof row.bio === 'string' ? row.bio : null,
        avatar_url: typeof row.avatar_url === 'string' ? row.avatar_url : null,
        gender: (row.gender as GenderOption | string | null) ?? null,
        birth_year:
          typeof row.birth_year === 'number' ? row.birth_year : null,
        preferred_language:
          typeof row.preferred_language === 'string'
            ? row.preferred_language
            : null,
        is_online: onlineSet.size > 0 ? onlineSet.has(id) : Boolean(row.is_online),
        last_seen: typeof row.last_seen === 'string' ? row.last_seen : null,
        updated_at: typeof row.updated_at === 'string' ? row.updated_at : null
      };
    })
    .filter((u) => {
      if (!u.id) return false;
      if (activeUserId && u.id === activeUserId) return false;
      if (blockedSet.has(u.id)) return false;
      if (onlineSet.size > 0 && !onlineSet.has(u.id)) return false;
      return matchesGenderFilter(u.gender, genderFilter, currentUserGender);
    })
    .slice(0, limit);

  return mapped;
}
