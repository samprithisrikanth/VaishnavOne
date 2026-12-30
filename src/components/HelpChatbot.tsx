import { createPortal } from 'react-dom';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { BotMessageSquare, Loader2, MessageSquarePlus, Send, X } from 'lucide-react';
import { requestCampusHelp } from '@/lib/api';
import { ROLE_LABELS, type User } from '@/types';

type ChatMessage = { role: 'user' | 'assistant'; content: string };
const MAX_QUESTION_LENGTH = 1200;
const HISTORY_LENGTH = 16;
const studentSuggestions = [
  'Where do I check my assignments?',
  'How do I request a gate pass?',
  'How do I check my attendance?',
];
const campusSuggestions = [
  'Where are the official announcements?',
  'How do I find an upcoming campus event?',
];

export function HelpChatbot({ user, currentModule }: { user: User; currentModule: string }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [failedQuestion, setFailedQuestion] = useState(false);
  const panel = useRef<HTMLDialogElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const pendingRequest = useRef<AbortController | null>(null);
  const firstName = user.name.trim().split(/\s+/)[0];
  const suggestions = user.role === 'student' ? studentSuggestions : campusSuggestions;

  useEffect(() => () => pendingRequest.current?.abort(), []);

  useEffect(() => {
    if (open && !panel.current?.open) panel.current?.showModal();
  }, [open]);

  useEffect(() => {
    if (open) end.current?.scrollIntoView({ block: 'nearest' });
  }, [open, messages, busy, failedQuestion]);

  const close = useCallback(() => {
    setOpen(false);
    launcher.current?.focus({ preventScroll: true });
  }, []);

  async function sendMessage(value = input, retry = false) {
    const text = value.trim().slice(0, MAX_QUESTION_LENGTH);
    if (!text || pendingRequest.current) return;

    const controller = new AbortController();
    pendingRequest.current = controller;
    // Preserve the failed question in view, but send it only once when retrying.
    const history = retry ? messages.slice(0, -1) : messages;
    if (!retry) {
      setMessages([...messages, { role: 'user', content: text }]);
      setInput('');
    }
    setBusy(true);
    setFailedQuestion(false);
    try {
      const response = await requestCampusHelp({
        message: text,
        module: currentModule,
        history: history.slice(-HISTORY_LENGTH),
      }, controller.signal);
      if (controller.signal.aborted) return;
      const answer = response.data?.answer?.trim();
      if (!answer) throw new Error('Empty answer');
      setMessages(current => [...current, { role: 'assistant', content: answer }]);
    } catch {
      if (!controller.signal.aborted) setFailedQuestion(true);
    } finally {
      if (pendingRequest.current === controller) {
        pendingRequest.current = null;
        if (!controller.signal.aborted) setBusy(false);
      }
    }
  }

  function startNewChat() {
    pendingRequest.current?.abort();
    pendingRequest.current = null;
    setMessages([]);
    setInput('');
    setFailedQuestion(false);
    setBusy(false);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage();
  }

  return (
    <>
      <button ref={launcher}
        type="button" onClick={() => setOpen(true)} aria-label="Open Campus Help chatbot"
        title="Campus Help chatbot" aria-haspopup="dialog" aria-expanded={open}
        className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-brand-700 px-2.5 text-white shadow-sm transition hover:bg-brand-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:mr-1 sm:gap-2 sm:px-3">
        <BotMessageSquare size={19} aria-hidden="true" />
        <span className="text-xs font-semibold sm:hidden">Chat</span>
        <span className="hidden text-xs font-semibold sm:inline">Campus Help</span>
      </button>
      {open && createPortal(
        <dialog ref={panel} onClose={close} aria-labelledby="campus-help-title" className="vo-campus-chat m-0 ml-auto h-[min(600px,calc(100dvh-85px))] max-h-none w-[min(420px,calc(100vw-1.5rem))] max-w-none overflow-hidden rounded-2xl border border-brand-100 bg-white p-0 shadow-2xl open:flex open:flex-col">
          <header className="flex shrink-0 items-center gap-3 border-b border-brand-100 bg-brand-50 px-4 py-3.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-700 text-white"><BotMessageSquare size={21} aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
              <h2 id="campus-help-title" className="text-sm font-bold tracking-tight text-brand-950">Campus Help</h2>
              <p className="text-xs text-brand-700">{ROLE_LABELS[user.role]} assistant</p>
            </div>
            <button type="button" onClick={startNewChat} aria-label="Start a new chat" title="New chat" className="rounded-lg p-2 text-brand-700 transition hover:bg-brand-100"><MessageSquarePlus size={18} aria-hidden="true" /></button>
            <button type="button" onClick={() => panel.current?.close()} aria-label="Close Campus Help" className="rounded-lg p-2 text-brand-700 transition hover:bg-brand-100"><X size={19} aria-hidden="true" /></button>
          </header>

          <div role="log" aria-label="Conversation" aria-live="polite" className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-[#faf9fd] p-4">
            {messages.length === 0 && (
              <div className="rounded-xl border border-brand-100 bg-white p-4">
                <p className="text-sm font-semibold text-brand-950">{firstName ? 'Hi, ' + firstName + '!' : 'Hello!'}</p>
                <p className="mt-1 text-sm leading-6 text-slate-600">What can I help you with in VaishnavOne?</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {suggestions.map(question => (
                    <button key={question} type="button" onClick={() => void sendMessage(question)}
                      className="rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1.5 text-left text-xs font-medium text-brand-800 transition hover:border-brand-400 hover:bg-brand-100">{question}</button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((message, index) => (
              <div key={index} className={message.role === 'user' ? 'flex justify-end' : 'flex items-start gap-2'}>
                {message.role === 'assistant' && <span className="mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-100 text-brand-700"><BotMessageSquare size={15} aria-hidden="true" /></span>}
                <div className={'max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2.5 text-sm leading-6 ' + (
                  message.role === 'user' ? 'rounded-br-sm bg-brand-700 text-white' : 'rounded-bl-sm border border-brand-100 bg-white text-slate-800')}>
                  <span className="sr-only">{message.role === 'user' ? 'You: ' : 'Campus Help: '}</span>{message.content}
                </div>
              </div>
            ))}
            {busy && <div role="status" className="flex items-center gap-2 text-xs text-slate-600"><Loader2 size={15} className="animate-spin text-brand-700" aria-hidden="true" /> Preparing a reply</div>}
            {failedQuestion && (
              <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                Campus Help couldn’t respond. <button type="button" className="font-semibold underline" onClick={() => void sendMessage(messages[messages.length - 1]?.content, true)}>Try again</button>
              </div>
            )}
            <div ref={end} aria-hidden="true" />
          </div>

          <form onSubmit={submit} className="shrink-0 border-t border-brand-100 px-3 pb-3 pt-2.5">
            <div className="flex items-end gap-2">
              <textarea aria-label="Message Campus Help" value={input} onChange={e => setInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
                rows={1} maxLength={MAX_QUESTION_LENGTH} placeholder={messages.length ? 'Ask a follow-up…' : 'Ask about your campus workspace…'}
                className="min-h-11 min-w-0 max-h-24 flex-1 resize-y rounded-xl border border-brand-200 px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100" />
              <button type="submit" disabled={!input.trim() || busy} aria-label="Send message"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-700 text-white transition hover:bg-brand-800 disabled:opacity-40">
                <Send size={17} aria-hidden="true" />
              </button>
            </div>
            <p className="px-1 pt-2 text-xs text-slate-600">Campus Help can guide you through the app.</p>
          </form>
        </dialog>, document.body)
      }
    </>
  );
}
