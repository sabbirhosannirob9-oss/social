
import { supabase } from './supabase';
import {
  saveMessage,
  getMessages,
  deleteExpiredMessages,
  type LocalMessage
} from './database';

export async function sendMessage(
  receiverId: string,
  content: string
): Promise<void> {
  const text = content.trim();

  if (!text) throw new Error('Message cannot be empty.');
  if (text.length > 4000) {
    throw new Error('Message is too long.');
  }

  const { data: userData, error: userError } =
    await supabase.auth.getUser();

  if (userError || !userData.user) {
    throw new Error('Please sign in first.');
  }

  const senderId = userData.user.id;

  if (senderId === receiverId) {
    throw new Error('You cannot message yourself.');
  }

  const { error } = await supabase
    .from('messages')
    .insert({
      sender_id: senderId,
      receiver_id: receiverId,
      content: text
    });

  if (error) throw error;

  // Save the sent message locally.
  const localMessage: LocalMessage = {
    id: crypto.randomUUID(),
    peer_id: receiverId,
    sender_id: senderId,
    receiver_id: receiverId,
    content: text,
    created_at: new Date().toISOString()
  };

  await saveMessage(localMessage);
}

export async function loadChatHistory(
  peerId: string
): Promise<LocalMessage[]> {
  await deleteExpiredMessages();
  return getMessages(peerId);
}

export async function receivePendingMessages(): Promise<void> {
  const { data: userData, error: userError } =
    await supabase.auth.getUser();

  if (userError || !userData.user) return;

  const userId = userData.user.id;

  const { data, error } = await supabase
    .from('messages')
    .select('id, sender_id, receiver_id, content, created_at')
    .eq('receiver_id', userId)
    .order('created_at', { ascending: true });

  if (error) throw error;

  for (const row of data || []) {
    const message: LocalMessage = {
      id: row.id,
      peer_id: row.sender_id,
      sender_id: row.sender_id,
      receiver_id: row.receiver_id,
      content: row.content,
      created_at: row.created_at
    };

    // Save locally before deleting from Supabase.
    await saveMessage(message);

    const { error: deleteError } = await supabase
      .from('messages')
      .delete()
      .eq('id', row.id);

    if (deleteError) {
      console.error('Message cleanup failed:', deleteError);
    }
  }
}

export function subscribeToMessages(
  onMessage: (message: LocalMessage) => void
) {
  let active = true;

  const channel = supabase
    .channel('incoming-messages')
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages'
      },
      async (payload) => {
        if (!active) return;

        const row = payload.new as {
          id: string;
          sender_id: string;
          receiver_id: string;
          content: string;
          created_at: string;
        };

        const { data: userData } =
          await supabase.auth.getUser();

        if (!active || !userData.user) return;
        if (row.receiver_id !== userData.user.id) return;

        const message: LocalMessage = {
          id: row.id,
          peer_id: row.sender_id,
          sender_id: row.sender_id,
          receiver_id: row.receiver_id,
          content: row.content,
          created_at: row.created_at
        };

        try {
          await saveMessage(message);

          const { error } = await supabase
            .from('messages')
            .delete()
            .eq('id', row.id);

          if (error) {
            console.error('Message cleanup failed:', error);
          }

          if (active) onMessage(message);
        } catch (error) {
          console.error('Message saving failed:', error);
        }
      }
    )
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}
