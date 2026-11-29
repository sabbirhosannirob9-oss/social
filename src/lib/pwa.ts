
export type InstallStatus =
  | 'available'
  | 'installed'
  | 'unavailable';

let deferredPrompt: any = null;

const listeners = new Set<(status: InstallStatus) => void>();

let currentStatus: InstallStatus = 'unavailable';

function updateStatus(status: InstallStatus) {
  currentStatus = status;

  listeners.forEach((listener) => {
    listener(status);
  });
}

export function getInstallStatus(): InstallStatus {
  return currentStatus;
}

export function subscribeInstallStatus(
  callback: (status: InstallStatus) => void
) {
  listeners.add(callback);
  callback(currentStatus);

  return () => {
    listeners.delete(callback);
  };
}

export function initializePWA() {
  if (typeof window === 'undefined') return;

  // Check if already installed
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as any).standalone === true;

  if (isStandalone) {
    updateStatus('installed');
  }

  // Browser supports install prompt
  window.addEventListener('beforeinstallprompt', (event: Event) => {
    event.preventDefault();

    deferredPrompt = event;

    updateStatus('available');
  });

  // App successfully installed
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    updateStatus('installed');
  });
}

export async function installPWA(): Promise<boolean> {
  if (!deferredPrompt) {
    return false;
  }

  try {
    const promptEvent = deferredPrompt;
    deferredPrompt = null;

    await promptEvent.prompt();

    const result = await promptEvent.userChoice;

    if (result?.outcome === 'accepted') {
      updateStatus('installed');
      return true;
    }

    updateStatus('available');
    return false;
  } catch (error) {
    console.error('PWA installation failed:', error);
    updateStatus('available');
    return false;
  }
}
