import { useEffect, useState } from 'react';
import { Star, Loader2, MessageSquare, TrendingUp } from 'lucide-react';
import { getEventFeedbackSummary } from '@/lib/events';
import type { CampusEvent, FeedbackSummary, FeedbackRating } from './event.types';

interface EventFeedbackViewerProps {
  event: CampusEvent;
}

export function EventFeedbackViewer({ event }: EventFeedbackViewerProps) {
  const [summary, setSummary] = useState<FeedbackSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    void (async () => {
      try {
        const data = await getEventFeedbackSummary(event.id);
        setSummary(data);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to load feedback.'
        );
      } finally {
        setLoading(false);
      }
    })();
  }, [event.id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-8 text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading feedback...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
        {error}
      </div>
    );
  }

  if (!summary || summary.total_responses === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center">
        <MessageSquare className="h-9 w-9 text-slate-300" />
        <p className="text-sm text-slate-500">
          No feedback has been submitted for this event yet.
        </p>
      </div>
    );
  }

  const stars = ([5, 4, 3, 2, 1] as FeedbackRating[]);

  return (
    <div className="space-y-5">
      {/* Summary header */}
      <div className="flex flex-col items-center gap-1 rounded-xl bg-brand-50 py-6">
        <div className="flex items-baseline gap-2">
          <span className="text-5xl font-bold text-brand-700">
            {summary.average_rating.toFixed(1)}
          </span>
          <span className="text-lg text-brand-500">/ 5</span>
        </div>
        <div className="flex items-center gap-1 mt-1">
          {([1, 2, 3, 4, 5] as FeedbackRating[]).map((s) => (
            <Star
              key={s}
              className={`h-5 w-5 ${
                s <= Math.round(summary.average_rating)
                  ? 'fill-amber-400 text-amber-400'
                  : 'text-slate-300'
              }`}
            />
          ))}
        </div>
        <p className="mt-2 text-sm text-brand-600">
          Based on {summary.total_responses} response
          {summary.total_responses !== 1 ? 's' : ''}
        </p>
      </div>

      {/* Rating breakdown */}
      <div>
        <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700">
          <TrendingUp className="h-4 w-4 text-brand-600" />
          Rating Breakdown
        </h4>
        <div className="space-y-2">
          {stars.map((star) => {
            const count = summary.rating_breakdown[star] ?? 0;
            const pct =
              summary.total_responses > 0
                ? Math.round((count / summary.total_responses) * 100)
                : 0;
            return (
              <div key={star} className="flex items-center gap-3">
                <span className="w-4 text-right text-sm font-medium text-slate-600">
                  {star}
                </span>
                <Star className="h-4 w-4 fill-amber-400 text-amber-400 shrink-0" />
                <div className="flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-2 rounded-full bg-amber-400 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-8 text-right text-xs text-slate-500">
                  {count}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent comments */}
      {summary.recent_comments.length > 0 && (
        <div>
          <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700">
            <MessageSquare className="h-4 w-4 text-brand-600" />
            Recent Comments
          </h4>
          <div className="space-y-3">
            {summary.recent_comments.map((comment, i) => (
              <div
                key={i}
                className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700 leading-relaxed"
              >
                "{comment}"
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
