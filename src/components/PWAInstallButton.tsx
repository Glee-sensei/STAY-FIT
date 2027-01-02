import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  MoreVertical,
  Share,
  Smartphone,
  X,
} from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);

  useEffect(() => {
    const standalone =
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(display-mode: standalone)').matches) ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true;
    setIsInstalled(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));
    setIsAndroid(/android/.test(ua));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    isAndroid,
    install,
  };
}

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'auth' | 'hero';
}

export default function PWAInstallButton({
  variant = 'header',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [platformTab, setPlatformTab] = useState<'android' | 'ios'>('android');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setPlatformTab(isIOS ? 'ios' : 'android');
  }, [isIOS]);

  if (isInstalled) {
    return null;
  }

  const appUrl =
    typeof window !== 'undefined' ? window.location.origin : '';

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else {
      setPlatformTab(isIOS ? 'ios' : 'android');
      setCopied(false);
      setShowGuide(true);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = appUrl;
      textarea.setAttribute('readonly', 'true');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  const isMobile = isIOS || isAndroid;

  const label =
    variant === 'header'
      ? isInstallable
        ? 'Install App'
        : 'Get App'
      : variant === 'hero'
        ? isInstallable
          ? 'Install App'
          : isIOS
            ? 'Install on iPhone'
            : isAndroid
              ? 'Install on Android'
              : 'Get app · Android & iPhone'
        : isInstallable
          ? 'Install App'
          : isIOS
            ? 'Install on iPhone'
            : isAndroid
              ? 'Install on Android'
              : 'Get app · Android & iPhone';

  const buttonClass =
    variant === 'sidebar'
      ? 'nav pwa-install-sidebar'
      : variant === 'auth'
        ? 'outline wide pwa-install-auth'
        : variant === 'hero'
          ? 'pwa-install-hero'
          : 'pwa-install-header';

  return (
    <>
      <button
        type="button"
        className={buttonClass}
        onClick={handleClick}
        aria-label={
          isInstallable
            ? 'Install Stay Fit app'
            : 'Use Stay Fit on mobile and install app'
        }
      >
        {isInstallable ? (
          <Download size={variant === 'header' ? 14 : 16} />
        ) : (
          <Smartphone size={variant === 'header' ? 14 : 16} />
        )}
        <span>{label}</span>
      </button>

      {showGuide && (
        <div
          className="pwa-guide-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="pwa-guide-modal"
            onClick={e => e.stopPropagation()}
          >
            <div className="pwa-guide-head">
              <div>
                <small>STAY FIT MOBILE APP</small>
                <h3 id="pwa-guide-title">Use Stay Fit on your phone</h3>
              </div>
              <button
                type="button"
                className="pwa-guide-close"
                aria-label="Close install guide"
                onClick={() => setShowGuide(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="pwa-guide-availability">
              <Smartphone size={13} /> Available for Android &amp; iPhone
            </div>

            {!isMobile && (
              <p className="pwa-guide-intro">
                Open Stay Fit on your phone&apos;s browser and save it to your
                home screen for full-screen workouts and offline access.
              </p>
            )}

            <div className="pwa-guide-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={platformTab === 'android'}
                className={platformTab === 'android' ? 'active' : ''}
                onClick={() => setPlatformTab('android')}
              >
                Android
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={platformTab === 'ios'}
                className={platformTab === 'ios' ? 'active' : ''}
                onClick={() => setPlatformTab('ios')}
              >
                iPhone (iOS)
              </button>
            </div>

            {platformTab === 'ios' ? (
              <>
                <ol className="pwa-guide-steps">
                  <li>
                    <span>1</span>
                    <div>
                      Open this link in <strong>Safari</strong> on your iPhone
                      or iPad.
                    </div>
                  </li>
                  <li>
                    <span>2</span>
                    <div>
                      Tap the <strong>Share</strong> icon{' '}
                      <Share size={13} className="pwa-inline-icon" /> in the
                      browser bar, then choose <strong>Add to Home Screen</strong>.
                    </div>
                  </li>
                  <li>
                    <span>3</span>
                    <div>
                      Tap <strong>Add</strong> to launch Stay Fit full-screen
                      with offline workout access.
                    </div>
                  </li>
                </ol>
                <p className="pwa-ios-note">
                  Opened this inside another app or browser? Copy the link below
                  and open it in <strong>Safari</strong> to see Add to Home
                  Screen.
                </p>
              </>
            ) : (
              <ol className="pwa-guide-steps">
                <li>
                  <span>1</span>
                  <div>
                    Open this link in <strong>Chrome</strong> on your Android
                    phone.
                  </div>
                </li>
                <li>
                  <span>2</span>
                  <div>
                    Tap the menu icon{' '}
                    <MoreVertical size={13} className="pwa-inline-icon" /> in
                    the top-right corner.
                  </div>
                </li>
                <li>
                  <span>3</span>
                  <div>
                    Choose <strong>Install app</strong> or{' '}
                    <strong>Add to Home screen</strong> to launch Stay Fit like
                    a native app.
                  </div>
                </li>
              </ol>
            )}

            {appUrl && (
              <div className="pwa-copy-row">
                <input
                  type="text"
                  value={appUrl}
                  readOnly
                  aria-label="Stay Fit mobile app link"
                  onFocus={e => e.currentTarget.select()}
                />
                <button
                  type="button"
                  className="pwa-copy-btn"
                  onClick={() => void handleCopyLink()}
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copied ? 'Copied' : 'Copy link'}</span>
                </button>
              </div>
            )}

            <button
              type="button"
              className="primary full"
              onClick={() => setShowGuide(false)}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
}
