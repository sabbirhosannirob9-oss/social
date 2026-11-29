export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const installListeners = new Set<(canInstall: boolean) => void>();

function notifyInstallListeners() {
  const available = Boolean(deferredPrompt);
  for (const listener of installListeners) {
    listener(available);
  }
}

export function isStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false;
  const displayModeStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone =
    'standalone' in navigator &&
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return displayModeStandalone || iosStandalone;
}

export function canPromptInstall(): boolean {
  return Boolean(deferredPrompt) && !isStandaloneApp();
}

export function onInstallAvailabilityChange(
  callback: (canInstall: boolean) => void
): () => void {
  installListeners.add(callback);
  callback(canPromptInstall());
  return () => {
    installListeners.delete(callback);
  };
}

export function initPwaInstallPromptListener(): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleBeforeInstallPrompt = (event: Event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notifyInstallListeners();
  };

  const handleAppInstalled = () => {
    deferredPrompt = null;
    notifyInstallListeners();
  };

  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  window.addEventListener('appinstalled', handleAppInstalled);

  return () => {
    window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.removeEventListener('appinstalled', handleAppInstalled);
  };
}

export async function promptPwaInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt) {
    return 'unavailable';
  }

  const promptEvent = deferredPrompt;
  await promptEvent.prompt();
  const choice = await promptEvent.userChoice;

  if (choice.outcome === 'accepted') {
    deferredPrompt = null;
    notifyInstallListeners();
  }

  return choice.outcome;
}

export async function registerServiceWorker(
  swPath = '/sw.js'
): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  try {
    return await navigator.serviceWorker.register(swPath, { scope: '/' });
  } catch {
    return null;
  }
} 
