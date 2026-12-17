export function showToast(message, type = 'error') {
  if (typeof window === 'undefined') return;
  const text = typeof message === 'string'
    ? message
    : message?.message || message?.error || String(message ?? '');
  window.dispatchEvent(new CustomEvent('adcanvas:toast', {
    detail: { message: text, type },
  }));
}