
import { supabase } from './supabase';

export interface OnlineUser {
  user_id: string;
  username?: string;
  gender?: string;
  online_at: string;
}

let presenceChannel: ReturnType<typeof supabase.channel> | null = null;

export async function startPresence(
  username?: string,
  gender?: string,
  onUsersChange?: (users: OnlineUser[]) => void
): Promise<() => void> {
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) {
    throw new Error('Please sign in to use online presence.');
  }

  const user = data.user;

  // Remove an older presence channel if one exists.
  if (presenceChannel) {
    await supabase.removeChannel(presenceChannel);
    presenceChannel = null;
  }

  const channel = supabase.channel('connect-online-users', {
    config: {
      presence: {
        key: user.id
      }
    }
  });

  presenceChannel = channel;

  const updateUsers = () => {
    const state = channel.presenceState<OnlineUser>();
    const users: OnlineUser[] = [];

    for (const [userId, entries] of Object.entries(state)) {
      const entry = entries[0];

      if (!entry || userId === user.id) continue;

      users.push({
        user_id: userId,
        username: entry.username,
        gender: entry.gender,
        online_at: entry.online_at
      });
    }

    onUsersChange?.(users);
  };

  channel
    .on('presence', { event: 'sync' }, updateUsers)
    .on('presence', { event: 'join' }, updateUsers)
    .on('presence', { event: 'leave' }, updateUsers)
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await channel.track({
          user_id: user.id,
          username: username || '',
          gender: gender || '',
          online_at: new Date().toISOString()
        });

        updateUsers();
      }
    });

  return () => {
    if (presenceChannel === channel) {
      presenceChannel = null;
    }

    void supabase.removeChannel(channel);
  };
}

export async function stopPresence(): Promise<void> {
  if (!presenceChannel) return;

  const channel = presenceChannel;
  presenceChannel = null;

  await supabase.removeChannel(channel);
}
