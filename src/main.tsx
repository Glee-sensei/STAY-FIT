import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import './index.css';

const CACHE_RECOVERY_KEY = 'stayfit_cache_recovered_v1';

async function recoverFromStaleCache() {
  try {
    if (window.sessionStorage.getItem(CACHE_RECOVERY_KEY) === '1') {
      return;
    }
    window.sessionStorage.setItem(CACHE_RECOVERY_KEY, '1');
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(r => r.unregister().catch(() => false)));
    }
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map(k => window.caches.delete(k).catch(() => false)));
    }
    window.location.reload();
  } catch {
    // Never trap the user in an error loop if storage/caches are unavailable.
  }
}

// Recover cleanly if a stale deployment left old cached chunks referenced.
window.addEventListener('vite:preloadError', event => {
  event.preventDefault();
  void recoverFromStaleCache();
});

// Render React immediately so service worker registration issues can never
// prevent the app from booting on iPhone/iPad Safari or restricted WebViews.
const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>
  );
}

// Register the PWA service worker safely after initial mount.
function initServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    void import('virtual:pwa-register')
      .then(({ registerSW }) => {
        try {
          registerSW({
            immediate: false,
            onRegisterError(err) {
              console.warn('Stay Fit service worker registration skipped:', err);
            },
            onNeedRefresh() {
              // Automatically refresh caches cleanly on next navigation.
              try {
                window.sessionStorage.removeItem(CACHE_RECOVERY_KEY);
              } catch {
                // Ignore storage errors.
              }
            },
          });
        } catch (err) {
          console.warn('Stay Fit service worker setup skipped:', err);
        }
      })
      .catch(err => {
        console.warn('Stay Fit PWA helper unavailable:', err);
      });
  } catch (err) {
    console.warn('Stay Fit service worker unsupported:', err);
  }
}

if (document.readyState === 'complete') {
  window.setTimeout(initServiceWorker, 0);
} else {
  window.addEventListener('load', () => window.setTimeout(initServiceWorker, 0), {
    once: true,
  });
}
