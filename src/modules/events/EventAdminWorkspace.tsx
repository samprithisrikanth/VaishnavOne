import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Bell, CalendarClock, Loader2, Save, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { ReportChart } from "@/components/ui/ReportChart";

type EventRow = {
  id: string;
  title: string;
  category: string;
  capacity: number;
  resource_requirements?: string[];
  event_date: string;
  start_time: string;
  end_time: string;
  venue_id: string;
  venue_name: string;
  department_name: string;
  registrations?: number;
  attendance?: number;
  feedback_count?: number;
  average_rating?: number;
  status: string;
};
type DepartmentRow = { id: string; name: string; code?: string };
type HallRow = { id: string; name: string; is_active?: boolean };
type EventSettings = {
  min_notice_hours: number;
  max_event_capacity: number;
  notify_admins_on_submission: boolean;
  notify_students_on_publish: boolean;
  notify_registrants_on_reschedule: boolean;
  campus_admin_permissions: Record<string, boolean>;
};
type Report = { events: number; registrations: number; attendance: number };
type DepartmentReport = {
  id: string;
  name: string;
  events: number;
  registrations: number;
  attendance: number;
};
type EventStats = {
  events: number;
  pending: number;
  registrations: number;
  attendance: number;
  feedback: number;
  average_rating: number;
  published: number;
};
type AuditRow = {
  id: string;
  actor_name: string;
  summary: string;
  actor_role: string;
  created_at: string;
};
type ApprovalRow = {
  id: string;
  event_id: string;
  approval_level: string;
  reviewer_name: string;
  reviewer_role: string;
  decision: string;
  comments?: string;
  reviewed_at: string;
};
export type EventAdminWorkspaceData = {
  events: EventRow[];
  halls: HallRow[];
  departments: DepartmentRow[];
  approvals: ApprovalRow[];
  audit_logs: AuditRow[];
  stats: EventStats | null;
  can_analytics?: boolean;
  period_reports?: { weekly: Report; monthly: Report } | null;
  department_stats?: DepartmentReport[] | null;
  settings: EventSettings;
};
type Workspace = EventAdminWorkspaceData;
const initialSettings: EventSettings = {
  min_notice_hours: 0,
  max_event_capacity: 5000,
  notify_admins_on_submission: true,
  notify_students_on_publish: true,
  notify_registrants_on_reschedule: true,
  campus_admin_permissions: {},
};
const initial: Workspace = {
  events: [],
  halls: [],
  departments: [],
  approvals: [],
  audit_logs: [],
  stats: null,
  settings: initialSettings,
};
const permissionLabels: Record<string, string> = {
  view_all: "View all events",
  review_events: "Approve or reject requests",
  manage_events: "Cancel and reschedule",
  manage_notifications: "Send event notifications",
  view_analytics: "View reports and analytics",
};

export function EventAdminWorkspace({
  role,
  onDataLoaded,
  refreshToken = 0,
}: {
  role: string;
  onDataLoaded?: (data: EventAdminWorkspaceData) => void;
  refreshToken?: number;
}) {
  const isSuper = role === "super_admin";
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  type AdminSection =
    | "notifications"
    | "weekly"
    | "departments"
    | "approvals"
    | "activity"
    | "policies";
  const [activeSection, setActiveSection] = useState<AdminSection | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await api.eventManagement.get("/workspace");
      const next = { ...initial, ...result.data };
      setData(next);
      onDataLoaded?.(next);
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : "Could not load event oversight.",
        "error",
      );
    } finally {
      setLoading(false);
    }
  }, [onDataLoaded]);
  useEffect(() => {
    void load();
  }, [load, refreshToken]);

  async function sendNotification(e: FormEvent) {
    e.preventDefault();
    setBusy("notification");
    try {
      const result = await api.eventManagement.post("/notifications", {
        title,
        message,
        department_id: departmentId || null,
      });
      toast(`Notification sent to ${result.data.sent} students.`, "success");
      setTitle("");
      setMessage("");
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : "Could not send event notification.",
        "error",
      );
    } finally {
      setBusy("");
    }
  }

  function changeNumberSetting(
    key: "min_notice_hours" | "max_event_capacity",
    value: number,
  ) {
    setData((current) => ({
      ...current,
      settings: { ...current.settings, [key]: value },
    }));
  }
  function changeToggleSetting(
    key:
      | "notify_admins_on_submission"
      | "notify_students_on_publish"
      | "notify_registrants_on_reschedule",
    value: boolean,
  ) {
    setData((current) => ({
      ...current,
      settings: { ...current.settings, [key]: value },
    }));
  }
  function changePermission(key: string, value: boolean) {
    setData((current) => ({
      ...current,
      settings: {
        ...current.settings,
        campus_admin_permissions: {
          ...current.settings.campus_admin_permissions,
          [key]: value,
        },
      },
    }));
  }
  async function saveSettings() {
    setBusy("settings");
    try {
      const result = await api.eventManagement.put("/settings", {
        settings: data.settings,
      });
      setData((current) => ({ ...current, settings: result.data }));
      toast("Event policies and permissions saved.", "success");
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : "Could not save event settings.",
        "error",
      );
    } finally {
      setBusy("");
    }
  }

  if (loading)
    return (
      <div className="card flex items-center gap-2 p-5 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading event oversight…
      </div>
    );
  const notificationOptions: [
    keyof Pick<
      EventSettings,
      | "notify_admins_on_submission"
      | "notify_students_on_publish"
      | "notify_registrants_on_reschedule"
    >,
    string,
  ][] = [
    ["notify_admins_on_submission", "Notify admins about new requests"],
    ["notify_students_on_publish", "Notify students when events publish"],
    [
      "notify_registrants_on_reschedule",
      "Notify registrants about schedule changes",
    ],
  ];
  const selectors: { id: AdminSection; label: string; style: string }[] = [
    {
      id: "notifications",
      label: "Notifications",
      style: "border-violet-200 bg-violet-50 text-violet-900",
    },
    {
      id: "weekly",
      label: "Weekly & monthly reports",
      style: "border-sky-200 bg-sky-50 text-sky-900",
    },
    {
      id: "departments",
      label: "Department performance",
      style: "border-emerald-200 bg-emerald-50 text-emerald-900",
    },
    ...(isSuper
      ? [
          {
            id: "approvals" as const,
            label: "Approval activity",
            style: "border-amber-200 bg-amber-50 text-amber-900",
          },
          {
            id: "activity" as const,
            label: "Event activity log",
            style: "border-slate-200 bg-slate-100 text-slate-800",
          },
          {
            id: "policies" as const,
            label: "Policies",
            style: "border-fuchsia-200 bg-fuchsia-50 text-fuchsia-900",
          },
        ]
      : []),
  ];
  return (
    <section className="space-y-6 rounded-2xl border border-violet-100 bg-white p-5 shadow-sm sm:p-8">
      <header className="border-b border-slate-100 pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-700">
          Event administration
        </p>
        <h2 className="mt-1 text-2xl font-bold text-navy-900">
          {isSuper
            ? "Platform controls and reports"
            : "Campus reports and notifications"}
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
          Choose a section to open its controls and information.
        </p>
      </header>
      <nav
        className="grid grid-cols-2 gap-3 pb-1 sm:grid-cols-3 xl:grid-cols-6"
        aria-label="Event administration sections"
      >
        {selectors.map(({ id, label, style }) => (
          <button
            key={id}
            type="button"
            aria-pressed={activeSection === id}
            onClick={() =>
              setActiveSection((current) => (current === id ? null : id))
            }
            className={`min-h-[76px] rounded-xl border px-4 py-3 text-left text-sm font-semibold leading-5 transition ${style} ${activeSection === id ? "ring-2 ring-violet-500 ring-offset-2 shadow-sm" : "hover:-translate-y-0.5 hover:shadow-sm"}`}
          >
            <span className="block">{label}</span>
            <span className="mt-1 block text-xs font-normal opacity-70">
              {activeSection === id
                ? "Selected · click to close"
                : "Click to view"}
            </span>
          </button>
        ))}
      </nav>
      <div className="border-t border-slate-200" />
      {!activeSection && (
        <p className="rounded-xl bg-slate-50 px-5 py-4 text-sm text-slate-500">
          Select one of the sections above. Its content will open here.
        </p>
      )}
      {activeSection === "notifications" && (
        <form
          onSubmit={(e) => void sendNotification(e)}
          className="space-y-5 rounded-2xl border-l-4 border-violet-500 bg-violet-50/70 p-5 sm:p-7"
        >
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-violet-100 p-2.5">
              <Bell className="h-5 w-5 text-violet-700" />
            </span>
            <div>
              <h3 className="text-lg font-semibold text-navy-900">
                Event notification
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Send an in-app update to all students or one department.
              </p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700">
              Notification title
              <input
                className="input mt-2 bg-white"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Title"
                maxLength={120}
                required
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Audience
              <select
                className="input mt-2 bg-white"
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
              >
                <option value="">All departments</option>
                {data.departments.map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block text-sm font-medium text-slate-700">
            Message
            <textarea
              className="input mt-2 min-h-28 resize-y bg-white"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write an event update for students…"
              maxLength={2000}
              required
            />
          </label>
          <button className="btn-primary" disabled={busy === "notification"}>
            <Bell className="h-4 w-4" />
            {busy === "notification" ? "Sending…" : "Send notification"}
          </button>
        </form>
      )}
      {activeSection === "policies" && isSuper && (
        <div className="space-y-6 rounded-2xl border border-fuchsia-200 bg-fuchsia-50/50 p-5 sm:p-7">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-fuchsia-100 p-2.5">
              <ShieldCheck className="h-5 w-5 text-fuchsia-800" />
            </span>
            <div>
              <h3 className="text-lg font-semibold text-navy-900">
                Global event policies
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Platform-wide limits, notification rules and Campus Admin
                access.
              </p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700">
              Minimum notice (hours)
              <input
                className="input mt-2 bg-white"
                type="number"
                min={0}
                max={720}
                value={data.settings.min_notice_hours}
                onChange={(e) =>
                  changeNumberSetting(
                    "min_notice_hours",
                    Number(e.target.value),
                  )
                }
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Maximum event capacity
              <input
                className="input mt-2 bg-white"
                type="number"
                min={1}
                max={100000}
                value={data.settings.max_event_capacity}
                onChange={(e) =>
                  changeNumberSetting(
                    "max_event_capacity",
                    Number(e.target.value),
                  )
                }
              />
            </label>
          </div>
          <div className="border-t border-fuchsia-200 pt-5">
            <h4 className="mb-3 text-sm font-semibold text-navy-900">
              Notification rules
            </h4>
            <div className="space-y-1">
              {notificationOptions.map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-3 border-b border-fuchsia-100 py-3 text-sm text-slate-700 last:border-0"
                >
                  <input
                    className="h-4 w-4 accent-violet-700"
                    type="checkbox"
                    checked={data.settings[key]}
                    onChange={(e) => changeToggleSetting(key, e.target.checked)}
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>
          <div className="border-t border-fuchsia-200 pt-5">
            <h4 className="mb-3 text-sm font-semibold text-navy-900">
              Campus Admin permissions
            </h4>
            <div className="grid gap-x-6 sm:grid-cols-2">
              {Object.entries(permissionLabels).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-3 border-b border-fuchsia-100 py-3 text-sm text-slate-700"
                >
                  <input
                    className="h-4 w-4 accent-violet-700"
                    type="checkbox"
                    checked={
                      data.settings.campus_admin_permissions?.[key] !== false
                    }
                    onChange={(e) => changePermission(key, e.target.checked)}
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>
          <button
            type="button"
            className="btn-primary"
            disabled={busy === "settings"}
            onClick={() => void saveSettings()}
          >
            <Save className="h-4 w-4" />
            {busy === "settings" ? "Saving…" : "Save policies"}
          </button>
        </div>
      )}
      {activeSection === "weekly" &&
        data.can_analytics &&
        data.period_reports && (
          <div className="grid gap-3 lg:grid-cols-3">
            {(["events", "registrations", "attendance"] as const).map(
              (metric) => (
                <ReportChart
                  key={metric}
                  title={metric.charAt(0).toUpperCase() + metric.slice(1)}
                  rows={(["weekly", "monthly"] as const).map((period) => ({
                    label: period === "weekly" ? "This week" : "This month",
                    value: data.period_reports![period][metric],
                  }))}
                />
              ),
            )}
          </div>
        )}
      {activeSection === "departments" && data.can_analytics && (
        <ReportChart
          title="Event registrations by department"
          rows={(data.department_stats || []).map((d) => ({
            label: d.name,
            value: d.registrations,
          }))}
        />
      )}
      {activeSection === "departments" && data.can_analytics && (
        <div className="space-y-8">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-5 sm:p-7">
            <div className="flex items-center gap-3">
              <span className="rounded-xl bg-slate-200/80 p-2.5">
                <CalendarClock className="h-5 w-5 text-slate-700" />
              </span>
              <div>
                <h3 className="text-lg font-semibold text-navy-900">
                  Department activity
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Events across campus departments.
                </p>
              </div>
            </div>
            <div className="mt-5 divide-y divide-slate-200">
              {data.departments.map((department) => {
                const count = data.events.filter(
                  (event) => event.department_name === department.name,
                ).length;
                return (
                  <div
                    key={department.id}
                    className="flex items-center justify-between gap-4 py-4 text-sm"
                  >
                    <span className="font-medium text-slate-700">
                      {department.name}
                    </span>
                    <span className="rounded-full bg-white px-3 py-1 font-semibold text-violet-800">
                      {count} events
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 sm:p-7">
            <h3 className="text-lg font-semibold text-navy-900">
              Department event performance
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Participation and attendance by department.
            </p>
            <div className="mt-5 divide-y divide-emerald-100">
              {(data.department_stats || []).map((department) => (
                <div
                  key={department.id}
                  className="grid gap-2 py-4 sm:grid-cols-[minmax(220px,1fr)_auto] sm:items-center"
                >
                  <span className="font-medium text-slate-700">
                    {department.name}
                  </span>
                  <span className="text-sm text-slate-600">
                    {department.events} events · {department.registrations}{" "}
                    registrations · {department.attendance} attended
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {activeSection === "approvals" && isSuper && (
        <div className="overflow-hidden rounded-2xl border border-amber-200 bg-amber-50/60">
          <div className="border-b border-amber-100 px-5 py-4 sm:px-7">
            <h3 className="text-lg font-semibold text-navy-900">
              Approval activity
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Recorded event approval decisions.
            </p>
          </div>
          <div className="max-h-[32rem] divide-y divide-amber-100 overflow-auto px-5 sm:px-7">
            {data.approvals.map((row) => (
              <div
                key={row.id}
                className="grid gap-2 py-5 text-sm sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <span className="text-slate-700">
                  <b>{row.reviewer_name}</b> {row.decision} ·{" "}
                  {row.approval_level.replaceAll("_", " ")} review ·{" "}
                  {data.events.find((event) => event.id === row.event_id)
                    ?.title || row.event_id}
                </span>
                <span className="text-xs text-slate-500">
                  {row.reviewed_at
                    ? new Date(row.reviewed_at).toLocaleString()
                    : ""}
                </span>
              </div>
            ))}
            {!data.approvals.length && (
              <p className="py-6 text-sm text-slate-500">
                No approval decisions recorded yet.
              </p>
            )}
          </div>
        </div>
      )}
      {activeSection === "activity" && isSuper && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100/80">
          <div className="border-b border-slate-200 px-5 py-4 sm:px-7">
            <h3 className="text-lg font-semibold text-navy-900">
              Event activity log
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Important actions performed in event management.
            </p>
          </div>
          <div className="max-h-[32rem] divide-y divide-slate-200 overflow-auto px-5 sm:px-7">
            {data.audit_logs.map((row) => (
              <div
                key={row.id}
                className="grid gap-2 py-5 text-sm sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <span className="text-slate-700">
                  <b>{row.actor_name}</b> · {row.summary}
                </span>
                <span className="text-xs text-slate-500">
                  {row.actor_role?.replaceAll("_", " ")} ·{" "}
                  {row.created_at
                    ? new Date(row.created_at).toLocaleString()
                    : ""}
                </span>
              </div>
            ))}
            {!data.audit_logs.length && (
              <p className="py-6 text-sm text-slate-500">
                No activity has been logged yet.
              </p>
            )}
          </div>
        </div>
      )}{" "}
    </section>
  );
}
