import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  CalendarDays,
  Check,
  HeartPulse,
  KeyRound,
  Loader2,
  MapPin,
  RefreshCw,
  X,
} from "lucide-react";
import type { User } from "@/types";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { ServiceFeedbackPanel } from "@/components/ServiceFeedbackPanel";
import { ReportChart } from "@/components/ui/ReportChart";

type MedicalStatus =
  | "PENDING_STAFF_APPROVAL"
  | "STAFF_REJECTED"
  | "PENDING_CARETAKER_APPROVAL"
  | "CARETAKER_REJECTED"
  | "ENTRY_APPROVED"
  | "CHECKED_IN"
  | "COMPLETED";
type MedicalRequest = {
  id: string;
  request_code: string;
  student_id: string;
  student_name: string;
  register_number: string;
  department_id: string;
  department_name: string;
  academic_year: string;
  section: string;
  reason: string;
  description: string;
  status: MedicalStatus;
  requested_at: string;
  staff_reviewer_name?: string;
  staff_reviewed_at?: string;
  staff_remarks?: string;
  caretaker_reviewer_name?: string;
  caretaker_reviewed_at?: string;
  caretaker_remarks?: string;
  checked_in_at?: string;
  checked_out_at?: string;
  visit_exit_at?: string;
  visit_disposition?:
    | "sent_home"
    | "resting_at_apollo_shine"
    | "emergency_transfer";
  visit_disposition_note?: string;
  visit_disposition_by_name?: string;
  visit_disposition_at?: string;
  approval_history: {
    action: string;
    actor_name: string;
    status: MedicalStatus;
    remarks?: string;
    at: string;
  }[];
};
type StudentProfile = {
  student_id: string;
  full_name: string;
  register_number: string;
  department_id: string;
  department_name: string;
  academic_year: string;
  section: string;
};
type ScannedPass = {
  id: string;
  request_code: string;
  student_name: string;
  register_number: string;
  department_name: string;
  academic_year: string;
  section: string;
  reason: string;
  description: string;
  staff_reviewer_name: string;
  staff_reviewed_at: string;
  staff_remarks: string;
};
type Announcement = {
  id: string;
  title: string;
  description: string;
  category: string;
  event_date: string;
  event_time: string;
  venue: string;
  audience: "all" | "department";
  department_ids: string[];
  status: "active" | "cancelled";
  approval_status?: "pending" | "approved" | "rejected";
  review_remarks?: string;
  submitted_by_name?: string;
};
type MedicalDepartment = { id: string; name: string };
type ViewTab = "scan" | "students" | "feedback";

const reasons = [
  "General illness",
  "Headache/Fever",
  "Stomach pain",
  "Injury",
  "Menstrual health concern",
  "Other",
];
const statusLabels: Record<MedicalStatus, string> = {
  PENDING_STAFF_APPROVAL: "Waiting for staff",
  STAFF_REJECTED: "Declined by staff",
  PENDING_CARETAKER_APPROVAL: "Staff approved — pass ready",
  CARETAKER_REJECTED: "Entry declined",
  ENTRY_APPROVED: "Entry approved",
  CHECKED_IN: "In medical room",
  COMPLETED: "Visit completed",
};
const statusClasses: Record<MedicalStatus, string> = {
  PENDING_STAFF_APPROVAL: "bg-amber-100 text-amber-800",
  STAFF_REJECTED: "bg-rose-100 text-rose-800",
  PENDING_CARETAKER_APPROVAL: "bg-violet-100 text-violet-800",
  CARETAKER_REJECTED: "bg-rose-100 text-rose-800",
  ENTRY_APPROVED: "bg-emerald-100 text-emerald-800",
  CHECKED_IN: "bg-sky-100 text-sky-800",
  COMPLETED: "bg-slate-100 text-slate-700",
};
const inputClass =
  "w-full rounded-lg border border-violet-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-100";
const buttonClass =
  "inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";
const formatDate = (date?: string) =>
  date
    ? new Date(date).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";
const indiaDateKey = (date?: string) =>
  date
    ? new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(date))
    : "";
const formatEventDate = (date: string) =>
  date
    ? new Date(`${date}T00:00:00+05:30`).toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
      })
    : "";

function StatusPill({ status }: { status: MedicalStatus }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusClasses[status]}`}
    >
      {statusLabels[status]}
    </span>
  );
}

function EntryPass({
  record,
  onClose,
  embedded = false,
}: {
  record: MedicalRequest;
  onClose: () => void;
  embedded?: boolean;
}) {
  const [pass, setPass] = useState<{ otp: string; expires_at: string } | null>(
    null,
  );
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void api.medical
      .get(`/requests/${encodeURIComponent(record.id)}/pass`)
      .then(({ data }: { data: { otp: string; expires_at: string } }) => {
        if (active) setPass(data);
      })
      .catch((cause: Error) => {
        if (active) setError(cause.message || "Unable to load entry pass.");
      });
    return () => {
      active = false;
    };
  }, [record.id]);
  const passContent = (
    <>
      <div className="rounded-xl border border-violet-200 bg-violet-50/70 p-4">
        <p className="font-semibold text-violet-950">{record.student_name}</p>
        <p className="mt-1 text-sm text-slate-600">
          Register no. {record.register_number || "Not on profile"}
        </p>
        <p className="mt-3 text-sm">
          <b>Staff approval:</b> Approved
        </p>
        <p className="mt-1 text-sm">
          <b>Request ID:</b> {record.request_code}
        </p>
      </div>
      {pass ? (
        <div className="mt-4 rounded-xl border border-violet-200 bg-white px-4 py-6 text-center">
          <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">
            One-time Apollo Shine code
          </p>
          <p className="mt-2 font-mono text-4xl font-bold tracking-[0.35em] text-violet-950">
            {pass.otp}
          </p>
          <p className="mt-3 text-xs text-slate-500">
            Valid until {formatDate(pass.expires_at)}. Show this code to the
            caretaker.
          </p>
        </div>
      ) : (
        <div className="flex h-32 items-center justify-center text-sm text-slate-500">
          {error || <Loader2 className="animate-spin text-violet-600" />}
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-rose-700">
          {error}
        </p>
      )}
    </>
  );
  if (embedded)
    return (
      <section className="mt-5 rounded-xl border border-violet-200 bg-white p-4">
        <h3 className="font-semibold text-violet-950">Digital entry pass</h3>
        <p className="mt-1 text-xs text-slate-500">
          Show this one-time code to the caretaker for verification.
        </p>
        <div className="mt-3">{passContent}</div>
      </section>
    );
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="w-full max-w-md rounded-2xl border border-violet-200 bg-white p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">
              Apollo Shine Medical Room
            </p>
            <h2 className="mt-1 text-xl font-bold text-slate-900">
              Digital Entry Pass
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-violet-50"
            aria-label="Close pass"
          >
            <X size={18} />
          </button>
        </div>
        <div className="mt-4">{passContent}</div>
      </section>
    </div>
  );
}

function MedicalPassCodeEntry({
  onVerify,
}: {
  onVerify: (otp: string) => Promise<void>;
}) {
  const [otp, setOtp] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState("");
  const verify = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!/^\d{8}$/.test(otp)) {
      setError("Enter the 8-digit code shown on the student’s pass.");
      return;
    }
    setVerifying(true);
    setError("");
    try {
      await onVerify(otp);
      setOtp("");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to verify this pass code.",
      );
    } finally {
      setVerifying(false);
    }
  };
  return (
    <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 sm:p-5">
      <div>
        <h2 className="font-semibold text-violet-950">
          OTP & Student Data Entry
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          Enter the student’s one-time code to verify staff approval and record
          the in time.
        </p>
      </div>
      <form
        onSubmit={(event) => void verify(event)}
        className="mt-4 flex flex-wrap items-end gap-3"
      >
        <label className="min-w-[220px] flex-1 text-sm font-medium text-slate-700">
          8-digit student code
          <input
            required
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{8}"
            maxLength={8}
            value={otp}
            onChange={(event) =>
              setOtp(event.target.value.replace(/\D/g, "").slice(0, 8))
            }
            className={`${inputClass} mt-1 text-center font-mono text-xl tracking-[0.3em]`}
            placeholder="00000000"
          />
        </label>
        <button
          type="submit"
          disabled={verifying || otp.length !== 8}
          className={`${buttonClass} bg-violet-700 text-white hover:bg-violet-800`}
        >
          {verifying ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <KeyRound size={16} />
          )}
          Verify student code
        </button>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-sm text-rose-700">
          {error}
        </p>
      )}
    </section>
  );
}

export function ApolloShinePage({
  user,
  view = "default",
}: {
  user: User;
  view?:
    | "default"
    | "announcements"
    | "health-care"
    | "updates"
    | "medicine-stocks";
}) {
  const isStudent = user.role === "student";
  const isStaff = user.role === "staff";
  const isHod = user.role === "hod";
  const isCaretaker = user.role === "apollo_caretaker";
  const isAdmin = user.role === "campus_admin" || user.role === "super_admin";
  const [requests, setRequests] = useState<MedicalRequest[]>([]);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [medicalDepartments, setMedicalDepartments] = useState<
    MedicalDepartment[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [reason, setReason] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [actionId, setActionId] = useState("");
  const [activeTab, setActiveTab] = useState<ViewTab>("scan");
  const [studentTab, setStudentTab] = useState<
    "request" | "feedback" | "announcements"
  >("request");
  const [adminTab, setAdminTab] = useState<
    "stocks" | "announcements" | "feedback"
  >("stocks");
  const [announcementRemarks, setAnnouncementRemarks] = useState<
    Record<string, string>
  >({});
  const [studentRecordsMonth, setStudentRecordsMonth] = useState(() =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
    }).format(new Date()),
  );
  const [monthlyRecords, setMonthlyRecords] = useState<MedicalRequest[]>([]);
  const [monthlyRecordsLoading, setMonthlyRecordsLoading] = useState(false);
  const [announcementDraft, setAnnouncementDraft] = useState({
    title: "",
    description: "",
    category: "General Medical Update",
    event_date: "",
    event_time: "",
    venue: "",
    audience: "all" as "all" | "department",
    department_id: "",
  });
  const [announcementSubmitting, setAnnouncementSubmitting] = useState(false);
  const [editingAnnouncementId, setEditingAnnouncementId] = useState("");
  const [detailsRequest, setDetailsRequest] = useState<MedicalRequest | null>(
    null,
  );
  const [scannedPass, setScannedPass] = useState<{
    otp: string;
    record: ScannedPass;
  } | null>(null);
  const [reviewRequest, setReviewRequest] = useState<MedicalRequest | null>(
    null,
  );
  const [reviewRemarks, setReviewRemarks] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const jobs: Promise<any>[] = [];
      let requestsIndex = -1,
        profileIndex = -1,
        announcementsIndex = -1,
        departmentsIndex = -1;
      if (
        ((isStudent || isStaff) && view === "default") ||
        (isCaretaker && view === "health-care")
      ) {
        requestsIndex = jobs.length;
        jobs.push(api.medical.get("/requests"));
      }
      if (isStudent && view === "default") {
        profileIndex = jobs.length;
        jobs.push(api.medical.get("/profile"));
      }
      const loadAnnouncements =
        (isCaretaker && view === "updates") ||
        (isAdmin && view === "medicine-stocks") ||
        ((isStudent || isStaff) && view === "default") ||
        view === "announcements";
      if (loadAnnouncements) {
        announcementsIndex = jobs.length;
        jobs.push(api.medical.get("/announcements"));
      }
      if (isCaretaker && view === "updates") {
        departmentsIndex = jobs.length;
        jobs.push(api.medical.get("/departments"));
      }
      const result = await Promise.all(jobs);
      if (requestsIndex >= 0) setRequests(result[requestsIndex].data || []);
      if (profileIndex >= 0) setProfile(result[profileIndex].data);
      if (announcementsIndex >= 0)
        setAnnouncements(result[announcementsIndex].data || []);
      if (departmentsIndex >= 0)
        setMedicalDepartments(result[departmentsIndex].data || []);
    } catch (cause) {
      toast(
        cause instanceof Error
          ? cause.message
          : "Unable to load Apollo Shine records.",
        "error",
      );
    } finally {
      setLoading(false);
    }
  }, [isAdmin, isCaretaker, isStaff, isStudent, view]);
  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (
      !isCaretaker ||
      view !== "health-care" ||
      activeTab !== "students" ||
      !/^\d{4}-\d{2}$/.test(studentRecordsMonth)
    )
      return;
    let current = true;
    setMonthlyRecordsLoading(true);
    void api.medical
      .get(`/student-records?month=${encodeURIComponent(studentRecordsMonth)}`)
      .then(({ data }: { data: MedicalRequest[] }) => {
        if (current) setMonthlyRecords(data || []);
      })
      .catch((cause: Error) => {
        if (current)
          toast(
            cause.message || "Unable to load monthly student records.",
            "error",
          );
      })
      .finally(() => {
        if (current) setMonthlyRecordsLoading(false);
      });
    return () => {
      current = false;
    };
  }, [activeTab, isCaretaker, studentRecordsMonth, view]);

  const submitRequest = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!reason) return;
    setSubmitting(true);
    try {
      await api.medical.post("/requests", { reason, description });
      setReason("");
      setDescription("");
      toast("Medical room request sent to department staff.", "success");
      await reload();
    } catch (cause) {
      toast(
        cause instanceof Error ? cause.message : "Unable to submit request.",
        "error",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openReview = (record: MedicalRequest) => {
    setReviewRequest(record);
    setReviewRemarks("");
  };
  const submitReview = async (decision: "approve" | "reject") => {
    if (!reviewRequest) return;
    setActionId(reviewRequest.id);
    try {
      const action = "staff-review";
      await api.medical.post(
        `/requests/${encodeURIComponent(reviewRequest.id)}/${action}`,
        { decision, remarks: reviewRemarks },
      );
      toast(
        decision === "approve"
          ? "Request approved. The student’s entry pass is ready."
          : "Request declined.",
        "success",
      );
      setReviewRequest(null);
      await reload();
    } catch (cause) {
      toast(
        cause instanceof Error ? cause.message : "Unable to review request.",
        "error",
      );
    } finally {
      setActionId("");
    }
  };

  const checkIn = async (otp: string) => {
    setActionId("checkin");
    try {
      const response = await api.medical.post("/check-in", { otp });
      toast(
        `${response.data.student_name} checked in to Apollo Shine.`,
        "success",
      );
      setScannedPass(null);
      await reload();
      setActiveTab("scan");
    } catch (cause) {
      toast(
        cause instanceof Error
          ? cause.message
          : "Unable to check in this pass.",
        "error",
      );
    } finally {
      setActionId("");
    }
  };
  const verifyPass = async (otp: string) => {
    const response = await api.medical.post("/verify-pass", { otp });
    setScannedPass({ otp, record: response.data });
  };
  const checkOut = async (
    record: MedicalRequest,
    disposition: NonNullable<MedicalRequest["visit_disposition"]>,
    note = "",
  ) => {
    setActionId(record.id);
    try {
      await api.medical.post(
        `/requests/${encodeURIComponent(record.id)}/check-out`,
        { disposition, note },
      );
      toast(
        disposition === "sent_home"
          ? `${record.student_name} marked as sent home.`
          : disposition === "emergency_transfer"
            ? `${record.student_name} emergency transfer recorded.`
            : `${record.student_name} marked as resting in Apollo Shine.`,
        "success",
      );
      await reload();
      setActiveTab("scan");
    } catch (cause) {
      toast(
        cause instanceof Error ? cause.message : "Unable to check out student.",
        "error",
      );
    } finally {
      setActionId("");
    }
  };
  const submitAnnouncement = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    setAnnouncementSubmitting(true);
    try {
      const payload = {
        title: announcementDraft.title,
        description: announcementDraft.description,
        category: announcementDraft.category,
        event_date: announcementDraft.event_date,
        event_time: announcementDraft.event_time,
        venue: announcementDraft.venue,
        audience: announcementDraft.audience,
        department_ids:
          announcementDraft.audience === "department"
            ? [announcementDraft.department_id]
            : [],
      };
      if (editingAnnouncementId)
        await api.medical.patch(
          `/announcements/${encodeURIComponent(editingAnnouncementId)}`,
          payload,
        );
      else await api.medical.post("/announcements", payload);
      setAnnouncementDraft({
        title: "",
        description: "",
        category: "General Medical Update",
        event_date: "",
        event_time: "",
        venue: "",
        audience: "all",
        department_id: "",
      });
      setEditingAnnouncementId("");
      toast(
        editingAnnouncementId
          ? "Update resubmitted to Campus Admin for approval."
          : "Update submitted to Campus Admin for approval.",
        "success",
      );
      await reload();
    } catch (cause) {
      toast(
        cause instanceof Error
          ? cause.message
          : "Unable to submit healthcare update.",
        "error",
      );
    } finally {
      setAnnouncementSubmitting(false);
    }
  };
  const editAnnouncement = (item: Announcement) => {
    setEditingAnnouncementId(item.id);
    setAnnouncementDraft({
      title: item.title,
      description: item.description,
      category: item.category,
      event_date: item.event_date,
      event_time: item.event_time,
      venue: item.venue,
      audience: item.audience,
      department_id: item.department_ids?.[0] || "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const cancelAnnouncement = async (item: Announcement) => {
    if (!window.confirm(`Cancel “${item.title}”?`)) return;
    try {
      await api.medical.patch(`/announcements/${encodeURIComponent(item.id)}`, {
        status: "cancelled",
      });
      toast("Healthcare update cancelled.", "success");
      await reload();
    } catch (cause) {
      toast(
        cause instanceof Error ? cause.message : "Unable to cancel the update.",
        "error",
      );
    }
  };
  const reviewAnnouncement = async (
    item: Announcement,
    decision: "approve" | "reject",
  ) => {
    setActionId(item.id);
    try {
      await api.medical.post(
        `/announcements/${encodeURIComponent(item.id)}/review`,
        { decision, remarks: announcementRemarks[item.id] || "" },
      );
      toast(
        decision === "approve"
          ? "Apollo Shine announcement approved. Students, HODs, and Staff have been notified."
          : "Apollo Shine announcement rejected.",
        "success",
      );
      await reload();
    } catch (cause) {
      toast(
        cause instanceof Error
          ? cause.message
          : "Unable to review this Apollo Shine announcement.",
        "error",
      );
    } finally {
      setActionId("");
    }
  };

  const tabs: { id: ViewTab; label: string }[] = [
    { id: "scan", label: "OTP & Student Data Entry" },
    { id: "students", label: "Student Data" },
    { id: "feedback", label: "Student suggestions & feedback" },
  ];
  const inside = requests.filter((item) => item.status === "CHECKED_IN");
  const returnedHome = requests.filter((item) => item.status === "COMPLETED");
  const returnedToday = returnedHome.filter(
    (record) =>
      record.visit_disposition === "sent_home" &&
      indiaDateKey(record.checked_out_at) ===
        indiaDateKey(new Date().toISOString()),
  );

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3 border-l-4 border-violet-500 pl-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {view === "updates"
              ? "Apollo Shine Updates"
              : view === "announcements"
                ? "Apollo Shine Announcements"
                : view === "medicine-stocks"
                  ? "Apollo Shine"
                  : isCaretaker
                    ? "Health Care"
                    : "Apollo Shine Medical Room"}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {view === "updates"
              ? "Review healthcare announcements and scheduled visits."
              : view === "announcements"
                ? "Approved Apollo Shine notices for your department."
                : view === "medicine-stocks"
                  ? "Medicine stocks and Campus Admin announcement review."
                  : isStudent
                    ? "Request a visit, follow approvals, and see healthcare updates."
                    : isStaff
                      ? "Review medical room permission requests from your department."
                      : "Scan passes, record check-in and check-out, and review student records."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void reload()}
          className={`${buttonClass} border border-violet-200 bg-white text-violet-800 hover:bg-violet-50`}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </header>

      {isStudent && (
        <nav
          aria-label="Apollo Shine sections"
          className="flex flex-wrap gap-2"
        >
          {(
            [
              ["request", "Request a medical room visit"],
              ["feedback", "Student suggestions & feedback"],
              ["announcements", "Apollo Shine announcements"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStudentTab(id)}
              aria-current={studentTab === id ? "page" : undefined}
              className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${studentTab === id ? "border-violet-300 bg-violet-100 text-violet-950" : "border-violet-100 bg-white text-slate-600 hover:bg-violet-50"}`}
            >
              {label}
            </button>
          ))}
        </nav>
      )}

      {isAdmin && view === "medicine-stocks" && (
        <nav
          aria-label="Apollo Shine administration sections"
          className="flex flex-wrap gap-2"
        >
          {(
            [
              ["stocks", "Medicine Stocks"],
              ["announcements", "Announcement approvals"],
              ["feedback", "Student feedback"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setAdminTab(id)}
              aria-current={adminTab === id ? "page" : undefined}
              className={`rounded-xl border px-4 py-3 text-sm font-semibold ${adminTab === id ? "border-violet-300 bg-violet-100 text-violet-950" : "border-violet-100 bg-white text-slate-600 hover:bg-violet-50"}`}
            >
              {label}
              {id === "announcements" &&
              announcements.filter((item) => item.approval_status === "pending")
                .length > 0
                ? ` · ${announcements.filter((item) => item.approval_status === "pending").length}`
                : ""}
            </button>
          ))}
        </nav>
      )}

      {isCaretaker && view === "health-care" && (
        <nav
          aria-label="Health Care sections"
          className="grid grid-cols-1 gap-2 sm:grid-cols-3"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-current={activeTab === tab.id ? "page" : undefined}
              className={`rounded-xl border px-3 py-3 text-sm font-semibold transition ${activeTab === tab.id ? "border-violet-300 bg-violet-100 text-violet-950" : "border-violet-100 bg-white text-slate-600 hover:bg-violet-50"}`}
            >
              {tab.label}
              {tab.id === "scan" && inside.length > 0
                ? ` · ${inside.length} inside`
                : ""}
            </button>
          ))}
        </nav>
      )}

      {isCaretaker && view === "updates" && (
        <>
          <form
            onSubmit={submitAnnouncement}
            className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 shadow-sm sm:p-5"
          >
            <div className="mb-4 flex items-center gap-2">
              <Bell size={18} className="text-violet-700" />
              <div>
                <h2 className="font-semibold text-violet-950">
                  Circulate an Apollo Shine announcement
                </h2>
                <p className="text-xs text-slate-600">
                  Campus Admin approval is required before the selected audience
                  is notified.
                </p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                Title
                <input
                  required
                  maxLength={160}
                  value={announcementDraft.title}
                  onChange={(event) =>
                    setAnnouncementDraft({
                      ...announcementDraft,
                      title: event.target.value,
                    })
                  }
                  className={`${inputClass} mt-1`}
                  placeholder="Healthcare update title"
                />
              </label>
              <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                Information
                <textarea
                  required
                  maxLength={3000}
                  rows={3}
                  value={announcementDraft.description}
                  onChange={(event) =>
                    setAnnouncementDraft({
                      ...announcementDraft,
                      description: event.target.value,
                    })
                  }
                  className={`${inputClass} mt-1 resize-y`}
                  placeholder="Write the information for students"
                />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Category
                <select
                  value={announcementDraft.category}
                  onChange={(event) =>
                    setAnnouncementDraft({
                      ...announcementDraft,
                      category: event.target.value,
                    })
                  }
                  className={`${inputClass} mt-1`}
                >
                  {[
                    "Gynaecologist Visit",
                    "Special Health Checkup",
                    "Health Awareness",
                    "General Medical Update",
                  ].map((category) => (
                    <option key={category}>{category}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-medium text-slate-700">
                Audience
                <select
                  value={announcementDraft.audience}
                  onChange={(event) =>
                    setAnnouncementDraft({
                      ...announcementDraft,
                      audience: event.target.value as "all" | "department",
                    })
                  }
                  className={`${inputClass} mt-1`}
                >
                  <option value="all">All students, HODs, and Staff</option>
                  <option value="department">Selected departments</option>
                </select>
              </label>
              {announcementDraft.audience === "department" && (
                <label className="text-sm font-medium text-slate-700">
                  Department
                  <select
                    required
                    value={announcementDraft.department_id}
                    onChange={(event) =>
                      setAnnouncementDraft({
                        ...announcementDraft,
                        department_id: event.target.value,
                      })
                    }
                    className={`${inputClass} mt-1`}
                  >
                    <option value="">Select department</option>
                    {medicalDepartments.map((department) => (
                      <option key={department.id} value={department.id}>
                        {department.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="text-sm font-medium text-slate-700">
                Date (optional)
                <input
                  type="date"
                  value={announcementDraft.event_date}
                  onChange={(event) =>
                    setAnnouncementDraft({
                      ...announcementDraft,
                      event_date: event.target.value,
                    })
                  }
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Time (optional)
                <input
                  type="time"
                  value={announcementDraft.event_time}
                  onChange={(event) =>
                    setAnnouncementDraft({
                      ...announcementDraft,
                      event_time: event.target.value,
                    })
                  }
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                Venue (optional)
                <input
                  maxLength={160}
                  value={announcementDraft.venue}
                  onChange={(event) =>
                    setAnnouncementDraft({
                      ...announcementDraft,
                      venue: event.target.value,
                    })
                  }
                  className={`${inputClass} mt-1`}
                  placeholder="Apollo Shine Medical Room"
                />
              </label>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={announcementSubmitting}
                className={`${buttonClass} bg-violet-700 text-white hover:bg-violet-800`}
              >
                <Bell size={16} />
                {announcementSubmitting
                  ? "Submitting…"
                  : editingAnnouncementId
                    ? "Resubmit for approval"
                    : "Submit for approval"}
              </button>
              {editingAnnouncementId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingAnnouncementId("");
                    setAnnouncementDraft({
                      title: "",
                      description: "",
                      category: "General Medical Update",
                      event_date: "",
                      event_time: "",
                      venue: "",
                      audience: "all",
                      department_id: "",
                    });
                  }}
                  className={`${buttonClass} border border-violet-200 bg-white text-violet-800 hover:bg-violet-50`}
                >
                  Stop editing
                </button>
              )}
            </div>
          </form>
          <section className="overflow-hidden rounded-2xl border border-violet-200 bg-violet-50/50">
            <div className="flex items-center gap-2 border-b border-violet-100 bg-violet-100/70 px-4 py-3">
              <Bell size={17} className="text-violet-700" />
              <h2 className="font-semibold text-violet-950">
                Your healthcare updates
              </h2>
            </div>
            {loading ? (
              <Loading />
            ) : (
              <AnnouncementList
                items={announcements}
                isCaretaker
                onEdit={editAnnouncement}
                onCancel={(item) => void cancelAnnouncement(item)}
              />
            )}
          </section>
        </>
      )}

      {isStudent && studentTab === "request" && (
        <>
          <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 sm:p-5">
            <div className="mb-4 flex items-center gap-2">
              <HeartPulse className="text-violet-700" size={20} />
              <div>
                <h2 className="font-semibold text-violet-950">
                  Request a medical room visit
                </h2>
                <p className="text-xs text-slate-500">
                  Your profile details are filled from your student account.
                </p>
              </div>
            </div>
            {profile && (
              <div className="mb-4 grid gap-2 rounded-xl border border-violet-100 bg-white p-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <p>
                  <b>Student:</b> {profile.full_name}
                </p>
                <p>
                  <b>Register no.:</b>{" "}
                  {profile.register_number || "Not provided in profile"}
                </p>
                <p>
                  <b>Department:</b> {profile.department_name || "Not assigned"}
                </p>
                <p>
                  <b>Year:</b> {profile.academic_year || "Not provided"}
                </p>
                <p>
                  <b>Section:</b> {profile.section || "No sections available"}
                </p>
              </div>
            )}
            <form
              onSubmit={submitRequest}
              className="grid gap-3 sm:grid-cols-2"
            >
              <label className="text-sm font-medium text-slate-700">
                Reason
                <select
                  required
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  className={`${inputClass} mt-1`}
                >
                  <option value="">Select a reason</option>
                  {reasons.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                Description{" "}
                <span className="font-normal text-slate-400">(optional)</span>
                <textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={1500}
                  rows={3}
                  className={`${inputClass} mt-1 resize-y`}
                  placeholder="Share any details that may help the staff review your request."
                />
              </label>
              <p className="text-xs text-slate-500 sm:col-span-2">
                Request time: recorded automatically when submitted. Your
                request first goes to department staff.
              </p>
              <div className="sm:col-span-2">
                <button
                  disabled={submitting || !profile?.department_id}
                  className={`${buttonClass} bg-violet-700 text-white hover:bg-violet-800`}
                >
                  <HeartPulse size={16} />
                  {submitting ? "Submitting…" : "Submit visit request"}
                </button>
                {profile && !profile.department_id && (
                  <span className="ml-3 text-xs text-rose-700">
                    Your profile needs a department before requesting a visit.
                  </span>
                )}
              </div>
            </form>
          </section>
          <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white">
            <div className="border-b border-violet-100 bg-violet-50/60 px-4 py-3">
              <h2 className="font-semibold text-violet-950">
                My requests and approval history
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Select a request to view its notes, approval history, and entry
                pass.
              </p>
            </div>
            {loading ? (
              <Loading />
            ) : requests.length === 0 ? (
              <Empty text="Your submitted requests will appear here." />
            ) : (
              <div className="space-y-2 bg-violet-50/40 p-3 sm:p-4">
                {requests.map((record) => (
                  <RequestRow
                    key={record.id}
                    record={record}
                    isStudent
                    onViewDetails={() => setDetailsRequest(record)}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}
      {isStudent && studentTab === "feedback" && (
        <ServiceFeedbackPanel user={user} service="apollo_shine" />
      )}
      {isStudent && studentTab === "announcements" && (
        <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white">
          <div className="border-b border-violet-100 bg-violet-50/70 px-4 py-3">
            <h2 className="font-semibold text-violet-950">
              Apollo Shine announcements
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Notices approved by Campus Admin.
            </p>
          </div>
          {loading ? (
            <Loading />
          ) : (
            <AnnouncementList
              items={announcements}
              isCaretaker={false}
              onEdit={() => undefined}
              onCancel={() => undefined}
            />
          )}
        </section>
      )}

      {isStaff && (
        <>
          <section className="overflow-hidden rounded-2xl border border-violet-200 bg-violet-50/50">
            <div className="border-b border-violet-100 px-4 py-3">
              <h2 className="font-semibold text-violet-950">
                Medical Room Permission Requests
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Only requests from students in your authorised department are
                shown.
              </p>
            </div>
            {loading ? (
              <Loading />
            ) : requests.length === 0 ? (
              <Empty text="No department requests have been submitted." />
            ) : (
              <div className="space-y-3 p-3 sm:p-4">
                {requests.map((record) => (
                  <RequestRow
                    key={record.id}
                    record={record}
                    isStudent={false}
                    canReview={record.status === "PENDING_STAFF_APPROVAL"}
                    onReview={() => openReview(record)}
                  />
                ))}
              </div>
            )}
          </section>
          <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white">
            <div className="border-b border-violet-100 bg-violet-50/70 px-4 py-3">
              <h2 className="font-semibold text-violet-950">
                Apollo Shine announcements
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Notices approved by Campus Admin.
              </p>
            </div>
            {loading ? (
              <Loading />
            ) : (
              <AnnouncementList
                items={announcements}
                isCaretaker={false}
                onEdit={() => undefined}
                onCancel={() => undefined}
              />
            )}
          </section>
        </>
      )}
      {isHod && view === "announcements" && (
        <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white">
          <div className="border-b border-violet-100 bg-violet-50/70 px-4 py-3">
            <h2 className="font-semibold text-violet-950">
              Apollo Shine announcements
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Notices approved by Campus Admin for your department.
            </p>
          </div>
          {loading ? (
            <Loading />
          ) : (
            <AnnouncementList
              items={announcements}
              isCaretaker={false}
              onEdit={() => undefined}
              onCancel={() => undefined}
            />
          )}
        </section>
      )}

      {view === "medicine-stocks" &&
        (isAdmin || isCaretaker) &&
        (isAdmin ? (
          <>
            {adminTab === "stocks" && <MedicineStocksPanel isAdmin />}
            {adminTab === "feedback" && (
              <ServiceFeedbackPanel user={user} service="apollo_shine" />
            )}
            {adminTab === "announcements" && (
              <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white">
                <div className="border-b border-violet-100 bg-violet-50/70 px-4 py-3">
                  <h2 className="font-semibold text-violet-950">
                    Apollo Shine announcement approvals
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Approve a caretaker announcement to publish it in the Apollo
                    Shine module and notify students, HODs, and Staff.
                  </p>
                </div>
                {loading ? (
                  <Loading />
                ) : announcements.length ? (
                  <div className="divide-y divide-violet-100">
                    {announcements.map((item) => (
                      <article key={item.id} className="space-y-3 p-4 sm:px-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <h3 className="font-semibold text-slate-900">
                              {item.title}
                            </h3>
                            <p className="mt-1 text-xs text-slate-500">
                              Submitted by{" "}
                              {item.submitted_by_name ||
                                "Apollo Shine Caretaker"}
                              {(item.event_date || item.event_time) && (
                                <>
                                  {" · "}
                                  {item.event_date
                                    ? formatEventDate(item.event_date)
                                    : ""}
                                  {item.event_time ? ` · ${item.event_time}` : ""}
                                </>
                              )}
                            </p>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.approval_status === "approved" ? "bg-emerald-50 text-emerald-700" : item.approval_status === "rejected" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-800"}`}
                          >
                            {item.approval_status === "approved"
                              ? "Approved"
                              : item.approval_status === "rejected"
                                ? "Rejected"
                                : "Pending"}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">
                          {item.description}
                        </p>
                        <p className="text-xs text-slate-500">
                          {item.audience === "all"
                            ? "All departments"
                            : "Selected departments"}
                          {item.venue ? ` · ${item.venue}` : ""}
                        </p>
                        {item.review_remarks && (
                          <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
                            Review note: {item.review_remarks}
                          </p>
                        )}
                        {item.approval_status === "pending" && (
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <input
                              maxLength={500}
                              value={announcementRemarks[item.id] || ""}
                              onChange={(event) =>
                                setAnnouncementRemarks({
                                  ...announcementRemarks,
                                  [item.id]: event.target.value,
                                })
                              }
                              className={inputClass}
                              placeholder="Optional review note"
                            />
                            <button
                              type="button"
                              disabled={!!actionId}
                              onClick={() =>
                                void reviewAnnouncement(item, "reject")
                              }
                              className={`${buttonClass} border border-rose-200 bg-white text-rose-700`}
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              disabled={!!actionId}
                              onClick={() =>
                                void reviewAnnouncement(item, "approve")
                              }
                              className={`${buttonClass} bg-violet-700 text-white`}
                            >
                              {actionId === item.id ? "Saving…" : "Approve"}
                            </button>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                ) : (
                  <Empty text="No Apollo Shine announcements have been submitted." />
                )}
              </section>
            )}
          </>
        ) : (
          <MedicineStocksPanel isAdmin={false} />
        ))}

      {isCaretaker && view === "health-care" && activeTab === "scan" && (
        <>
          <MedicalPassCodeEntry onVerify={verifyPass} />
          {scannedPass && (
            <section className="rounded-2xl border border-violet-300 bg-violet-50 p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">
                    Staff approval verified
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-violet-950">
                    {scannedPass.record.student_name}
                  </h2>
                  <p className="text-sm text-slate-600">
                    {scannedPass.record.register_number || "No register number"}{" "}
                    ·{" "}
                    {scannedPass.record.department_name ||
                      "Department not listed"}
                  </p>
                </div>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                  Staff approved
                </span>
              </div>
              <div className="mt-3 grid gap-2 rounded-xl border border-violet-100 bg-white p-3 text-sm sm:grid-cols-2">
                <p>
                  <b>Request:</b> {scannedPass.record.request_code}
                </p>
                <p>
                  <b>Reason:</b> {scannedPass.record.reason}
                </p>
                <p>
                  <b>Approved by:</b>{" "}
                  {scannedPass.record.staff_reviewer_name || "Department staff"}
                </p>
                <p>
                  <b>Approval time:</b>{" "}
                  {formatDate(scannedPass.record.staff_reviewed_at)}
                </p>
                {scannedPass.record.staff_remarks && (
                  <p className="sm:col-span-2">
                    <b>Staff note:</b> {scannedPass.record.staff_remarks}
                  </p>
                )}
                {scannedPass.record.description && (
                  <p className="sm:col-span-2">
                    {scannedPass.record.description}
                  </p>
                )}
              </div>
              <div className="mt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setScannedPass(null)}
                  className={`${buttonClass} border border-violet-200 bg-white text-violet-800 hover:bg-violet-100`}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!!actionId}
                  onClick={() => void checkIn(scannedPass.otp)}
                  className={`${buttonClass} bg-violet-700 text-white hover:bg-violet-800`}
                >
                  <Check size={16} />
                  {actionId ? "Checking in…" : "Confirm and check in"}
                </button>
              </div>
            </section>
          )}
          <section className="overflow-hidden rounded-2xl border border-violet-200 bg-violet-50/50">
            <div className="border-b border-violet-100 bg-violet-100/70 px-4 py-3">
              <h2 className="font-semibold text-violet-950">
                In Time · Students currently inside
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Choose a care outcome. The current time is recorded when you
                choose an outcome. Departure actions record it as the exit time.
              </p>
            </div>
            {loading ? (
              <Loading />
            ) : inside.length === 0 ? (
              <Empty text="No students are currently checked in." />
            ) : (
              <div className="divide-y divide-violet-100 bg-white">
                {inside.map((record) => {
                  const resting = record.visit_disposition === "resting_at_apollo_shine";
                  const disabled = actionId === record.id || (!!record.visit_disposition && !resting);
                  return (
                    <article
                      key={record.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">
                          {record.student_name}{" "}
                          <span className="font-normal text-slate-500">
                            · {record.register_number || record.request_code}
                          </span>
                        </p>
                        <p className="mt-1 text-sm text-slate-600">
                          {record.reason} · In time{" "}
                          {formatDate(record.checked_in_at)}
                          {record.visit_disposition
                            ? ` · ${record.visit_disposition.replaceAll("_", " ")}`
                            : ""}
                        </p>
                        {record.visit_disposition && (
                          <p className="mt-2 text-xs font-medium text-emerald-700">
                            {record.visit_disposition ===
                            "resting_at_apollo_shine"
                              ? "Resting decision"
                              : "Care outcome recorded"}{" "}
                            at {formatDate(record.visit_disposition_at)}
                            {record.visit_exit_at
                              ? `; exit time ${formatDate(record.visit_exit_at)}`
                              : ""}
                            {resting ? ". Record the departure when the student leaves." : "."}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={disabled || resting}
                          onClick={() =>
                            void checkOut(record, "resting_at_apollo_shine")
                          }
                          className={`${buttonClass} border border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100`}
                        >
                          Rest in Apollo Shine
                        </button>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => void checkOut(record, "sent_home")}
                          className={`${buttonClass} bg-violet-700 text-white hover:bg-violet-800`}
                        >
                          {actionId === record.id ? "Saving…" : "Send home"}
                        </button>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            const note = window.prompt(
                              "Enter the hospital or emergency transfer details.",
                            );
                            if (note?.trim())
                              void checkOut(
                                record,
                                "emergency_transfer",
                                note.trim(),
                              );
                          }}
                          className={`${buttonClass} border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100`}
                        >
                          Emergency transfer
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
          <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white">
            <div className="border-b border-violet-100 bg-violet-50/70 px-4 py-3">
              <h2 className="font-semibold text-violet-950">
                Completed care outcomes today
              </h2>
            </div>
            {loading ? (
              <Loading />
            ) : returnedHome.filter(
                (record) =>
                  indiaDateKey(record.checked_out_at) ===
                  indiaDateKey(new Date().toISOString()),
              ).length === 0 ? (
              <Empty text="No care outcomes have been completed today." />
            ) : (
              <div className="divide-y divide-violet-100">
                {returnedHome
                  .filter(
                    (record) =>
                      indiaDateKey(record.checked_out_at) ===
                      indiaDateKey(new Date().toISOString()),
                  )
                  .map((record) => (
                    <div
                      key={record.id}
                      className="flex flex-wrap justify-between gap-2 px-4 py-3 text-sm"
                    >
                      <span className="font-medium text-slate-800">
                        {record.student_name} ·{" "}
                        {record.register_number || record.request_code} ·{" "}
                        {record.visit_disposition?.replaceAll("_", " ") ||
                          "Completed"}
                      </span>
                      <span className="text-slate-500">
                        In {formatDate(record.checked_in_at)} · Out{" "}
                        {formatDate(record.checked_out_at)}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </section>
        </>
      )}

      {isCaretaker && view === "health-care" && activeTab === "students" && (
        <section className="overflow-hidden rounded-2xl border border-violet-200 bg-violet-50/50">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-violet-100 bg-violet-100/70 px-4 py-3">
            <div>
              <h2 className="font-semibold text-violet-950">Student Data</h2>
              <p className="mt-1 text-xs text-slate-600">
                Monthly medical room entries, times, and care outcomes.
              </p>
            </div>
            <label className="text-sm font-medium text-violet-950">
              Month{" "}
              <input
                type="month"
                value={studentRecordsMonth}
                onChange={(event) => setStudentRecordsMonth(event.target.value)}
                className="ml-2 rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm text-slate-700"
              />
            </label>
          </div>
          {monthlyRecordsLoading ? (
            <Loading />
          ) : monthlyRecords.length === 0 ? (
            <Empty text="No student entries were recorded for this month." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-white text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Register no.</th>
                    <th className="px-4 py-3">Department / Year</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">In time</th>
                    <th className="px-4 py-3">Visit / exit time</th>
                    <th className="px-4 py-3">Care outcome</th>
                    <th className="px-4 py-3">Request</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-violet-100 bg-white">
                  {monthlyRecords.map((record) => (
                    <tr key={record.id} className="hover:bg-violet-50/70">
                      <td className="px-4 py-3 font-medium text-slate-800">
                        {record.student_name}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {record.register_number || "—"}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {record.department_name || "—"}
                        {record.academic_year
                          ? ` · ${record.academic_year}`
                          : ""}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {record.reason}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {formatDate(record.checked_in_at)}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {record.visit_disposition === "resting_at_apollo_shine"
                          ? `Resting recorded ${formatDate(record.visit_disposition_at)}`
                          : record.visit_exit_at
                            ? formatDate(record.visit_exit_at)
                            : record.checked_out_at
                              ? formatDate(record.checked_out_at)
                              : "Still inside"}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {record.visit_disposition?.replaceAll("_", " ") || "—"}
                        {record.visit_disposition_note
                          ? ` · ${record.visit_disposition_note}`
                          : ""}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {record.request_code}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      {isCaretaker && view === "health-care" && activeTab === "feedback" && (
        <ServiceFeedbackPanel user={user} service="apollo_shine" />
      )}

      {detailsRequest && isStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) setDetailsRequest(null);
          }}
        >
          <section className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-violet-200 bg-white p-4 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="break-words text-xs font-semibold uppercase tracking-wide text-violet-700">
                  {detailsRequest.request_code}
                </p>
                <h2 className="mt-1 text-xl font-bold text-slate-900">
                  {detailsRequest.reason}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Submitted {formatDate(detailsRequest.requested_at)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <StatusPill status={detailsRequest.status} />
                <button
                  type="button"
                  onClick={() => setDetailsRequest(null)}
                  className="rounded-lg p-2 text-slate-500 hover:bg-violet-50"
                  aria-label="Close request details"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="mt-4 grid gap-3 rounded-xl border border-violet-100 bg-violet-50/60 p-4 text-sm sm:grid-cols-2">
              <p>
                <b>Student:</b> {detailsRequest.student_name}
              </p>
              <p>
                <b>Register no.:</b>{" "}
                {detailsRequest.register_number || "Not provided"}
              </p>
              <p>
                <b>Department:</b>{" "}
                {detailsRequest.department_name || "Not assigned"}
              </p>
              <p>
                <b>Year:</b> {detailsRequest.academic_year || "Not provided"}
              </p>
              <p>
                <b>Section:</b>{" "}
                {detailsRequest.section || "No sections available"}
              </p>
              <p>
                <b>Reason:</b> {detailsRequest.reason}
              </p>
            </div>
            {detailsRequest.description && (
              <section className="mt-4">
                <h3 className="text-sm font-semibold text-violet-950">
                  Additional information
                </h3>
                <p className="mt-2 whitespace-pre-wrap rounded-xl border border-violet-100 bg-white p-3 text-sm leading-6 text-slate-700">
                  {detailsRequest.description}
                </p>
              </section>
            )}
            {(detailsRequest.staff_remarks ||
              detailsRequest.caretaker_remarks) && (
              <section className="mt-4">
                <h3 className="text-sm font-semibold text-violet-950">
                  Review notes
                </h3>
                <div className="mt-2 space-y-2">
                  {detailsRequest.staff_remarks && (
                    <p className="rounded-lg border border-violet-100 bg-violet-50/60 px-3 py-2 text-sm text-slate-700">
                      <b>Staff note:</b> {detailsRequest.staff_remarks}
                    </p>
                  )}
                  {detailsRequest.caretaker_remarks && (
                    <p className="rounded-lg border border-violet-100 bg-violet-50/60 px-3 py-2 text-sm text-slate-700">
                      <b>Caretaker note:</b> {detailsRequest.caretaker_remarks}
                    </p>
                  )}
                </div>
              </section>
            )}
            {detailsRequest.approval_history?.length > 0 && (
              <section className="mt-4">
                <h3 className="text-sm font-semibold text-violet-950">
                  Approval history
                </h3>
                <ol className="mt-2 space-y-3 border-l-2 border-violet-200 pl-4">
                  {detailsRequest.approval_history.map((entry, index) => (
                    <li
                      key={`${entry.at}-${index}`}
                      className="text-sm text-slate-600"
                    >
                      <span className="font-semibold text-slate-800">
                        {entry.action}
                      </span>
                      <span className="block text-xs text-slate-500">
                        {entry.actor_name || "System"} · {formatDate(entry.at)}
                      </span>
                      {entry.remarks && (
                        <span className="mt-1 block">{entry.remarks}</span>
                      )}
                    </li>
                  ))}
                </ol>
              </section>
            )}
            {["ENTRY_APPROVED", "PENDING_CARETAKER_APPROVAL"].includes(
              detailsRequest.status,
            ) && (
              <EntryPass
                record={detailsRequest}
                embedded
                onClose={() => setDetailsRequest(null)}
              />
            )}
          </section>
        </div>
      )}
      {reviewRequest && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) setReviewRequest(null);
          }}
        >
          <section className="w-full max-w-lg rounded-2xl border border-violet-200 bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">
                  {isStaff
                    ? "Department staff review"
                    : "Caretaker entry review"}
                </p>
                <h2 className="mt-1 text-xl font-bold text-slate-900">
                  {reviewRequest.student_name}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {reviewRequest.request_code} · {reviewRequest.reason}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewRequest(null)}
                className="rounded-lg p-2 hover:bg-violet-50"
              >
                <X size={18} />
              </button>
            </div>
            <p className="mt-3 rounded-lg bg-violet-50 p-3 text-sm text-slate-700">
              {reviewRequest.description || "No additional description."}
            </p>
            <label className="mt-4 block text-sm font-medium text-slate-700">
              Remarks{" "}
              <span className="font-normal text-slate-400">(optional)</span>
              <textarea
                value={reviewRemarks}
                onChange={(event) => setReviewRemarks(event.target.value)}
                rows={3}
                maxLength={500}
                className={`${inputClass} mt-1 resize-y`}
                placeholder="Add a brief note for the student, if needed."
              />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewRequest(null)}
                className={`${buttonClass} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submitReview("reject")}
                className={`${buttonClass} border border-rose-200 bg-white text-rose-700 hover:bg-rose-50`}
                disabled={!!actionId}
              >
                Reject
              </button>
              <button
                type="button"
                onClick={() => void submitReview("approve")}
                className={`${buttonClass} bg-violet-700 text-white hover:bg-violet-800`}
                disabled={!!actionId}
              >
                {actionId ? "Saving…" : "Approve"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function RequestRow({
  record,
  isStudent,
  canReview = false,
  onReview,
  onViewDetails,
}: {
  record: MedicalRequest;
  isStudent: boolean;
  canReview?: boolean;
  onReview?: (decision: "approve" | "reject") => void;
  onViewDetails?: () => void;
}) {
  if (isStudent)
    return (
      <button
        type="button"
        onClick={onViewDetails}
        className="grid w-full grid-cols-1 items-center gap-2 rounded-lg border border-violet-100 bg-white px-4 py-3 text-left transition hover:border-violet-300 hover:bg-violet-50 focus:outline-none focus:ring-2 focus:ring-violet-300 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_auto_auto] sm:gap-4"
      >
        <span className="min-w-0">
          <span className="block break-words text-xs font-semibold uppercase tracking-wide text-violet-700">
            {record.request_code}
          </span>
          <span className="mt-1 block font-semibold text-slate-900">
            {record.reason}
          </span>
        </span>
        <span className="text-sm text-slate-500">
          {formatDate(record.requested_at)}
          {record.visit_disposition === "resting_at_apollo_shine" && (
            <span className="mt-1 block text-xs text-violet-700">
              Resting recorded: {formatDate(record.visit_disposition_at)}
            </span>
          )}
          {record.visit_exit_at && (
            <span className="mt-1 block text-xs text-violet-700">
              Exit: {formatDate(record.visit_exit_at)}
            </span>
          )}
        </span>
        <StatusPill status={record.status} />
        <span className="text-sm font-semibold text-violet-700">
          View details →
        </span>
      </button>
    );
  return (
    <article className="min-w-0 rounded-xl border border-violet-200 bg-violet-50/80 p-4 shadow-sm transition hover:border-violet-300 hover:bg-violet-100/70 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="break-words text-xs font-semibold uppercase tracking-wide text-violet-700">
            {record.request_code}{" "}
            <span className="font-medium text-violet-500">
              · {formatDate(record.requested_at)}
            </span>
          </p>
          <h3 className="mt-1 break-words font-semibold text-slate-900">
            {record.student_name}
            {record.register_number && (
              <span className="ml-2 text-sm font-normal text-slate-600">
                {record.register_number}
              </span>
            )}
          </h3>
          <p className="mt-1 break-words text-sm leading-6 text-slate-700">
            {record.reason}
            {record.department_name ? ` · ${record.department_name}` : ""}
            {record.academic_year ? ` · ${record.academic_year}` : ""}
            {record.section ? ` · Section ${record.section}` : ""}
          </p>
        </div>
        <div className="shrink-0">
          <StatusPill status={record.status} />
        </div>
      </div>
      {record.description && (
        <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">
          {record.description}
        </p>
      )}
      {record.staff_remarks && (
        <p className="mt-3 break-words rounded-lg border border-violet-100 bg-white/80 px-3 py-2 text-sm text-slate-700">
          <b className="text-violet-900">Staff note:</b> {record.staff_remarks}
        </p>
      )}
      {record.caretaker_remarks && (
        <p className="mt-2 break-words rounded-lg border border-violet-100 bg-white/80 px-3 py-2 text-sm text-slate-700">
          <b className="text-violet-900">Caretaker note:</b>{" "}
          {record.caretaker_remarks}
        </p>
      )}
      {record.approval_history?.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-semibold text-violet-800">
            View approval history ({record.approval_history.length})
          </summary>
          <ol className="mt-3 space-y-3 border-l-2 border-violet-300 pl-4">
            {record.approval_history.map((entry, index) => (
              <li
                key={`${entry.at}-${index}`}
                className="break-words text-sm text-slate-600"
              >
                <span className="font-semibold text-slate-800">
                  {entry.action}
                </span>
                <span className="block text-xs text-slate-500">
                  {entry.actor_name || "System"} · {formatDate(entry.at)}
                </span>
                {entry.remarks && (
                  <span className="mt-1 block">{entry.remarks}</span>
                )}
              </li>
            ))}
          </ol>
        </details>
      )}
      {canReview && (
        <div className="mt-4 flex flex-wrap items-center justify-start gap-2 border-t border-violet-200/80 pt-3">
          <button
            type="button"
            onClick={() => onReview?.("reject")}
            className={`${buttonClass} border border-rose-200 bg-white text-rose-700 hover:bg-rose-50`}
          >
            Reject
          </button>
          <button
            type="button"
            onClick={() => onReview?.("approve")}
            className={`${buttonClass} bg-violet-700 text-white hover:bg-violet-800`}
          >
            Approve
          </button>
        </div>
      )}
      {(record.checked_in_at ||
        record.checked_out_at ||
        record.visit_exit_at) && (
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 border-t border-violet-200/80 pt-3 text-xs text-slate-600">
          {record.checked_in_at && (
            <span>Checked in: {formatDate(record.checked_in_at)}</span>
          )}
          {record.visit_disposition === "resting_at_apollo_shine" && (
            <span>
              Resting recorded: {formatDate(record.visit_disposition_at)}
            </span>
          )}
          {record.visit_exit_at && (
            <span>Exit time: {formatDate(record.visit_exit_at)}</span>
          )}
          {record.checked_out_at && (
            <span>Checked out: {formatDate(record.checked_out_at)}</span>
          )}
        </div>
      )}
    </article>
  );
}

function AnnouncementList({
  items,
  isCaretaker,
  onEdit,
  onCancel,
}: {
  items: Announcement[];
  isCaretaker: boolean;
  onEdit: (item: Announcement) => void;
  onCancel: (item: Announcement) => void;
}) {
  const upcoming = items
    .filter((item) => item.status === "active")
    .sort((a, b) =>
      `${a.event_date} ${a.event_time}`.localeCompare(
        `${b.event_date} ${b.event_time}`,
      ),
    );
  const cancelled = isCaretaker
    ? items.filter((item) => item.status === "cancelled")
    : [];
  const list = [...upcoming, ...cancelled];
  if (!list.length)
    return (
      <Empty text="There are no active healthcare announcements right now." />
    );
  return (
    <div className="divide-y divide-violet-100">
      {list.map((item) => (
        <article
          key={item.id}
          className="flex flex-wrap items-start justify-between gap-3 bg-white px-4 py-4 sm:px-5"
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-violet-950">{item.title}</h3>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${item.status === "cancelled" ? "bg-slate-100 text-slate-600" : item.approval_status === "rejected" ? "bg-rose-50 text-rose-700" : item.approval_status === "pending" ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700"}`}
              >
                {item.status === "cancelled"
                  ? "Cancelled"
                  : item.approval_status === "pending"
                    ? "Awaiting Campus Admin approval"
                    : item.approval_status === "rejected"
                      ? "Not approved"
                      : item.category}
              </span>
            </div>
            <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">
              {item.description}
            </p>
            {item.review_remarks && (
              <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
                Review note: {item.review_remarks}
              </p>
            )}
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
              {(item.event_date || item.event_time) && (
                <span className="inline-flex items-center gap-1">
                  <CalendarDays size={13} />
                  {item.event_date ? formatEventDate(item.event_date) : ""}
                  {item.event_time ? ` · ${item.event_time}` : ""}
                </span>
              )}
              {item.venue && (
                <span className="inline-flex items-center gap-1">
                  <MapPin size={13} />
                  {item.venue}
                </span>
              )}
              <span>
                {item.audience === "all"
                  ? "Students, HODs, and Staff"
                  : "Selected departments"}
              </span>
            </div>
          </div>
          {isCaretaker && item.status === "active" && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onEdit(item)}
                className={`${buttonClass} border border-violet-200 bg-white text-violet-800 hover:bg-violet-50`}
              >
                Edit / Reschedule
              </button>
              <button
                type="button"
                onClick={() => onCancel(item)}
                className={`${buttonClass} border border-rose-200 bg-white text-rose-700 hover:bg-rose-50`}
              >
                Cancel
              </button>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

function Loading() {
  return (
    <div className="flex items-center justify-center gap-2 px-5 py-10 text-sm text-slate-500">
      <Loader2 size={17} className="animate-spin text-violet-700" />
      Loading Apollo Shine…
    </div>
  );
}
function Empty({ text }: { text: string }) {
  return (
    <div className="px-5 py-9 text-center text-sm text-slate-500">{text}</div>
  );
}
function MedicineStocksPanel({ isAdmin }: { isAdmin: boolean }) {
  type Stock = {
    id: string;
    name: string;
    stock_status:
      | "in_stock"
      | "out_of_stock"
      | "awaiting_caretaker_confirmation";
    quantity?: number | null;
    expiry_date?: string | null;
    restocked_quantity?: number;
    restocked_at?: string;
    restocked_by_name?: string;
  };
  type Analytics = {
    in_stock: number;
    out_of_stock: number;
    awaiting_restocking: number;
    awaiting_confirmation: number;
    nearing_expiry: number;
    expired: number;
  };
  const [items, setItems] = useState<Stock[]>([]);
  const [analytics, setAnalytics] = useState<Analytics>({
    in_stock: 0,
    out_of_stock: 0,
    awaiting_restocking: 0,
    awaiting_confirmation: 0,
    nearing_expiry: 0,
    expired: 0,
  });
  const [busy, setBusy] = useState("");
  const [drafts, setDrafts] = useState<
    Record<string, { status: "in_stock" | "out_of_stock"; expiry: string }>
  >({});
  const [restocks, setRestocks] = useState<
    Record<string, { quantity: string; date: string }>
  >({});
  const load = useCallback(async () => {
    try {
      const { data } = await api.medical.get("/medicine-stocks");
      setItems(data.items || []);
      setAnalytics(data.analytics || {});
      setDrafts(
        Object.fromEntries(
          (data.items || []).map((item: Stock) => [
            item.id,
            {
              status:
                item.stock_status === "out_of_stock"
                  ? "out_of_stock"
                  : "in_stock",
              expiry: item.expiry_date || "",
            },
          ]),
        ),
      );
    } catch (cause) {
      toast(
        cause instanceof Error
          ? cause.message
          : "Unable to load medicine stocks.",
        "error",
      );
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const run = async (
    id: string,
    action: () => Promise<unknown>,
    success: string,
  ) => {
    setBusy(id);
    try {
      await action();
      toast(success, "success");
      await load();
    } catch (cause) {
      toast(
        cause instanceof Error
          ? cause.message
          : "Unable to update medicine stock.",
        "error",
      );
    } finally {
      setBusy("");
    }
  };
  const metrics: [keyof Analytics, string, string][] = [
    [
      "in_stock",
      "In stock",
      "bg-emerald-50 text-emerald-900 border-emerald-200",
    ],
    [
      "out_of_stock",
      "Out of stock",
      "bg-rose-50 text-rose-900 border-rose-200",
    ],
    [
      "awaiting_restocking",
      "Awaiting restocking",
      "bg-amber-50 text-amber-900 border-amber-200",
    ],
    [
      "awaiting_confirmation",
      "Awaiting caretaker confirmation",
      "bg-sky-50 text-sky-900 border-sky-200",
    ],
    [
      "nearing_expiry",
      "Nearing expiry (30 days)",
      "bg-orange-50 text-orange-900 border-orange-200",
    ],
    ["expired", "Expired", "bg-violet-50 text-violet-900 border-violet-200"],
  ];
  return (
    <section className="space-y-4 rounded-2xl border border-violet-200 bg-white p-4 shadow-sm sm:p-5">
      <header>
        <h2 className="text-xl font-bold text-violet-950">Medicine Stocks</h2>
        <p className="mt-1 text-sm text-slate-600">
          {isAdmin
            ? "Review inventory and record restocks for caretaker verification."
            : "Update availability and expiry dates. Confirm restocks only after physical verification."}
        </p>
      </header>
      {isAdmin && (
        <ReportChart
          title="Stock indicators"
          description="Indicators can overlap."
          rows={metrics.map(([key, label]) => ({
            label,
            value: analytics[key] ?? 0,
          }))}
        />
      )}
      {isAdmin && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {metrics.map(([key, label, color]) => (
            <div key={key} className={`rounded-xl border p-4 ${color}`}>
              <p className="text-sm font-medium">{label}</p>
              <p className="mt-1 text-2xl font-bold">{analytics[key] ?? 0}</p>
            </div>
          ))}
        </div>
      )}
      {!items.length ? (
        <Empty text="No medicine records are available." />
      ) : (
        <div className="grid gap-3 xl:grid-cols-2">
          {items.map((item) => {
            const draft = drafts[item.id] || {
              status:
                item.stock_status === "out_of_stock"
                  ? ("out_of_stock" as const)
                  : ("in_stock" as const),
              expiry: item.expiry_date || "",
            };
            const restock = restocks[item.id] || {
              quantity: "",
              date: new Date().toISOString().slice(0, 10),
            };
            const statusLabel =
              item.stock_status === "in_stock"
                ? "In Stock"
                : item.stock_status === "out_of_stock"
                  ? "Out of Stock"
                  : "Awaiting Caretaker Confirmation";
            return (
              <article
                key={item.id}
                className="rounded-xl border border-violet-100 bg-violet-50/40 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-slate-900">
                      {item.name}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">
                      Quantity:{" "}
                      {item.quantity ??
                        (item.stock_status === "awaiting_caretaker_confirmation"
                          ? item.restocked_quantity
                          : "Not recorded")}{" "}
                      · Expiry: {item.expiry_date || "Not recorded"}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${item.stock_status === "in_stock" ? "bg-emerald-100 text-emerald-800" : item.stock_status === "out_of_stock" ? "bg-rose-100 text-rose-800" : "bg-sky-100 text-sky-800"}`}
                  >
                    {statusLabel}
                  </span>
                </div>
                {isAdmin ? (
                  item.stock_status === "out_of_stock" ? (
                    <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                      <label className="text-xs font-semibold text-slate-700">
                        Restocked quantity
                        <input
                          type="number"
                          min="1"
                          step="1"
                          value={restock.quantity}
                          onChange={(e) =>
                            setRestocks((old) => ({
                              ...old,
                              [item.id]: {
                                ...restock,
                                quantity: e.target.value,
                              },
                            }))
                          }
                          className={`${inputClass} mt-1`}
                        />
                      </label>
                      <label className="text-xs font-semibold text-slate-700">
                        Restock date
                        <input
                          type="date"
                          value={restock.date}
                          onChange={(e) =>
                            setRestocks((old) => ({
                              ...old,
                              [item.id]: { ...restock, date: e.target.value },
                            }))
                          }
                          className={`${inputClass} mt-1`}
                        />
                      </label>
                      <button
                        type="button"
                        disabled={busy === item.id || !restock.quantity}
                        onClick={() =>
                          void run(
                            item.id,
                            () =>
                              api.medical.post(
                                `/medicine-stocks/${encodeURIComponent(item.id)}/restock`,
                                {
                                  quantity: Number(restock.quantity),
                                  restocked_at: restock.date,
                                },
                              ),
                            "Restock recorded. Waiting for caretaker confirmation.",
                          )
                        }
                        className={`${buttonClass} self-end bg-violet-700 text-white hover:bg-violet-800`}
                      >
                        {busy === item.id ? "Saving…" : "Record restock"}
                      </button>
                    </div>
                  ) : (
                    <p className="mt-3 text-xs text-slate-500">
                      Restocking controls are available when the caretaker
                      reports this item out of stock.
                    </p>
                  )
                ) : item.stock_status === "awaiting_caretaker_confirmation" ? (
                  <div className="mt-3">
                    <p className="text-sm text-slate-700">
                      Restocked by {item.restocked_by_name || "Campus Admin"} on{" "}
                      {item.restocked_at ? formatDate(item.restocked_at) : "—"}{" "}
                      · Quantity {item.restocked_quantity}
                    </p>
                    <button
                      type="button"
                      disabled={busy === item.id}
                      onClick={() =>
                        void run(
                          item.id,
                          () =>
                            api.medical.post(
                              `/medicine-stocks/${encodeURIComponent(item.id)}/confirm-restock`,
                              { physically_verified: true },
                            ),
                          "Physical restock confirmed.",
                        )
                      }
                      className={`${buttonClass} mt-3 bg-emerald-700 text-white hover:bg-emerald-800`}
                    >
                      {busy === item.id
                        ? "Saving…"
                        : "Confirm physical restock"}
                    </button>
                  </div>
                ) : (
                  <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                    <label className="text-xs font-semibold text-slate-700">
                      Availability
                      <select
                        value={draft.status}
                        onChange={(e) =>
                          setDrafts((old) => ({
                            ...old,
                            [item.id]: {
                              ...draft,
                              status: e.target.value as
                                | "in_stock"
                                | "out_of_stock",
                            },
                          }))
                        }
                        className={`${inputClass} mt-1`}
                      >
                        <option value="in_stock">In Stock</option>
                        <option value="out_of_stock">Out of Stock</option>
                      </select>
                    </label>
                    <label className="text-xs font-semibold text-slate-700">
                      Expiry date
                      <input
                        type="date"
                        value={draft.expiry}
                        onChange={(e) =>
                          setDrafts((old) => ({
                            ...old,
                            [item.id]: { ...draft, expiry: e.target.value },
                          }))
                        }
                        className={`${inputClass} mt-1`}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={busy === item.id}
                      onClick={() =>
                        void run(
                          item.id,
                          () =>
                            api.medical.patch(
                              `/medicine-stocks/${encodeURIComponent(item.id)}/caretaker-update`,
                              {
                                stock_status: draft.status,
                                expiry_date: draft.expiry,
                              },
                            ),
                          "Medicine stock updated.",
                        )
                      }
                      className={`${buttonClass} self-end bg-violet-700 text-white hover:bg-violet-800`}
                    >
                      {busy === item.id ? "Saving…" : "Save stock"}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
