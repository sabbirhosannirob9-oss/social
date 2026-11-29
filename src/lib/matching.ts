
import { supabase } from './supabase';
import type { OnlineUser } from './presence';
import { isBlockedBetween } from './blocks';

export type GenderFilter =
  | 'all'
  | 'male'
  | 'female'
  | 'other'
  | 'opposite';

export interface MatchUser {
  user_id: string;
  username: string;
  full_name: string;
  gender: string | null;
  birth_year: number | null;
  online_at: string;
}

async function getCurrentUser() {
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) {
    throw new Error('Please sign in first.');
  }

  return data.user;
}

// Get current user's gender
async function getMyGender(): Promise<string | null> {
  const user = await getCurrentUser();

  const { data, error } = await supabase
    .from('profiles')
    .select('gender')
    .eq('id', user.id)
    .maybeSingle();

  if (error) throw error;

  return data?.gender || null;
}

// Check gender filter
function matchesGender(
  myGender: string | null,
  targetGender: string | null,
  filter: GenderFilter
): boolean {
  if (filter === 'all') return true;

  if (!targetGender) return false;

  if (filter === 'male') {
    return targetGender === 'male';
  }

  if (filter === 'female') {
    return targetGender === 'female';
  }

  if (filter === 'other') {
    return targetGender === 'other';
  }

  if (filter === 'opposite') {
    if (myGender === 'male') return targetGender === 'female';
    if (myGender === 'female') return targetGender === 'male';

    return false;
  }

  return false;
}

// Find online users
export async function findMatches(
  onlineUsers: OnlineUser[],
  filter: GenderFilter = 'all'
): Promise<MatchUser[]> {
  const user = await getCurrentUser();

  if (!onlineUsers.length) return [];

  const myGender = await getMyGender();

  const onlineIds = [
    ...new Set(
      onlineUsers
        .map(item => item.user_id)
        .filter(id => id && id !== user.id)
    )
  ];

  if (!onlineIds.length) return [];

  const { data: profiles, error } = await supabase
    .from('profiles')
    .select('id, username, full_name, gender, birth_year')
    .in('id', onlineIds);

  if (error) throw error;

  const onlineMap = new Map(
    onlineUsers.map(item => [item.user_id, item])
  );

  const results: MatchUser[] = [];

  for (const profile of profiles || []) {
    if (
      !matchesGender(
        myGender,
        profile.gender,
        filter
      )
    ) {
      continue;
    }

    const blocked = await isBlockedBetween(profile.id);

    if (blocked) continue;

    const presence = onlineMap.get(profile.id);

    if (!presence) continue;

    results.push({
      user_id: profile.id,
      username: profile.username,
      full_name: profile.full_name,
      gender: profile.gender,
      birth_year: profile.birth_year,
      online_at: presence.online_at
    });
  }

  return results;
}

// Select a random matching user
export async function findRandomMatch(
  onlineUsers: OnlineUser[],
  filter: GenderFilter = 'all'
): Promise<MatchUser | null> {
  const matches = await findMatches(onlineUsers, filter);

  if (!matches.length) return null;

  const index = Math.floor(Math.random() * matches.length);

  return matches[index];
}

// Get saved gender preference
export async function getGenderPreference(): Promise<GenderFilter> {
  const user = await getCurrentUser();

  const { data, error } = await supabase
    .from('user_preferences')
    .select('gender_filter')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) throw error;

  return (data?.gender_filter || 'all') as GenderFilter;
}

// Save gender preference
export async function saveGenderPreference(
  filter: GenderFilter
): Promise<void> {
  const user = await getCurrentUser();

  const { error } = await supabase
    .from('user_preferences')
    .upsert(
      {
        user_id: user.id,
        gender_filter: filter
      },
      {
        onConflict: 'user_id'
      }
    );

  if (error) throw error;
}
