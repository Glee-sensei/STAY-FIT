import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RotateCcw, ShieldAlert } from 'lucide-react';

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

  handleResetView = () => {
    try {
      window.sessionStorage.clear();
    } catch {
      // Ignore storage errors.
    }
    this.setState({ hasError: false, message: '' });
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
              onClick={this.handleResetView}
            >
              Try again
            </button>
          </div>
        </div>
      </div>
    );
  }
}
