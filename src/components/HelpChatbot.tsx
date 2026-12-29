import { createPortal } from 'react-dom';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { MessageCircle, X, Send, Loader2 } from 'lucide-react';

type ChatMessage = { role: 'user' | 'assistant'; content: string };
const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');

export function HelpChatbot({ role, currentModule }: { role: string; currentModule: string }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);

  async function sendMessage(value = input) {
    const text = value.trim().slice(0, 1000);
    if (!text || busy) return;
    const next = [...messages, { role: 'user' as const, content: text }];
    setMessages(next);
    setInput('');
    setError('');
    setBusy(true);
    try {
      const token = localStorage.getItem('vaishnav_access_token');
      const response = await fetch(`${API_URL}/assistant/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: text,
          module: currentModule,
          history: next.slice(-4, -1),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Unable to get a response.');
      setMessages((current) => [...current, { role: 'assistant', content: payload.data.answer }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant unavailable.');
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void sendMessage();
  }

  return (
    <>
      <button onClick={() => setOpen(!open)} aria-label={open ? 'Close help assistant' : 'Open help assistant'}
        title="Campus help" aria-expanded={open}
        className="mr-1 flex items-center gap-2 rounded-xl p-2 text-brand-700 transition hover:bg-brand-100 sm:bg-brand-50 sm:px-3">
        <MessageCircle size={18} />
        <span className="hidden text-xs font-semibold sm:inline">Campus help</span>
      </button>
      {open && createPortal(<>
        <button className="vo-menu-scrim fixed inset-0 z-[9997]" aria-label="Dismiss chat" onClick={() => setOpen(false)} />
        <section aria-label="Campus help" className="animate-scale-in fixed right-4 top-[70px] z-[9998] flex h-[min(560px,calc(100dvh-90px))] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_64px_rgba(30,17,45,0.2)]">
          <header className="flex items-center justify-between bg-[#7650A8] px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15"><MessageCircle size={20} /></span>
              <div><p className="text-sm font-semibold">VaishnavOne — Your Campus Companion</p><p className="text-[11px] text-white/75">App guidance · {role.replaceAll('_', ' ')}</p></div>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close help chat" className="rounded-lg p-2 hover:bg-white/15"><X size={18} /></button>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-3">
            {messages.length === 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-sm font-semibold text-slate-800">How can I help?</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">Ask me how to use a module, submit a request or find an approval workflow.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {['How do I apply for a gate pass?', 'How do I book a hall?', 'How do I track a complaint?'].map((q) => (
                    <button key={q} onClick={() => void sendMessage(q)} className="rounded-full border border-slate-200 bg-white px-2.5 py-1.5 text-left text-[11px] text-slate-600 hover:border-[#7650A8] hover:text-[#7650A8]">{q}</button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((message, index) => (
              <div key={`${index}-${message.role}`} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm leading-relaxed ${message.role === 'user' ? 'rounded-br-sm bg-[#7650A8] text-white' : 'rounded-bl-sm border border-slate-200 bg-white text-slate-700'}`}>{message.content}</div>
              </div>
            ))}
            {busy && <div className="flex items-center gap-2 text-xs text-slate-500"><Loader2 size={14} className="animate-spin" aria-label="Preparing response" /></div>}
            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
          </div>

          <form onSubmit={submit} className="flex items-end gap-2 border-t border-slate-200 bg-white p-3">
            <textarea value={input} onChange={(e) => setInput(e.target.value.slice(0, 1000))} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void sendMessage(); } }} rows={1} maxLength={1000} placeholder="Ask about this app…" className="max-h-24 min-h-10 flex-1 resize-none rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#7650A8]" />
            <button type="submit" disabled={!input.trim() || busy} aria-label="Send message" className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7650A8] text-white disabled:opacity-40"><Send size={16} /></button>
          </form>
          <p className="bg-white px-3 pb-2 text-[10px] text-slate-400">Guidance only. The assistant cannot approve requests or change records.</p>
        </section>
      </>, document.body)}
    </>
  );
}
