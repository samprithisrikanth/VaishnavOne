import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export function Modal({
  open,
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  size = 'md',
  maxWidth,
}: {
  open?: boolean;
  isOpen?: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  maxWidth?: string;
}) {
  const visible = open ?? isOpen ?? false;
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!visible || !panel.current) return;
    const trigger = document.activeElement;
    const dialog = panel.current;
    if (!dialog.contains(trigger)) dialog.focus({ preventScroll: true });
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const handler = (e: KeyboardEvent) => {
      const dialog = panel.current;
      const dialogs = document.querySelectorAll('.vo-dialog');
      if (!dialog || e.defaultPrevented || dialog !== dialogs[dialogs.length - 1]) return;
      if (e.key === 'Escape') onClose();
      if (e.key !== 'Tab') return;
      const choices = Array.from(dialog.querySelectorAll<HTMLElement>(
        'a[href],button,input,textarea,select,[tabindex]'
      )).filter(item => item.tabIndex >= 0 && !item.matches(':disabled') && item.getClientRects().length);
      const first = choices[0] ?? dialog;
      const last = choices[choices.length - 1] ?? dialog;
      if (document.activeElement === (e.shiftKey ? first : last) || document.activeElement === dialog || !dialog.contains(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [visible, onClose]);

  if (!visible) return null;

  const sizes = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' };

  return createPortal(
    <div className="fixed inset-0 z-[10050] flex items-center justify-center p-4" role="presentation">
      <div
        className="absolute inset-0 vo-scrim"
        onClick={onClose}
      />
      <div
        role="dialog"
        ref={panel}
        tabIndex={-1}
        aria-modal="true"
        aria-label={title}
        className={`vo-dialog relative w-full ${maxWidth || sizes[size]} bg-white max-h-[90dvh] overflow-hidden flex flex-col outline-none`}
      >
        {/* Header */}
        <div className="vo-dialog-header flex items-center justify-between gap-4 px-5 sm:px-6 py-5 border-b border-brand-100">
          <div className="min-w-0 break-words"><h3 className="text-lg font-semibold tracking-tight text-brand-950">{title}</h3>{subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}</div>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            className="p-2 rounded-full bg-white shadow-sm text-brand-700 hover:bg-brand-100 hover:rotate-90 transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {/* Body */}
        <div className="overflow-y-auto overscroll-contain px-5 sm:px-6 py-5">{children}</div>
      </div>
    </div>,
    document.body
  );
}
