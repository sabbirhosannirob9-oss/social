import { browser } from '$app/environment';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '$lib/supabase';
import type { TranslationLanguage } from '$lib/translate';

export type ActiveTab = 'chats' | 'discover' | 'profile';

export interface Profile {
  id: string;
  username?: string | null;
  full_name?: string | null;
  display_name?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  preferred_language?: TranslationLanguage | string | null;
  is_online?: boolean | null;
  last_seen?: string | null;
  updated_at?: string | null;
}

export interface ChatMessage {
  id: string;
  sender_id: string;
  recipient_id: string;
  content: string;
  translated_content?: string | null;
  translated_lang?: string | null;
  created_at: string;
  read_at?: string | null;
}

export interface BlockedUserRow {
  id: string;
  blocker_id: string;
  blocked_id: string;
  created_at?: string;
}

export const SUPPORTED_TRANSLATION_LANGUAGES: Array<{
  code: TranslationLanguage;
  label: string;
}> = [
  { code: 'bn', label: 'বাংলা (Bengali)' },
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी (Hindi)' },
  { code: 'ur', label: 'اردو (Urdu)' },
  { code: 'ar', label: 'العربية (Arabic)' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'pt', label: 'Português' },
  { code: 'tl', label: 'Tagalog' },
  { code: 'id', label: 'Bahasa Indonesia' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' },
  { code: 'zh', label: '中文' }
];

class AppState {
  session = $state<Session | null>(null);
  currentUser = $state<User | null>(null);
  currentProfile = $state<Profile | null>(null);

  activeTab = $state<ActiveTab>('chats');
  selectedPeerId = $state<string | null>(null);

  profiles = $state<Profile[]>([]);
  messages = $state<ChatMessage[]>([]);
  blockedIds = $state<string[]>([]);

  targetLanguage = $state<TranslationLanguage>('bn');
  autoTranslateIncoming = $state<boolean>(false);
  pushEnabled = $state<boolean>(false);

  isLoading = $state<boolean>(true);
  isSending = $state<boolean>(false);
  errorMessage = $state<string | null>(null);
  statusToast = $state<string | null>(null);

  private messageChannel: ReturnType<typeof supabase.channel> | null = null;
  private profileChannel: ReturnType<typeof supabase.channel> | null = null;
  private authListenerAttached = false;

  activePeer = $derived<Profile | null>(
    this.profiles.find((p) => p.id === this.selectedPeerId) ?? null
  );

  discoverableProfiles = $derived<Profile[]>(
    this.profiles.filter(
      (p) =>
        p.id !== this.currentUser?.id && !this.blockedIds.includes(p.id)
    )
  );

  conversationMessages = $derived<ChatMessage[]>(
    this.messages.filter((m) => {
      if (!this.currentUser || !this.selectedPeerId) return false;
      const betweenThem =
        (m.sender_id === this.currentUser.id &&
          m.recipient_id === this.selectedPeerId) ||
        (m.sender_id === this.selectedPeerId &&
          m.recipient_id === this.currentUser.id);
      const involvesBlocked =
        this.blockedIds.includes(m.sender_id) ||
        this.blockedIds.includes(m.recipient_id);
      return betweenThem && !involvesBlocked;
    })
  );

  setToast(msg: string | null) {
    this.statusToast = msg;
    if (msg && browser) {
      window.setTimeout(() => {
        if (this.statusToast === msg) {
          this.statusToast = null;
        }
      }, 3200);
    }
  }

  setTab(tab: ActiveTab) {
    this.activeTab = tab;
  }

  selectPeer(peerId: string | null) {
    this.selectedPeerId = peerId;
    if (peerId) {
      this.activeTab = 'chats';
      if (this.currentUser) {
        void this.markMessagesAsRead(peerId);
      }
    }
  }

  async init() {
    if (!browser) return;
    this.isLoading = true;
    this.errorMessage = null;

    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;

      this.session = data.session;
      this.currentUser = data.session?.user ?? null;

      if (!this.authListenerAttached) {
        this.authListenerAttached = true;
        supabase.auth.onAuthStateChange(async (_event, nextSession) => {
          this.session = nextSession;
          this.currentUser = nextSession?.user ?? null;
          if (this.currentUser) {
            await this.hydrateAuthenticatedState();
          } else {
            this.resetUserState();
          }
        });
      }

      if (this.currentUser) {
        await this.hydrateAuthenticatedState();
      }
    } catch (err) {
      this.errorMessage =
        err instanceof Error ? err.message : 'Failed to initialize session.';
    } finally {
      this.isLoading = false;
    }
  }

  private resetUserState() {
    this.cleanupSubscriptions();
    this.currentProfile = null;
    this.profiles = [];
    this.messages = [];
    this.blockedIds = [];
    this.selectedPeerId = null;
    this.pushEnabled = false;
  }

  async hydrateAuthenticatedState() {
    if (!this.currentUser) return;
    await Promise.all([
      this.loadProfiles(),
      this.loadBlockedUsers(),
      this.loadMessages(),
      this.syncPushSubscriptionState()
    ]);
    this.subscribeRealtime();
  }

  async loadProfiles() {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('updated_at', { ascending: false });

    if (error) {
      this.errorMessage = error.message;
      return;
    }

    const list = (data ?? []) as Profile[];
    this.profiles = list;

    if (this.currentUser) {
      const mine = list.find((p) => p.id === this.currentUser?.id) ?? null;
      this.currentProfile = mine;
      if (mine?.preferred_language) {
        this.targetLanguage = mine.preferred_language as TranslationLanguage;
      }
    }
  }

  async updateProfile(updates: Partial<Profile>) {
    if (!this.currentUser) return false;
    this.errorMessage = null;

    const payload = {
      id: this.currentUser.id,
      ...updates,
      updated_at: new Date().toISOString()
    };

    const { data, error } = await supabase
      .from('profiles')
      .upsert(payload, { onConflict: 'id' })
      .select('*')
      .single();

    if (error) {
      this.errorMessage = error.message;
      return false;
    }

    const updated = data as Profile;
    this.currentProfile = updated;
    const idx = this.profiles.findIndex((p) => p.id === updated.id);
    if (idx >= 0) {
      this.profiles[idx] = updated;
    } else {
      this.profiles = [updated, ...this.profiles];
    }

    this.setToast('Profile updated.');
    return true;
  }

  async loadBlockedUsers() {
    if (!this.currentUser) return;
    const { data, error } = await supabase
      .from('blocked_users')
      .select('*')
      .or(
        `blocker_id.eq.${this.currentUser.id},blocked_id.eq.${this.currentUser.id}`
      );

    if (error) {
      this.errorMessage = error.message;
      return;
    }

    const rows = (data ?? []) as BlockedUserRow[];
    const ids = new Set<string>();
    for (const row of rows) {
      if (row.blocker_id === this.currentUser.id) ids.add(row.blocked_id);
      if (row.blocked_id === this.currentUser.id) ids.add(row.blocker_id);
    }
    this.blockedIds = Array.from(ids);
  }

  async blockUser(targetUserId: string) {
    if (!this.currentUser || targetUserId === this.currentUser.id) return;
    const { error } = await supabase.from('blocked_users').insert({
      blocker_id: this.currentUser.id,
      blocked_id: targetUserId
    });

    if (error) {
      this.errorMessage = error.message;
      return;
    }

    if (!this.blockedIds.includes(targetUserId)) {
      this.blockedIds = [...this.blockedIds, targetUserId];
    }
    if (this.selectedPeerId === targetUserId) {
      this.selectedPeerId = null;
    }
    this.setToast('User blocked.');
  }

  async unblockUser(targetUserId: string) {
    if (!this.currentUser) return;
    const { error } = await supabase
      .from('blocked_users')
      .delete()
      .eq('blocker_id', this.currentUser.id)
      .eq('blocked_id', targetUserId);

    if (error) {
      this.errorMessage = error.message;
      return;
    }

    this.blockedIds = this.blockedIds.filter((id) => id !== targetUserId);
    this.setToast('User unblocked.');
  }

  async loadMessages() {
    if (!this.currentUser) return;
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .or(
        `sender_id.eq.${this.currentUser.id},recipient_id.eq.${this.currentUser.id}`
      )
      .order('created_at', { ascending: true });

    if (error) {
      this.errorMessage = error.message;
      return;
    }

    this.messages = (data ?? []) as ChatMessage[];
  }

  async sendMessage(content: string): Promise<boolean> {
    if (!this.currentUser || !this.selectedPeerId) return false;
    const trimmed = content.trim();
    if (!trimmed) return false;

    if (this.blockedIds.includes(this.selectedPeerId)) {
      this.errorMessage = 'Cannot send messages to a blocked user.';
      return false;
    }

    this.isSending = true;
    this.errorMessage = null;

    try {
      const { data, error } = await supabase
        .from('messages')
        .insert({
          sender_id: this.currentUser.id,
          recipient_id: this.selectedPeerId,
          content: trimmed
        })
        .select('*')
        .single();

      if (error) throw error;

      const inserted = data as ChatMessage;
      if (!this.messages.some((m) => m.id === inserted.id)) {
        this.messages = [...this.messages, inserted];
      }

      // Edge Function কল করে পুশ নোটিফিকেশন ট্রিগার (ব্যর্থ হলেও মেসেজ পাঠানো আটকাবে না)
      const senderName =
        this.currentProfile?.display_name ||
        this.currentProfile?.full_name ||
        this.currentProfile?.username ||
        this.currentUser.email ||
        'New message';

      void supabase.functions
        .invoke('send-push', {
          body: {
            recipientUserId: this.selectedPeerId,
            title: `Connect · ${senderName}`,
            body: trimmed,
            peerUserId: this.currentUser.id
          }
        })
        .catch(() => {
          // Push function optional until deployed/configured
        });

      return true;
    } catch (err) {
      this.errorMessage =
        err instanceof Error ? err.message : 'Failed to send message.';
      return false;
    } finally {
      this.isSending = false;
    }
  }

  async translateSingleMessage(
    messageId: string,
    targetLang: TranslationLanguage = this.targetLanguage
  ) {
    const targetMsg = this.messages.find((m) => m.id === messageId);
    if (!targetMsg || !targetMsg.content.trim()) return;

    try {
      const { data, error } = await supabase.functions.invoke(
        'translate-message',
        {
          body: {
            text: targetMsg.content,
            targetLanguage: targetLang
          }
        }
      );

      let translatedText: string | undefined = data?.translatedText;

      // Edge function ডিপ্লয় না থাকলে বা ফলব্যাক প্রয়োজন হলে MyMemory সরাসরি চেষ্টা
      if (error || !translatedText) {
        const url = new URL('https://api.mymemory.translated.net/get');
        url.searchParams.set('q', targetMsg.content);
        url.searchParams.set('langpair', `autodetect|${targetLang}`);
        const res = await fetch(url.toString());
        const json = await res.json().catch(() => null);
        translatedText = json?.responseData?.translatedText;
      }

      if (translatedText && typeof translatedText === 'string') {
        this.messages = this.messages.map((m) =>
          m.id === messageId
            ? {
                ...m,
                translated_content: translatedText,
                translated_lang: targetLang
              }
            : m
        );
      }
    } catch (err) {
      this.errorMessage =
        err instanceof Error ? err.message : 'Translation failed.';
    }
  }

  async markMessagesAsRead(peerId: string) {
    if (!this.currentUser) return;
    const nowIso = new Date().toISOString();

    const { error } = await supabase
      .from('messages')
      .update({ read_at: nowIso })
      .eq('sender_id', peerId)
      .eq('recipient_id', this.currentUser.id)
      .is('read_at', null);

    if (!error) {
      this.messages = this.messages.map((m) =>
        m.sender_id === peerId &&
        m.recipient_id === this.currentUser?.id &&
        !m.read_at
          ? { ...m, read_at: nowIso }
          : m
      );
    }
  }

  async syncPushSubscriptionState() {
    if (!browser || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      this.pushEnabled = false;
      return;
    }

    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      this.pushEnabled = Boolean(sub);
    } catch {
      this.pushEnabled = false;
    }
  }

  subscribeRealtime() {
    if (!this.currentUser) return;
    this.cleanupSubscriptions();

    const uid = this.currentUser.id;

    this.messageChannel = supabase
      .channel(`connect-messages-${uid}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages'
        },
        (payload) => {
          const row = (payload.new || payload.old) as Partial<ChatMessage>;
          if (
            !row?.sender_id ||
            !row?.recipient_id ||
            (row.sender_id !== uid && row.recipient_id !== uid)
          ) {
            return;
          }

          if (payload.eventType === 'INSERT') {
            const incoming = payload.new as ChatMessage;
            if (!this.messages.some((m) => m.id === incoming.id)) {
              this.messages = [...this.messages, incoming];
            }
            if (
              incoming.sender_id === this.selectedPeerId &&
              this.activeTab === 'chats'
            ) {
              void this.markMessagesAsRead(incoming.sender_id);
            }
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as ChatMessage;
            this.messages = this.messages.map((m) =>
              m.id === updated.id ? updated : m
            );
          } else if (payload.eventType === 'DELETE') {
            const deletedId = (payload.old as ChatMessage)?.id;
            if (deletedId) {
              this.messages = this.messages.filter((m) => m.id !== deletedId);
            }
          }
        }
      )
      .subscribe();

    this.profileChannel = supabase
      .channel(`connect-profiles-${uid}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'profiles'
        },
        (payload) => {
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const nextProfile = payload.new as Profile;
            const idx = this.profiles.findIndex((p) => p.id === nextProfile.id);
            if (idx >= 0) {
              this.profiles[idx] = nextProfile;
            } else {
              this.profiles = [nextProfile, ...this.profiles];
            }
            if (nextProfile.id === this.currentUser?.id) {
              this.currentProfile = nextProfile;
            }
          }
        }
      )
      .subscribe();
  }

  cleanupSubscriptions() {
    if (this.messageChannel) {
      void supabase.removeChannel(this.messageChannel);
      this.messageChannel = null;
    }
    if (this.profileChannel) {
      void supabase.removeChannel(this.profileChannel);
      this.profileChannel = null;
    }
  }

  async signOut() {
    this.cleanupSubscriptions();
    await supabase.auth.signOut();
    this.resetUserState();
  }
}

export const appState = new AppState();
