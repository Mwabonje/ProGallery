import React, { Component, ErrorInfo, ReactNode } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { HelmetProvider } from 'react-helmet-async';
import { registerSW } from 'virtual:pwa-register';

// Cleanup stale service workers in dev and iframe environments to prevent blank cache screens
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const isDevPreview = 
    window.location.hostname.includes('run.app') || 
    window.location.hostname === 'localhost' || 
    window.location.hostname === '127.0.0.1';

  if (isDevPreview) {
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      for (const reg of registrations) {
        reg.unregister().catch(() => {});
      }
    }).catch(() => {});
  } else {
    try {
      registerSW({
        onOfflineReady() {
          console.log('App is ready to work offline.');
        },
      });
    } catch (e) {
      // Ignore SW registration issues in unsupported environments
    }
  }
}

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class RootErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('RootErrorBoundary caught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#0b0f17',
          color: '#ffffff',
          fontFamily: "'Plus Jakarta Sans', sans-serif",
          padding: '24px',
          textAlign: 'center'
        }}>
          <div style={{
            maxWidth: '520px',
            background: 'rgba(255,255,255,0.05)',
            padding: '32px',
            borderRadius: '16px',
            border: '1px solid rgba(255,255,255,0.1)'
          }}>
            <h2 style={{ fontSize: '20px', fontWeight: 'bold', marginBottom: '8px' }}>
              Mwabonje Photography
            </h2>
            <p style={{ fontSize: '14px', color: '#94a3b8', marginBottom: '20px' }}>
              The application encountered a temporary display issue.
            </p>
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, error: null });
                  window.location.reload();
                }}
                style={{
                  padding: '10px 24px',
                  borderRadius: '9999px',
                  backgroundColor: '#10b981',
                  color: '#ffffff',
                  border: 'none',
                  fontWeight: 600,
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
              >
                Reload Page
              </button>
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, error: null });
                  window.location.href = '/dashboard';
                }}
                style={{
                  padding: '10px 24px',
                  borderRadius: '9999px',
                  backgroundColor: 'rgba(255,255,255,0.1)',
                  color: '#ffffff',
                  border: '1px solid rgba(255,255,255,0.2)',
                  fontWeight: 600,
                  fontSize: '13px',
                  cursor: 'pointer'
                }}
              >
                Go to Dashboard
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const shouldHydrateSsrBlog = (container: HTMLElement): boolean => {
  try {
    const rawPath = window.location.pathname || '/';
    const cleanPath = rawPath === '/' ? '/' : rawPath.replace(/\/+$/, '');
    if (!cleanPath.startsWith('/blog/') || cleanPath === '/blog') return false;

    const rawSlug = cleanPath.slice('/blog/'.length);
    if (!rawSlug || rawSlug.includes('/')) return false;
    const decodedSlug = decodeURIComponent(rawSlug);

    const ssrSlug = container.getAttribute('data-ssr-blog');
    if (!ssrSlug || ssrSlug !== decodedSlug || container.firstElementChild === null) {
      return false;
    }

    const dataScript = document.getElementById('__INITIAL_BLOG_DATA__');
    if (!dataScript || !dataScript.textContent) return false;
    const parsed = JSON.parse(dataScript.textContent);
    return Boolean(
      parsed &&
        typeof parsed === 'object' &&
        parsed.slug === decodedSlug &&
        typeof parsed.title === 'string' &&
        typeof parsed.content === 'string'
    );
  } catch {
    return false;
  }
};

const appTree = (
  <RootErrorBoundary>
    <HelmetProvider>
      <App />
    </HelmetProvider>
  </RootErrorBoundary>
);

if (shouldHydrateSsrBlog(rootElement)) {
  ReactDOM.hydrateRoot(rootElement, appTree, {
    onRecoverableError(error) {
      console.warn('Hydration recovery warning:', error);
    },
  });
} else {
  const root = ReactDOM.createRoot(rootElement);
  root.render(appTree);
}