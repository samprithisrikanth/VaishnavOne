import { Loader } from '@/components/ui/Loader';
import { useCallback, useEffect, useState } from 'react';
import { MessageCircle, RefreshCw } from 'lucide-react';
import { api } from '@/lib/api';

type AnonymousFeedback = {
  id: string;
  category: string;
  target?: string;
  message: string;
  created_at: string;
};

type StudentSuggestion = {
  id: string;
  title: string;
  category?: string;
  suggestion: string;
  status?: string;
  created_at: string;
};

export function AnonymousFeedbackPage() {
  const [feedback, setFeedback] = useState<AnonymousFeedback[]>([]);
  const [suggestions, setSuggestions] = useState<StudentSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [feedbackResult, suggestionsResult] = await Promise.all([
        api.from('anonymous_feedback')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500),
        api.from('student_suggestions')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(500),
      ]);
      if (feedbackResult.error) throw new Error(feedbackResult.error.message || 'Unable to load anonymous feedback.');
      if (suggestionsResult.error) throw new Error(suggestionsResult.error.message || 'Unable to load student suggestions.');
      setFeedback((feedbackResult.data || []) as AnonymousFeedback[]);
      setSuggestions((suggestionsResult.data || []) as StudentSuggestion[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load anonymous feedback.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="space-y-4 rounded-2xl border border-violet-200 bg-white p-5 shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-violet-950">
            <MessageCircle size={20} /> Student Feedback & Suggestions
          </h1>
          <p className="mt-1 text-sm text-slate-600">Review anonymous feedback and student suggestions.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="flex items-center gap-2 rounded-lg border border-violet-200 px-3 py-2 text-sm font-semibold text-violet-800 disabled:opacity-50">
          <RefreshCw size={15} /> Refresh
        </button>
      </header>
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {loading ? <p className="py-8 text-center text-sm text-slate-500"><Loader /></p> : <>
        <section className="space-y-3">
          <h2 className="font-semibold text-violet-950">Anonymous feedback</h2>
          {feedback.length ? <div className="divide-y divide-violet-100 rounded-xl border border-violet-100">
            {feedback.map((row) => (
              <article key={row.id} className="space-y-2 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-slate-900">{row.category}</h3>
                    {row.target && <p className="mt-1 text-sm text-slate-600">Context: {row.target}</p>}
                  </div>
                  <time className="text-xs text-slate-500">{new Date(row.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}</time>
                </div>
                <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{row.message}</p>
              </article>
            ))}
          </div> : <p className="rounded-xl border border-dashed border-violet-200 p-5 text-center text-sm text-slate-500">No anonymous feedback has been submitted yet.</p>}
        </section>
        <section className="space-y-3">
          <h2 className="font-semibold text-violet-950">Student suggestions</h2>
          {suggestions.length ? <div className="divide-y divide-violet-100 rounded-xl border border-violet-100">
            {suggestions.map((row) => (
              <article key={row.id} className="space-y-2 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-slate-900">{row.title}</h3>
                    {row.category && <p className="mt-1 text-xs font-medium text-violet-700">{row.category}</p>}
                  </div>
                  <div className="text-right">
                    <time className="block text-xs text-slate-500">{new Date(row.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}</time>
                    {row.status && <span className="text-xs text-slate-500">{row.status}</span>}
                  </div>
                </div>
                <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{row.suggestion}</p>
              </article>
            ))}
          </div> : <p className="rounded-xl border border-dashed border-violet-200 p-5 text-center text-sm text-slate-500">No student suggestions have been submitted yet.</p>}
        </section>
      </>}
    </section>
  );
}
