export type ToastKind = 'success' | 'error' | 'info';
export function toast(message: string, kind: ToastKind = 'info') {
  window.dispatchEvent(new CustomEvent('vaishnav:toast', { detail: { message, kind } }));
}
