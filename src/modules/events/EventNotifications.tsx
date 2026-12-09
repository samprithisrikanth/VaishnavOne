import { useEffect, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  XCircle,
  Calendar,
  Award,
  Loader2,
  CheckCheck,
  X,
} from 'lucide-react';
import {
  getMyEventNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from '@/lib/events';
import type { EventNotification, NotificationType } from './event.types';

interface EventNotificationsProps {
  onClose: () => void;
}

const NOTIFICATION_ICONS: Record<NotificationType, React.ReactNode> = {
  event_approved: <CheckCircle2 className="h-5 w-5 text-emerald-600" />,
  event_rejected: <XCircle className="h-5 w-5 text-red-500" />,
  event_reminder: <Calendar className="h-5 w-5 text-brand-600" />,
  registration_confirmed: <CheckCircle2 className="h-5 w-5 text-brand-600" />,
  attendance_recorded: <CheckCheck className="h-5 w-5 text-emerald-600" />,
  certificate_ready: <Award className="h-5 w-5 text-amber-500" />,
};

const NOTIFICATION_BG: Record<NotificationType, string> = {
  event_approved: 'bg-emerald-50',
  event_rejected: 'bg-red-50',
  event_reminder: 'bg-brand-50',
  registration_confirmed: 'bg-brand-50',
  attendance_recorded: 'bg-emerald-50',
  certificate_ready: 'bg-amber-50',
};

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60_000);
  const hours = Math.floor(diff / 3_600_000);
  const days = Math.floor(diff / 86_400_000);

  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

export function EventNotificationsPanel({ onClose }: EventNotificationsProps) {
  const [notifications, setNotifications] = useState<EventNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void load();
  }, []);

  async function load() {
    try {
      const data = await getMyEventNotifications();
      setNotifications(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load notifications.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleMarkRead(id: string) {
    try {
      await markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
    } catch {
      // Silently ignore single-notification mark errors
    }
  }

  async function handleMarkAllRead() {
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to mark notifications as read.'
      );
    } finally {
      setMarkingAll(false);
    }
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-end bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="mt-16 w-full max-w-sm rounded-2xl bg-white shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-label="Event notifications"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 p-4">
          <div className="flex items-center gap-2">
            <BellRing className="h-5 w-5 text-brand-600" />
            <h3 className="font-semibold text-slate-900">Notifications</h3>
            {unreadCount > 0 && (
              <span className="rounded-full bg-brand-600 px-2 py-0.5 text-xs font-bold text-white">
                {unreadCount}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                disabled={markingAll}
                className="text-xs text-brand-600 hover:text-brand-700 disabled:opacity-50"
              >
                {markingAll ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  'Mark all read'
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              aria-label="Close notifications"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="max-h-[calc(100vh-180px)] overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading...
            </div>
          ) : error ? (
            <div className="p-4 text-sm text-red-600">{error}</div>
          ) : notifications.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-12 text-center">
              <Bell className="h-9 w-9 text-slate-300" />
              <p className="text-sm text-slate-500">
                No notifications yet.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-50">
              {notifications.map((notif) => (
                <button
                  key={notif.id}
                  type="button"
                  onClick={() => {
                    if (!notif.is_read) void handleMarkRead(notif.id);
                  }}
                  className={`w-full px-4 py-3 text-left transition ${
                    notif.is_read
                      ? 'bg-white hover:bg-slate-50'
                      : `${NOTIFICATION_BG[notif.type]} hover:brightness-95`
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 shrink-0">
                      {NOTIFICATION_ICONS[notif.type]}
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-900 leading-snug">
                        {notif.message}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {notif.event_title}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {timeAgo(notif.created_at)}
                      </p>
                    </div>

                    {!notif.is_read && (
                      <div className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" />
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Notification bell button — shows unread count badge and opens the panel.
 */
interface EventNotificationBellProps {
  unreadCount: number;
  onClick: () => void;
}

export function EventNotificationBell({
  unreadCount,
  onClick,
}: EventNotificationBellProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="btn-secondary relative"
      aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
    >
      <Bell className="h-4 w-4" />
      Notifications
      {unreadCount > 0 && (
        <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-brand-600 text-[10px] font-bold text-white">
          {unreadCount > 9 ? '9+' : unreadCount}
        </span>
      )}
    </button>
  );
}
