'use client';

import { useEffect, useState } from 'react';

const TOAST_DURATION_MS = 5000;

const TOAST_STYLES = {
  error: { accent: '#f87171', label: 'Error', icon: '!' },
  warning: { accent: '#fbbf24', label: 'Warning', icon: '!' },
  success: { accent: '#22d3ee', label: 'Success', icon: '\u2713' },
  info: { accent: '#22d3ee', label: 'Notice', icon: 'i' },
};

export default function AdCanvasToasts() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    const handleToast = (event) => {
      const { message, type = 'error' } = event.detail || {};
      if (!message) return;
      const id = `${Date.now()}-${Math.random()}`;
      setToasts((current) => [...current, { id, message, type }].slice(-4));
      window.setTimeout(() => {
        setToasts((current) => current.filter((toast) => toast.id !== id));
      }, TOAST_DURATION_MS);
    };

    window.addEventListener('adcanvas:toast', handleToast);
    return () => window.removeEventListener('adcanvas:toast', handleToast);
  }, []);

  return (
    <div className="adcanvas-toast-viewport" aria-live="polite" aria-relevant="additions">
      {toasts.map((toast) => {
        const style = TOAST_STYLES[toast.type] || TOAST_STYLES.error;
        return (
          <div
            className="adcanvas-toast"
            key={toast.id}
            role={toast.type === 'error' ? 'alert' : 'status'}
            style={{ '--toast-accent': style.accent }}
          >
            <span className="adcanvas-toast-icon" aria-hidden="true">{style.icon}</span>
            <span className="adcanvas-toast-message">{toast.message}</span>
            <button
              type="button"
              className="adcanvas-toast-close"
              aria-label={`Dismiss ${style.label.toLowerCase()} notification`}
              onClick={() => setToasts((current) => current.filter((item) => item.id !== toast.id))}
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}