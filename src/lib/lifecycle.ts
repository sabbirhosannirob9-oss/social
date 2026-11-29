import { supabase } from './supabase';
import { appState } from '../stores/appState.svelte';

export interface LifecycleHandlers {
  onForeground?: () => void | Promise<void>;
  onBackground?: () => void | Promise<void>;
  onOnline?: () => void | Promise<void>;
  onOffline?: () => void | Promise<void>;
}

let isInitialized = false;
let cleanupFn: (() => void) | null = null;
let lastPresenceSyncAt = 0;

async function syncPresence(isOnline: boolean, force = false): Promise<void> {
  const userId = appState.currentUser?.id;
  if (!userId) return;

  const now = Date.now();
  if (!force && now - lastPresenceSyncAt < 15_000) {
    return;
  }
  lastPresenceSyncAt = now;

  try {
    const nowIso = new Date().toISOString();
    await supabase
      .from('profiles')
      .update({
        is_online: isOnline,
        last_seen: nowIso,
        updated_at: nowIso
      })
      .eq('id', userId);
  } catch {
    // অফলাইন বা নেটওয়ার্ক সমস্যায় ক্র্যাশ না করে নীরবে ইগনোর করা হবে
  }
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  try {
    const registration = await navigator.serviceWorker.register('/sw.js', {
      scope: '/'
    });
    return registration;
  } catch {
    return null;
  }
}

export function initAppLifecycle(handlers: LifecycleHandlers = {}): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  if (isInitialized && cleanupFn) {
    return cleanupFn;
  }

  isInitialized = true;

  void registerServiceWorker();
  void syncPresence(navigator.onLine, true);

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      void syncPresence(true, true);
      void appState.syncPushSubscriptionState();
      if (appState.currentUser) {
        void appState.loadMessages();
      }
      void handlers.onForeground?.();
    } else {
      void syncPresence(false, true);
      void handlers.onBackground?.();
    }
  };

  const handleOnline = () => {
    appState.errorMessage = null;
    void syncPresence(true, true);
    if (appState.currentUser) {
      void appState.hydrateAuthenticatedState();
    }
    void handlers.onOnline?.();
  };

  const handleOffline = () => {
    void syncPresence(false, true);
    void handlers.onOffline?.();
  };

  const handlePageHide = () => {
    void syncPresence(false, true);
  };

  const handleSwMessage = (event: MessageEvent) => {
    const data = event.data;
    if (!data || typeof data !== 'object') return;

    if (data.type === 'OPEN_CHAT' && typeof data.peerUserId === 'string') {
      appState.selectPeer(data.peerUserId);
    } else if (data.type === 'PUSH_RECEIVED' && appState.currentUser) {
      void appState.loadMessages();
    }
  };

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  window.addEventListener('pagehide', handlePageHide);
  navigator.serviceWorker?.addEventListener('message', handleSwMessage);

  cleanupFn = () => {
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    window.removeEventListener('pagehide', handlePageHide);
    navigator.serviceWorker?.removeEventListener('message', handleSwMessage);
    isInitialized = false;
    cleanupFn = null;
  };

  return cleanupFn;
}

export function destroyAppLifecycle(): void {
  if (cleanupFn) {
    cleanupFn();
  }
}
