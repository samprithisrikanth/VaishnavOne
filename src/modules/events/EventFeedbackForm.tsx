import { useState } from 'react';
import { Star, MessageSquare, Loader2, CheckCircle2 } from 'lucide-react';
import { submitEventFeedback, getMyEventFeedback } from '@/lib/events';
import type { CampusEvent, FeedbackRating, EventFeedback } from './event.types';

interface EventFeedbackFormProps {
  event: CampusEvent;
  onClose: () => void;
}

export function EventFeedbackForm({ event, onClose }: EventFeedbackFormProps) {
  const [rating, setRating] = useState<FeedbackRating | 0>(0);
  const [hovered, setHovered] = useState<FeedbackRating | 0>(0);
  const [comments, setComments] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [existingFeedback, setExistingFeedback] =
    useState<EventFeedback | null>(null);
  const [checkingExisting, setCheckingExisting] = useState(true);

  // Check if user already submitted feedback
  useState(() => {
    void (async () => {
      try {
        const existing = await getMyEventFeedback(event.id);
        if (existing) {
          setExistingFeedback(existing);
          setRating(existing.rating);
          setComments(existing.comments ?? '');
        }
      } catch {
        // Silently ignore — user may not be authenticated yet
      } finally {
        setCheckingExisting(false);
      }
    })();
  });

  const LABELS: Record<FeedbackRating, string> = {
    1: 'Poor',
    2: 'Fair',
    3: 'Good',
    4: 'Very Good',
    5: 'Excellent',
  };

  async function handleSubmit() {
    if (rating === 0) {
      setError('Please select a star rating.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      await submitEventFeedback({
        event_id: event.id,
        rating: rating as FeedbackRating,
        comments: comments.trim() || undefined,
      });
      setSubmitted(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to submit feedback.'
      );
    } finally {
      setLoading(false);
    }
  }

  if (checkingExisting) {
    return (
      <div className="flex items-center justify-center gap-2 py-10 text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin" />
        Loading...
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="flex flex-col items-center gap-4 py-10 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100">
          <CheckCircle2 className="h-8 w-8 text-emerald-600" />
        </div>
        <div>
          <h3 className="text-lg font-semibold text-slate-900">
            Thank you for your feedback!
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Your response helps us improve future events.
          </p>
        </div>
        <button type="button" onClick={onClose} className="btn-primary mt-2">
          Close
        </button>
      </div>
    );
  }

  const displayRating = hovered || rating;

  return (
    <div className="space-y-5">
      {existingFeedback && (
        <div className="rounded-lg border border-brand-200 bg-brand-50 p-3 text-sm text-brand-700">
          You have already submitted feedback. You can update it below.
        </div>
      )}

      <div>
        <p className="text-sm font-medium text-slate-700">
          How would you rate this event?
        </p>

        <div className="mt-3 flex items-center gap-1">
          {([1, 2, 3, 4, 5] as FeedbackRating[]).map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => setRating(star)}
              onMouseEnter={() => setHovered(star)}
              onMouseLeave={() => setHovered(0)}
              aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
              className="p-1 transition"
            >
              <Star
                className={`h-8 w-8 transition ${
                  star <= displayRating
                    ? 'fill-amber-400 text-amber-400'
                    : 'text-slate-300'
                }`}
              />
            </button>
          ))}

          {displayRating > 0 && (
            <span className="ml-2 text-sm font-medium text-amber-600">
              {LABELS[displayRating as FeedbackRating]}
            </span>
          )}
        </div>
      </div>

      <div>
        <label
          htmlFor="feedback-comments"
          className="mb-1 flex items-center gap-1.5 text-sm font-medium text-slate-700"
        >
          <MessageSquare className="h-4 w-4 text-slate-400" />
          Comments (optional)
        </label>
        <textarea
          id="feedback-comments"
          value={comments}
          onChange={(e) => setComments(e.target.value)}
          placeholder="Share your thoughts about the event..."
          className="input min-h-[100px] resize-y"
          maxLength={1000}
        />
        <p className="mt-1 text-right text-xs text-slate-400">
          {comments.length}/1000
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="flex justify-end gap-3 border-t border-slate-100 pt-3">
        <button type="button" onClick={onClose} className="btn-secondary">
          Cancel
        </button>
        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={loading || rating === 0}
          className="btn-primary"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Star className="h-4 w-4" />
          )}
          {existingFeedback ? 'Update Feedback' : 'Submit Feedback'}
        </button>
      </div>
    </div>
  );
}
