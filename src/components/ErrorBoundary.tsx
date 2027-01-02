import { Component, type ErrorInfo, type ReactNode } from 'react';
import { LogOut, RotateCcw, ShieldAlert, Trash2 } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export default class ErrorBoundary extends Component<
  { children: ReactNode },
  State
> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected issue interrupted this screen.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Stay Fit UI error:', error, info.componentStack);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleClearCachesAndReload = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.unregister().catch(() => false)));
      }
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map(k => window.caches.delete(k).catch(() => false)));
      }
      window.sessionStorage.clear();
    } catch {
      // Ignore storage / cache API errors on restricted browsers.
    }
    window.location.reload();
  };

  handleReturnToLogin = () => {
    try {
      window.localStorage.removeItem('stayfit_session_user');
      window.sessionStorage.clear();
    } catch {
      // Ignore storage errors.
    }
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="error-fallback" role="alert">
        <div className="error-fallback-card">
          <span className="error-fallback-icon">
            <ShieldAlert size={24} />
          </span>
          <small>STAY FIT RECOVERY</small>
          <h1>Let&apos;s get you back on track.</h1>
          <p>{this.state.message}</p>
          <p className="muted">
            Your saved workouts, steps, and profile stay safe on this device.
          </p>
          <div className="error-fallback-actions">
            <button
              type="button"
              className="primary"
              onClick={this.handleReload}
            >
              <RotateCcw size={15} /> Reload Stay Fit
            </button>
            <button
              type="button"
              className="outline"
              onClick={() => void this.handleClearCachesAndReload()}
            >
              <Trash2 size={14} /> Clear cache &amp; reload
            </button>
            <button
              type="button"
              className="outline"
              onClick={this.handleReturnToLogin}
            >
              <LogOut size={14} /> Return to sign in
            </button>
          </div>
        </div>
      </div>
    );
  }
}
