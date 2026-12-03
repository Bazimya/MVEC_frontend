import { Component } from 'react';

/**
 * Catches a crash while rendering so the person sees what happened and a way forward,
 * instead of a blank page. (A crash in one effect used to unmount the whole app.)
 */
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch(error, info) { console.error('Page crashed:', error, info?.componentStack); }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="empty-state" role="alert" style={{ maxWidth: 520, margin: '12vh auto', padding: 24, textAlign: 'center' }}>
        <h3>Something went wrong on this page</h3>
        <p>Your cart and orders are safe. Reload the page to try again. If it keeps happening, tell Ikiguzi support what you were doing.</p>
        <button type="button" className="gradient-btn" onClick={() => window.location.reload()}>Reload the page</button>
        <a className="outline-btn" href="/" style={{ marginLeft: 8 }}>Go to the home page</a>
      </div>
    );
  }
}
