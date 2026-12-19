export type ToastType = 'info' | 'success' | 'error';

export function showToast(message: string, type: ToastType = 'info', durationMs = 2600): void {
  if (typeof document === 'undefined') return;
  const toast = document.createElement('div');
  toast.className = `spectre-toast spectre-toast-${type}`;
  toast.textContent = message;
  toast.setAttribute('role', 'status');
  document.body.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('visible'));
  setTimeout(() => {
    toast.classList.remove('visible');
    setTimeout(() => toast.remove(), 200);
  }, durationMs);
}
