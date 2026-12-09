import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

type ToastKind = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  message: string;
  kind: ToastKind;
}

const ICONS: Record<ToastKind, React.ReactNode> = {
  success: <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />,
  error: <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />,
  info: <Info className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />,
};

const BORDER: Record<ToastKind, string> = {
  success: 'border-l-4 border-l-emerald-500',
  error: 'border-l-4 border-l-rose-500',
  info: 'border-l-4 border-l-blue-500',
};

export function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timers = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = (id: number) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setItems((old) => old.filter((x) => x.id !== id));
  };

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent).detail ?? {};
      const id = Date.now() + Math.random();
      const item: ToastItem = {
        id,
        message: String(detail.message ?? ''),
        kind: (detail.kind as ToastKind) ?? 'info',
      };

      setItems((old) => [...old, item].slice(-5));

      const timer = setTimeout(() => {
        setItems((old) => old.filter((x) => x.id !== id));
        timers.current.delete(id);
      }, 4500);

      timers.current.set(id, timer);
    };

    window.addEventListener('vaishnav:toast', handler);
    return () => window.removeEventListener('vaishnav:toast', handler);
  }, []);

  if (items.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed bottom-5 right-4 z-[11000] flex w-[min(26rem,calc(100vw-2rem))] flex-col-reverse gap-2"
      aria-live="polite"
      aria-label="Notifications"
    >
      {items.map((item) => (
        <div
          key={item.id}
          className={`pointer-events-auto flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xl animate-slide-in-right ${BORDER[item.kind]}`}
        >
          {ICONS[item.kind]}
          <p className="flex-1 text-sm leading-5 text-slate-700">{item.message}</p>
          <button
            onClick={() => dismiss(item.id)}
            aria-label="Dismiss notification"
            className="ml-1 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
