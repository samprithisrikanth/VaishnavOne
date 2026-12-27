import { useCallback, useEffect, useMemo, useState } from "react";

import {
  CalendarDays,
  Plus,
  Search,
  CalendarCheck,
  Clock,
  ArrowLeft,
  MapPin,
  User,
  Users,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Loader2,
  History,
  Download,
  QrCode,
  Star,
  Award,
  Calendar,
  AlertTriangle,
  Sparkles,
} from "lucide-react";

import { toast } from "@/lib/toast";
import { api } from "@/lib/api";

import { PageHeader } from "@/components/ui/StatCard";
import { Modal } from "@/components/ui/Modal";

import {
  createCampusEvent,
  getCampusEvents,
  getCampusHalls,
  getMyEventRegistrations,
  registerForCampusEvent,
  reviewCampusEvent,
  getEventApprovalHistory,
  getEventParticipants,
  getMyEventNotifications,
} from "@/lib/events";

import { EventForm } from "./EventForm";
import { StudentAttendanceQR, EventAttendanceScanner } from "./EventAttendance";
import { EventFeedbackForm } from "./EventFeedbackForm";
import { EventFeedbackViewer } from "./EventFeedbackViewer";
import { EventCertificate } from "./EventCertificate";
import { EventCalendar } from "./EventCalendar";
import { EventTeamRegistration } from "./EventTeamRegistration";
import { SmartEventCreator } from "./SmartEventCreator";
import {
  EventAdminWorkspace,
  type EventAdminWorkspaceData,
} from "./EventAdminWorkspace";
import {
  EventNotificationsPanel,
  EventNotificationBell,
} from "./EventNotifications";

import type {
  CampusEvent,
  CampusHall,
  CreateEventInput,
  EventStatus,
  EventApproval,
  EventParticipant,
  EventDepartment,
} from "./event.types";
import type { Role } from "@/types";

interface EventsPageProps {
  role: Role;
  userName?: string;
}

type EventTab = "all" | "upcoming" | "pending" | "completed";
type PageView = "list" | "calendar" | "form" | "smart-event" | "event-detail";
type EventSubmodule = "builder" | "creator" | null;

const STATUS_LABELS: Record<EventStatus, string> = {
  pending_hod: "Pending Campus Admin",
  pending_admin: "Pending Campus Admin",
  approved: "Approved",
  rejected: "Rejected",
  cancelled: "Cancelled",
  completed: "Completed",
};

function formatDate(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatTime(time: string) {
  return new Date(`2000-01-01T${time}`).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function StatusBadge({ status }: { status: EventStatus }) {
  const styles: Record<EventStatus, string> = {
    pending_hod: "bg-amber-50 text-amber-700",
    pending_admin: "bg-orange-50 text-orange-700",
    approved: "bg-emerald-50 text-emerald-700",
    rejected: "bg-red-50 text-red-700",
    cancelled: "bg-slate-100 text-slate-600",
    completed: "bg-brand-50 text-brand-700",
  };

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${styles[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

function DecisionBadge({ decision }: { decision: "approved" | "rejected" }) {
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
        decision === "approved"
          ? "bg-emerald-50 text-emerald-700"
          : "bg-red-50 text-red-700"
      }`}
    >
      {decision === "approved" ? "Approved" : "Rejected"}
    </span>
  );
}

function createExcelWorkbook(rows: string[][]): Blob {
  const xml = (value: string) =>
    value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  const columnName = (number: number) => {
    let result = "";
    while (number > 0) {
      const remainder = (number - 1) % 26;
      result = String.fromCharCode(65 + remainder) + result;
      number = Math.floor((number - 1) / 26);
    }
    return result;
  };
  const sheetRows = rows
    .map(
      (row, rowIndex) =>
        `<row r="${rowIndex + 1}">${row.map((value, colIndex) => `<c r="${columnName(colIndex + 1)}${rowIndex + 1}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`).join("")}</row>`,
    )
    .join("");
  const files = [
    {
      name: "[Content_Types].xml",
      text: '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    },
    {
      name: "_rels/.rels",
      text: '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    },
    {
      name: "xl/workbook.xml",
      text: '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Participants" sheetId="1" r:id="rId1"/></sheets></workbook>',
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      text: '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    },
    {
      name: "xl/worksheets/sheet1.xml",
      text: `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`,
    },
  ];
  const encoder = new TextEncoder();
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (bytes: Uint8Array) => {
    let crc = 0xffffffff;
    for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  };
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let localOffset = 0;
  for (const file of files) {
    const name = encoder.encode(file.name);
    const data = encoder.encode(file.text);
    const checksum = crc32(data);
    const local = new Uint8Array(30 + name.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 33, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, name.length, true);
    lv.setUint16(28, 0, true);
    local.set(name, 30);
    local.set(data, 30 + name.length);
    localParts.push(local);
    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 33, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, localOffset, true);
    central.set(name, 46);
    centralParts.push(central);
    localOffset += local.length;
  }
  const centralSize = centralParts.reduce(
    (total, part) => total + part.length,
    0,
  );
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, localOffset, true);
  ev.setUint16(20, 0, true);
  const parts = [...localParts, ...centralParts, end].map(
    (part) => part.slice().buffer as ArrayBuffer,
  );
  return new Blob(parts, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

// ─── Main page ────────────────────────────────────────────────────────────────

export function EventsPage({ role, userName = "Student" }: EventsPageProps) {
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [halls, setHalls] = useState<CampusHall[]>([]);
  const [departments, setDepartments] = useState<EventDepartment[]>([]);
  const [creatorDepartmentId, setCreatorDepartmentId] = useState("");
  const [registrations, setRegistrations] = useState<string[]>([]);
  const [registrationIds, setRegistrationIds] = useState<
    Record<string, string>
  >({});

  const [pageView, setPageView] = useState<PageView>("list");
  const [activeEventSubmodule, setActiveEventSubmodule] =
    useState<EventSubmodule>(null);
  const [activeTab, setActiveTab] = useState<EventTab>("all");
  const [search, setSearch] = useState("");

  const [attendanceEventId, setAttendanceEventId] = useState<string | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [actionEventId, setActionEventId] = useState<string | null>(null);
  const [adminWorkspaceData, setAdminWorkspaceData] =
    useState<EventAdminWorkspaceData | null>(null);
  const [adminWorkspaceRefreshKey, setAdminWorkspaceRefreshKey] = useState(0);

  // Review dialog
  const [reviewDialog, setReviewDialog] = useState<{
    eventId: string;
    decision: "approved" | "rejected";
  } | null>(null);
  const [reviewComment, setReviewComment] = useState("");

  // Approval history
  const [historyEvent, setHistoryEvent] = useState<CampusEvent | null>(null);
  const [detailEvent, setDetailEvent] = useState<CampusEvent | null>(null);
  const [approvalHistory, setApprovalHistory] = useState<EventApproval[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  // Participant management
  const [participantEvent, setParticipantEvent] = useState<CampusEvent | null>(
    null,
  );
  const [participants, setParticipants] = useState<EventParticipant[]>([]);
  const [participantsLoading, setParticipantsLoading] = useState(false);
  const [participantsError, setParticipantsError] = useState("");
  const [participantSearch, setParticipantSearch] = useState("");
  const [participantStatus, setParticipantStatus] = useState<
    "all" | "registered" | "cancelled" | "attended"
  >("all");
  const [certificateMode, setCertificateMode] = useState(false);

  // Feedback modals
  const [feedbackEvent, setFeedbackEvent] = useState<CampusEvent | null>(null);
  const [feedbackViewEvent, setFeedbackViewEvent] =
    useState<CampusEvent | null>(null);

  // Certificate modal
  const [certEvent, setCertEvent] = useState<CampusEvent | null>(null);
  const [certRecipient, setCertRecipient] = useState<{
    studentName: string;
    registrationId: string;
  } | null>(null);

  // Team registration modal
  const [teamRegEvent, setTeamRegEvent] = useState<CampusEvent | null>(null);

  // Notifications
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);

  const currentRole = String(role);
  const isAdminRole =
    currentRole === "campus_admin" || currentRole === "super_admin";
  const isEventCoordinator = currentRole === "event_coordinator";
  const onAdminWorkspaceData = useCallback(
    (data: EventAdminWorkspaceData) => setAdminWorkspaceData(data),
    [],
  );

  const canCreateEvent =
    currentRole === "campus_admin" ||
    currentRole === "super_admin" ||
    currentRole === "staff" ||
    currentRole === "hod" ||
    currentRole === "event_coordinator";

  const canScanAttendance = [
    // "campus_admin",
    "super_admin",
    "event_coordinator",
  ].includes(currentRole);

  const isStudent = currentRole === "student";
  const detailEventCompleted = Boolean(
    detailEvent &&
    (detailEvent.status === "completed" ||
      (detailEvent.status === "approved" &&
        new Date(`${detailEvent.event_date}T00:00:00`) <
          new Date(new Date().setHours(0, 0, 0, 0)))),
  );
  const detailEventUpcoming = Boolean(
    detailEvent &&
    detailEvent.status === "approved" &&
    new Date(`${detailEvent.event_date}T00:00:00`) >=
      new Date(new Date().setHours(0, 0, 0, 0)),
  );
  const detailEventRegistered = Boolean(
    detailEvent && registrations.includes(detailEvent.id),
  );
  const detailRegistrationId = detailEvent
    ? registrationIds[detailEvent.id]
    : undefined;

  const isCampusAdmin =
    currentRole === "campus_admin" || currentRole === "super_admin";
  const detailCanReview = Boolean(
    detailEvent &&
    isCampusAdmin &&
    ["pending_admin", "pending_hod"].includes(detailEvent.status),
  );

  const canViewApprovalHistory = [
    "campus_admin",
    "super_admin",
    "hod",
    "staff",
    "event_coordinator",
  ].includes(currentRole);

  // ─── Load data ─────────────────────────────────────────────────────────────

  const loadEvents = useCallback(async () => {
    try {
      const eventData = await getCampusEvents();
      setEvents(eventData);

      if (isStudent) {
        const myRegistrations = await getMyEventRegistrations();

        setRegistrations(myRegistrations.map((r) => r.event_id));

        setRegistrationIds(
          Object.fromEntries(myRegistrations.map((r) => [r.event_id, r.id])),
        );
      }
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Unable to load events.",
        "error",
      );
    } finally {
      setLoading(false);
    }
  }, [isStudent]);

  const loadNotifCount = useCallback(async () => {
    try {
      const notifs = await getMyEventNotifications();
      setUnreadNotifCount(notifs.filter((n) => !n.is_read).length);
    } catch {
      // Non-critical
    }
  }, []);

  useEffect(() => {
    void loadEvents();
    void loadNotifCount();
  }, [loadEvents, loadNotifCount]);

  // ─── Handlers ──────────────────────────────────────────────────────────────

  async function openCreateForm() {
    try {
      const [availableHalls, departmentResult, authResult] = await Promise.all([
        getCampusHalls(),
        api
          .from("departments")
          .select("id, name")
          .eq("is_active", true)
          .order("name"),
        api.auth.getUser(),
      ]);
      if (departmentResult.error) throw departmentResult.error;
      const departmentRows = departmentResult.data || [];
      setDepartments(
        departmentRows.map((item: { id: string; name: string }) => ({
          id: item.id,
          name: item.name,
        })),
      );
      const userId = authResult.data?.user?.id;
      if (userId) {
        const profileResult = await api
          .from("profiles")
          .select("department_id, academic_department_id")
          .eq("id", userId)
          .single();
        const profile = profileResult.data as {
          department_id?: string;
          academic_department_id?: string;
        } | null;
        setCreatorDepartmentId(
          profile?.department_id || profile?.academic_department_id || "",
        );
      }
      setHalls(availableHalls);
      setPageView("form");
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Unable to load venues.",
        "error",
      );
    }
  }

  async function openSmartEventCreator() {
    try {
      const availableHalls = await getCampusHalls();
      setHalls(availableHalls);
      setActiveEventSubmodule("creator");
      setPageView("smart-event");
      if (!availableHalls.length)
        toast(
          "No active campus venues are configured. Ask an administrator to add or activate halls.",
          "error",
        );
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Unable to load campus venues.",
        "error",
      );
    }
  }

  async function handleCreateEvent(input: CreateEventInput) {
    setSubmitting(true);

    try {
      await createCampusEvent(input);
      setPageView("list");
      setActiveEventSubmodule(null);
      toast(
        "Event submitted successfully for Campus Admin approval.",
        "success",
      );
      await loadEvents();
    } catch (err) {
      const rawMessage =
        err instanceof Error ? err.message : "Unable to create event.";
      const message = rawMessage
        .toLowerCase()
        .includes("hall has a booking or event conflict")
        ? "This hall is already booked or has another event during that time. Choose a different hall or time slot."
        : rawMessage;
      toast(message, "error");
      throw err;
    } finally {
      setSubmitting(false);
    }
  }

  // Open review dialog
  function handleReview(eventId: string, decision: "approved" | "rejected") {
    setReviewComment("");
    setReviewDialog({ eventId, decision });
  }

  // Confirm review from dialog
  async function confirmReview() {
    if (!reviewDialog) return;
    const { eventId, decision } = reviewDialog;

    if (decision === "rejected" && !reviewComment.trim()) {
      toast("A rejection reason is required.", "error");
      return;
    }

    setActionEventId(eventId);

    try {
      await reviewCampusEvent(
        eventId,
        decision,
        reviewComment.trim() || undefined,
      );
      toast(
        decision === "approved"
          ? "Event approved successfully."
          : "Event rejected successfully.",
        "success",
      );
      setReviewDialog(null);
      await loadEvents();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Unable to review event.",
        "error",
      );
    } finally {
      setActionEventId(null);
    }
  }

  async function handleRegistration(eventId: string) {
    setActionEventId(eventId);

    try {
      const registrationId = await registerForCampusEvent(eventId);

      setRegistrationIds((prev) => ({
        ...prev,
        [eventId]: registrationId,
      }));

      setRegistrations((prev) =>
        prev.includes(eventId) ? prev : [...prev, eventId],
      );

      toast("You have successfully registered for this event.", "success");
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Unable to register for event.",
        "error",
      );
    } finally {
      setActionEventId(null);
    }
  }

  async function manageAdminEvent(
    event: CampusEvent,
    action: "cancel" | "reschedule",
  ) {
    if (action === "cancel") {
      const reason = window.prompt(`Reason for cancelling “${event.title}”?`);
      if (!reason?.trim()) return;
      setActionEventId(event.id);
      try {
        await api.eventManagement.patch(
          `/events/${encodeURIComponent(event.id)}`,
          { action, reason },
        );
        toast("Event cancelled and attendees notified.", "success");
        await loadEvents();
        setAdminWorkspaceRefreshKey((key) => key + 1);
      } catch (error) {
        toast(
          error instanceof Error ? error.message : "Could not cancel event.",
          "error",
        );
      } finally {
        setActionEventId(null);
      }
      return;
    }
    const event_date = window.prompt("New date (YYYY-MM-DD)", event.event_date);
    if (!event_date) return;
    const start_time = window.prompt(
      "New start time (HH:MM)",
      event.start_time,
    );
    if (!start_time) return;
    const end_time = window.prompt("New end time (HH:MM)", event.end_time);
    if (!end_time) return;
    const activeHalls = (adminWorkspaceData?.halls || []).filter(
      (hall) => hall.is_active !== false,
    );
    const choices = activeHalls
      .map(
        (hall, index) =>
          `${index + 1}. ${hall.name}${hall.id === event.venue_id ? " (current)" : ""}`,
      )
      .join("\n");
    const venueChoice = window.prompt(
      `Choose venue number:\n${choices}`,
      String(
        Math.max(
          1,
          activeHalls.findIndex((hall) => hall.id === event.venue_id) + 1,
        ),
      ),
    );
    if (!venueChoice) return;
    const venueIndex = Number(venueChoice) - 1;
    const venue_id =
      Number.isInteger(venueIndex) && venueIndex >= 0
        ? activeHalls[venueIndex]?.id
        : venueChoice;
    if (!venue_id) return;
    setActionEventId(event.id);
    try {
      await api.eventManagement.patch(
        `/events/${encodeURIComponent(event.id)}`,
        { action, event_date, start_time, end_time, venue_id },
      );
      toast("Event rescheduled and attendees notified.", "success");
      await loadEvents();
      setAdminWorkspaceRefreshKey((key) => key + 1);
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "Could not reschedule event.",
        "error",
      );
    } finally {
      setActionEventId(null);
    }
  }

  async function openApprovalHistory(event: CampusEvent) {
    setHistoryEvent(event);
    setApprovalHistory([]);
    setHistoryError("");
    setHistoryLoading(true);

    try {
      const history = await getEventApprovalHistory(event.id);
      setApprovalHistory(history);
    } catch (err) {
      setHistoryError(
        err instanceof Error ? err.message : "Unable to load approval history.",
      );
    } finally {
      setHistoryLoading(false);
    }
  }

  async function openEventDetails(event: CampusEvent) {
    setDetailEvent(event);
    setAttendanceEventId(null);
    setApprovalHistory([]);
    setHistoryError("");
    setHistoryLoading(canViewApprovalHistory);
    setPageView("event-detail");
    if (!canViewApprovalHistory) return;
    try {
      setApprovalHistory(await getEventApprovalHistory(event.id));
    } catch (err) {
      setHistoryError(
        err instanceof Error ? err.message : "Unable to load event history.",
      );
    } finally {
      setHistoryLoading(false);
    }
  }

  async function openParticipantManagement(
    event: CampusEvent,
    forCertificates = false,
  ) {
    setParticipantEvent(event);
    setCertificateMode(forCertificates);
    setParticipants([]);
    setParticipantsError("");
    setParticipantSearch("");
    setParticipantStatus("all");
    setParticipantsLoading(true);

    try {
      const data = await getEventParticipants(event.id);
      setParticipants(data);
    } catch (err) {
      setParticipantsError(
        err instanceof Error ? err.message : "Unable to load participants.",
      );
    } finally {
      setParticipantsLoading(false);
    }
  }

  // ─── Derived state ──────────────────────────────────────────────────────────

  const filteredParticipants = participants.filter((p) => {
    const q = participantSearch.trim().toLowerCase();

    const matchName =
      !q ||
      p.student_name.toLowerCase().includes(q) ||
      p.student_id.toLowerCase().includes(q);

    const matchStatus =
      participantStatus === "all" ||
      p.registration_status === participantStatus;

    return matchName && matchStatus;
  });

  const filteredEvents = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return events.filter((ev) => {
      const matchesSearch =
        ev.title.toLowerCase().includes(search.toLowerCase()) ||
        ev.category.toLowerCase().includes(search.toLowerCase()) ||
        ev.description.toLowerCase().includes(search.toLowerCase());

      const eventDate = new Date(`${ev.event_date}T00:00:00`);
      let matchesTab = true;

      if (activeTab === "upcoming") {
        matchesTab = ev.status === "approved" && eventDate >= today;
      } else if (activeTab === "pending") {
        matchesTab =
          ev.status === "pending_hod" || ev.status === "pending_admin";
      } else if (activeTab === "completed") {
        matchesTab =
          ev.status === "completed" ||
          (ev.status === "approved" && eventDate < today);
      }

      return matchesSearch && matchesTab;
    });
  }, [events, search, activeTab]);

  const upcomingCount = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return events.filter(
      (ev) =>
        ev.status === "approved" &&
        new Date(`${ev.event_date}T00:00:00`) >= today,
    ).length;
  }, [events]);

  const pendingCount = useMemo(
    () =>
      events.filter(
        (ev) => ev.status === "pending_hod" || ev.status === "pending_admin",
      ).length,
    [events],
  );

  function exportParticipantsCSV() {
    if (!participantEvent || filteredParticipants.length === 0) return;

    const headers = [
      "Student Name",
      "Student ID",
      "Team",
      "Registration Status",
      "Registered At",
    ];

    const escapeCSV = (v: string) => `"${String(v).replace(/"/g, '""')}"`;

    const rows = filteredParticipants.map((p) => [
      p.student_name,
      p.student_id,
      p.team_name ?? "",
      p.registration_status,
      new Date(p.registered_at).toLocaleString("en-IN"),
    ]);

    const csv = [
      headers.map(escapeCSV).join(","),
      ...rows.map((r) => r.map(escapeCSV).join(",")),
    ].join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `${participantEvent.title.replace(/[^a-z0-9]/gi, "_")}_participants.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function exportParticipantsExcel() {
    if (!participantEvent || filteredParticipants.length === 0) return;
    const headers = [
      "Student Name",
      "Student ID",
      "Team",
      "Registration Status",
      "Registered At",
    ];
    const rows = [
      headers,
      ...filteredParticipants.map((p) => [
        p.student_name,
        p.student_id,
        p.team_name ?? "",
        p.registration_status,
        new Date(p.registered_at).toLocaleString("en-IN"),
      ]),
    ];
    const blob = createExcelWorkbook(rows);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${participantEvent.title.replace(/[^a-z0-9]/gi, "_")}_participants.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const tabs: { id: EventTab; label: string }[] = [
    { id: "all", label: "All Events" },
    { id: "upcoming", label: "Upcoming" },
    { id: "pending", label: "Pending Approval" },
    { id: "completed", label: "Completed" },
  ];

  // ─── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      <PageHeader
        title="College Event Management"
        subtitle="Discover, organise and manage college events from one place."
      />

      {currentRole === "event_coordinator" && (
        <div
          className="mb-6 grid gap-3 sm:grid-cols-2"
          role="tablist"
          aria-label="Event creation submodules"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeEventSubmodule === "builder"}
            onClick={() => {
              setActiveEventSubmodule("builder");
              void openCreateForm();
            }}
            className={`rounded-xl border p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-md ${activeEventSubmodule === "builder" ? "border-violet-300 bg-violet-100 shadow-sm" : "border-violet-100 bg-violet-50/60 hover:border-violet-300 hover:bg-violet-50"}`}
          >
            <span className="flex items-center gap-2 font-semibold text-navy-900">
              <CalendarCheck className="h-4 w-4 text-violet-700" />
              AI Smart Event Builder
            </span>
            <span className="mt-1 block text-xs leading-5 text-slate-500">
              Create and submit a campus event with AI-assisted description and
              objectives.
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeEventSubmodule === "creator"}
            onClick={() => void openSmartEventCreator()}
            className={`rounded-xl border p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-md ${activeEventSubmodule === "creator" ? "border-violet-300 bg-violet-100 shadow-sm" : "border-violet-100 bg-violet-50/60 hover:border-violet-300 hover:bg-violet-50"}`}
          >
            <span className="flex items-center gap-2 font-semibold text-navy-900">
              <Sparkles className="h-4 w-4 text-violet-700" />
              AI Smart Event Creator
            </span>
            <span className="mt-1 block text-xs leading-5 text-slate-500">
              Generate shareable event copy and a social media poster from event
              logistics.
            </span>
          </button>
        </div>
      )}

      {/* ── Event creation form ──────────────────────────────────────────── */}
      {pageView === "event-detail" && detailEvent ? (
        <section className="mx-auto w-full max-w-6xl space-y-4">
          <button
            type="button"
            onClick={() => setPageView("list")}
            className="btn-secondary"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Events
          </button>
          <article className="rounded-2xl border border-violet-300 bg-violet-50 p-5 shadow-sm sm:p-7">
            <div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">
                    {detailEvent.category}
                  </p>
                  <h2 className="mt-1 text-2xl font-bold text-navy-900">
                    {detailEvent.title}
                  </h2>
                </div>
                {!isStudent && <StatusBadge status={detailEvent.status} />}
              </div>
              <div className="mt-4 grid gap-3 text-sm text-violet-950 sm:grid-cols-2 lg:grid-cols-4">
                <span className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-violet-600" />
                  {formatDate(detailEvent.event_date)}
                </span>
                <span className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-violet-600" />
                  {formatTime(detailEvent.start_time)} –{" "}
                  {formatTime(detailEvent.end_time)}
                </span>
                <span className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-violet-600" />
                  {detailEvent.venue_name || "Venue not specified"}
                </span>
                <span className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-violet-600" />
                  {detailEvent.capacity} participants
                </span>
                <span className="flex items-center gap-2 sm:col-span-2">
                  <User className="h-4 w-4 text-violet-600" />
                  Chief guest: {detailEvent.chief_guest || "To be announced"}
                </span>
              </div>
            </div>
            <div
              className={`mt-5 grid gap-5 ${isStudent ? "" : "lg:grid-cols-[1.1fr_0.9fr]"}`}
            >
              <div>
                <div className="rounded-xl border border-violet-200 bg-white/75 p-4 sm:p-5">
                  <h3 className="font-semibold text-violet-950">
                    Event description
                  </h3>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-violet-950/80">
                    {detailEvent.description || "No description provided."}
                  </p>
                  {detailEvent.registration_type === "team" && (
                    <p className="mt-3 inline-flex rounded-lg bg-violet-100 px-3 py-2 text-sm text-violet-900">
                      Team registration · {detailEvent.min_team_size}–
                      {detailEvent.max_team_size} members
                    </p>
                  )}
                </div>
              </div>
              {canViewApprovalHistory && (
                <div>
                  <div className="rounded-xl border border-violet-200 bg-white/75 p-4 sm:p-5">
                    <h3 className="font-semibold text-violet-950">
                      Approval history
                    </h3>
                    {historyLoading ? (
                      <div className="flex items-center gap-2 py-5 text-sm text-violet-800">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Loading history…
                      </div>
                    ) : historyError ? (
                      <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                        {historyError}
                      </p>
                    ) : approvalHistory.length === 0 ? (
                      <p className="mt-3 text-sm text-violet-800">
                        No approval history recorded yet.
                      </p>
                    ) : (
                      <ol className="mt-3 max-h-64 space-y-2 overflow-y-auto">
                        {approvalHistory.map((approval) => (
                          <li
                            key={approval.id}
                            className="rounded-lg border border-violet-100 bg-violet-50/70 p-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-navy-900">
                                {approval.approval_level === "hod"
                                  ? "HOD review"
                                  : "Campus administrator review"}
                              </span>
                              <DecisionBadge decision={approval.decision} />
                            </div>
                            <p className="mt-1 text-sm text-slate-600">
                              {approval.reviewer_name} ·{" "}
                              {approval.reviewer_role.replace(/_/g, " ")}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {new Date(approval.reviewed_at).toLocaleString(
                                "en-IN",
                                { dateStyle: "medium", timeStyle: "short" },
                              )}
                            </p>
                            {approval.comments && (
                              <p className="mt-2 whitespace-pre-wrap border-t border-violet-100 pt-2 text-sm text-slate-600">
                                {approval.comments}
                              </p>
                            )}
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </div>
              )}
            </div>
          </article>
          <div
            className={
              isStudent
                ? "space-y-4 rounded-2xl border border-violet-200 bg-white p-4 shadow-sm sm:p-5"
                : "flex flex-wrap gap-2"
            }
          >
            {detailCanReview && (
              <>
                <button
                  type="button"
                  onClick={() => handleReview(detailEvent.id, "approved")}
                  className="btn-primary"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => handleReview(detailEvent.id, "rejected")}
                  className="btn-secondary text-red-600"
                >
                  <XCircle className="h-4 w-4" />
                  Reject
                </button>
              </>
            )}
            {isStudent &&
              detailEventUpcoming &&
              !detailEventRegistered &&
              detailEvent.registration_type === "individual" && (
                <button
                  type="button"
                  onClick={() => void handleRegistration(detailEvent.id)}
                  disabled={actionEventId === detailEvent.id}
                  className="btn-primary"
                >
                  {actionEventId === detailEvent.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CalendarCheck className="h-4 w-4" />
                  )}
                  Register for Event
                </button>
              )}
            {isStudent &&
              detailEventUpcoming &&
              detailEvent.registration_type === "team" && (
                <button
                  type="button"
                  onClick={() => setTeamRegEvent(detailEvent)}
                  className="btn-primary"
                >
                  <Users className="h-4 w-4" />
                  {detailEventRegistered
                    ? "View Team & Invite Code"
                    : "Register as a Team"}
                </button>
              )}
            {isStudent && detailEventRegistered && detailEventUpcoming && (
              <>
                <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  You are registered for this event.
                </div>
                {detailRegistrationId && (
                  <div className="w-full">
                    <StudentAttendanceQR
                      registrationId={detailRegistrationId}
                    />
                  </div>
                )}
              </>
            )}
            {isStudent && detailEventRegistered && detailEventCompleted && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setCertRecipient(null);
                    setCertEvent(detailEvent);
                  }}
                  className="btn-secondary"
                >
                  <Award className="h-4 w-4" />
                  Certificate
                </button>
                <button
                  type="button"
                  onClick={() => setFeedbackEvent(detailEvent)}
                  className="btn-secondary"
                >
                  <Star className="h-4 w-4" />
                  Give Feedback
                </button>
              </>
            )}
            {canScanAttendance && (
              <button
                type="button"
                onClick={() =>
                  setAttendanceEventId((active) =>
                    active === detailEvent.id ? null : detailEvent.id,
                  )
                }
                aria-expanded={attendanceEventId === detailEvent.id}
                className="btn-primary"
              >
                <QrCode className="h-4 w-4" />
                {attendanceEventId === detailEvent.id
                  ? "Close attendance scanner"
                  : "Scan attendance"}
              </button>
            )}
            {[
              // "campus_admin",
              "super_admin",
              "hod",
              "staff",
              "event_coordinator",
            ].includes(currentRole) && (
              <button
                type="button"
                onClick={() => void openParticipantManagement(detailEvent)}
                className="btn-secondary"
              >
                <Users className="h-4 w-4" />
                Participants
              </button>
            )}
            {[
              "campus_admin",
              "super_admin",
              "hod",
              "staff",
              "event_coordinator",
            ].includes(currentRole) &&
              detailEventCompleted && (
                <button
                  type="button"
                  onClick={() => setFeedbackViewEvent(detailEvent)}
                  className="btn-secondary"
                >
                  <Star className="h-4 w-4" />
                  Feedback
                </button>
              )}
            {detailEventCompleted && canScanAttendance && (
              <button
                type="button"
                onClick={() =>
                  void openParticipantManagement(detailEvent, true)
                }
                className="btn-secondary"
              >
                <Award className="h-4 w-4" />
                Generate certificates
              </button>
            )}
          </div>
          {canScanAttendance && attendanceEventId === detailEvent.id && (
            <EventAttendanceScanner
              eventId={detailEvent.id}
              eventTitle={detailEvent.title}
              onClose={() => setAttendanceEventId(null)}
            />
          )}
        </section>
      ) : pageView === "smart-event" ? (
        <SmartEventCreator
          halls={halls}
          onBack={() => {
            setPageView("list");
            setActiveEventSubmodule(null);
          }}
        />
      ) : pageView === "form" ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => {
              setPageView("list");
              setActiveEventSubmodule(null);
            }}
            className="btn-secondary"
            disabled={submitting}
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Events
          </button>

          <EventForm
            halls={halls}
            departments={departments}
            creatorDepartmentId={creatorDepartmentId}
            onSubmit={handleCreateEvent}
            onCancel={() => {
              setPageView("list");
              setActiveEventSubmodule(null);
            }}
            canUseAi={currentRole === "event_coordinator"}
          />
        </div>
      ) : (
        <>
          {isAdminRole && (
            <EventAdminWorkspace
              role={currentRole}
              refreshToken={adminWorkspaceRefreshKey}
              onDataLoaded={onAdminWorkspaceData}
            />
          )}
          {/* ── Stat cards ──────────────────────────────────────────────── */}
          {(isAdminRole || isEventCoordinator) && (
            <>
              <div className="border-t border-slate-200" />
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <button
                  type="button"
                  onClick={() =>
                    document
                      .getElementById("admin-event-list")
                      ?.scrollIntoView({ behavior: "smooth", block: "start" })
                  }
                  className="min-h-24 rounded-xl border border-violet-200 bg-violet-50 px-4 py-4 text-left transition hover:border-violet-300 hover:bg-violet-100"
                >
                  <span className="flex items-center justify-between gap-2 text-sm font-semibold text-violet-900">
                    Manage Events <CalendarDays className="h-4 w-4" />
                  </span>
                  <span className="mt-1 block text-xs text-violet-700">
                    Open event list and actions
                  </span>
                </button>
                <div className="min-h-24 rounded-xl border border-sky-200 bg-sky-50 px-4 py-4">
                  <span className="flex items-center justify-between gap-2 text-sm font-medium text-sky-900">
                    Total Events <CalendarDays className="h-4 w-4" />
                  </span>
                  <span className="mt-1 block text-2xl font-bold leading-7 text-slate-900">
                    {events.length}
                  </span>
                </div>
                <div className="min-h-24 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-4">
                  <span className="flex items-center justify-between gap-2 text-sm font-medium text-emerald-900">
                    Upcoming Events <CalendarCheck className="h-4 w-4" />
                  </span>
                  <span className="mt-1 block text-2xl font-bold leading-7 text-slate-900">
                    {upcomingCount}
                  </span>
                </div>
                <div className="min-h-24 rounded-xl border border-amber-200 bg-amber-50 px-4 py-4">
                  <span className="flex items-center justify-between gap-2 text-sm font-medium text-amber-900">
                    Pending Events <Clock className="h-4 w-4" />
                  </span>
                  <span className="mt-1 block text-2xl font-bold leading-7 text-slate-900">
                    {pendingCount}
                  </span>
                </div>
              </div>
            </>
          )}
          {!isAdminRole && !isEventCoordinator && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="card p-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-500">Total Events</p>
                  <CalendarDays className="h-5 w-5 text-brand-600" />
                </div>

                <h3 className="mt-3 text-2xl font-bold">{events.length}</h3>

                <p className="mt-1 text-xs text-slate-400">
                  Events visible to your account
                </p>
              </div>

              <div className="card p-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-500">Upcoming Events</p>
                  <CalendarCheck className="h-5 w-5 text-emerald-600" />
                </div>

                <h3 className="mt-3 text-2xl font-bold">{upcomingCount}</h3>

                <p className="mt-1 text-xs text-slate-400">
                  Approved upcoming events
                </p>
              </div>

              <div className="card p-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-500">
                    {isStudent ? "My Registrations" : "Pending Approvals"}
                  </p>

                  {isStudent ? (
                    <Award className="h-5 w-5 text-brand-600" />
                  ) : (
                    <Clock className="h-5 w-5 text-amber-600" />
                  )}
                </div>

                <h3 className="mt-3 text-2xl font-bold">
                  {isStudent ? registrations.length : pendingCount}
                </h3>

                <p className="mt-1 text-xs text-slate-400">
                  {isStudent
                    ? "Events you are registered for"
                    : "Pending in your visible events"}
                </p>
              </div>
            </div>
          )}

          {/* ── Main events card ─────────────────────────────────────────── */}
          <div
            id={
              isAdminRole || isEventCoordinator ? "admin-event-list" : undefined
            }
            className="card scroll-mt-24 p-5"
          >
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-navy-900">Events</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Browse and manage campus events.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <EventNotificationBell
                  unreadCount={unreadNotifCount}
                  onClick={() => setShowNotifications(true)}
                />

                <button
                  type="button"
                  onClick={() =>
                    setPageView((v) => (v === "calendar" ? "list" : "calendar"))
                  }
                  className="btn-secondary"
                >
                  {pageView === "calendar" ? (
                    <>
                      <CalendarDays className="h-4 w-4" />
                      List View
                    </>
                  ) : (
                    <>
                      <Calendar className="h-4 w-4" />
                      Calendar View
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void loadEvents()}
                  className="btn-secondary"
                  disabled={loading}
                >
                  <RefreshCw className="h-4 w-4" />
                  Refresh
                </button>

                {canCreateEvent && (
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => void openCreateForm()}
                  >
                    <Plus className="h-4 w-4" />
                    Create Event
                  </button>
                )}
              </div>
            </div>

            {/* ── Calendar view ─────────────────────────────────────────── */}
            {pageView === "calendar" ? (
              <div className="mt-5">
                <EventCalendar
                  events={events}
                  onEventClick={(ev) => {
                    setPageView("list");
                    setSearch(ev.title);
                  }}
                />
              </div>
            ) : (
              <>
                <div className="relative mt-5">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search events..."
                    className="input pl-10"
                  />
                </div>

                <div className="mt-5 flex flex-wrap gap-2 border-b border-slate-100 pb-3">
                  {tabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                        activeTab === tab.id
                          ? "bg-navy-900 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {loading ? (
                  <div className="flex items-center justify-center gap-2 py-16 text-slate-500">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Loading events...
                  </div>
                ) : filteredEvents.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-center">
                    <CalendarDays className="mb-3 h-10 w-10 text-slate-300" />

                    <h3 className="text-base font-semibold text-slate-700">
                      No events found
                    </h3>

                    <p className="mt-2 max-w-md text-sm text-slate-500">
                      {search
                        ? "Try another search term."
                        : "Events will appear here when they are available to your account."}
                    </p>
                  </div>
                ) : (
                  <div className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <div
                      className={`hidden items-center gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 lg:grid ${isAdminRole ? "grid-cols-[minmax(160px,1.5fr)_minmax(120px,1fr)_minmax(140px,1.1fr)_minmax(95px,.8fr)_minmax(115px,.8fr)_minmax(100px,.8fr)_minmax(100px,.8fr)_minmax(190px,auto)]" : isStudent ? "grid-cols-[minmax(210px,2fr)_minmax(150px,1.1fr)_minmax(160px,1.2fr)_minmax(170px,auto)]" : "grid-cols-[minmax(210px,2fr)_minmax(150px,1.1fr)_minmax(160px,1.2fr)_minmax(175px,auto)_minmax(170px,auto)]"}`}
                    >
                      <span>Event</span>
                      <span>Date &amp; time</span>
                      <span>Venue &amp; capacity</span>
                      {isAdminRole && (
                        <>
                          <span>Department</span>
                          <span>Regs / attendance</span>
                          <span>Feedback</span>
                          <span>Status / actions</span>
                        </>
                      )}
                      {!isAdminRole && (
                        <>
                          {!isStudent && <span>Status</span>}
                          <span>Details</span>
                        </>
                      )}
                    </div>
                    {filteredEvents.map((event) => {
                      const canAdminReview =
                        isCampusAdmin &&
                        ["pending_admin", "pending_hod"].includes(event.status);

                      const canReview = canAdminReview;
                      const isRegistered = registrations.includes(event.id);

                      const today = new Date();
                      today.setHours(0, 0, 0, 0);

                      const eventDate = new Date(
                        `${event.event_date}T00:00:00`,
                      );

                      const isUpcoming = eventDate >= today;

                      const isPastApproved =
                        event.status === "approved" && !isUpcoming;

                      const isCompleted =
                        event.status === "completed" || isPastApproved;

                      const canRegister =
                        isStudent &&
                        event.status === "approved" &&
                        isUpcoming &&
                        !isRegistered;

                      const canGiveFeedback =
                        isStudent && isCompleted && isRegistered;

                      const registrationId = registrationIds[event.id];
                      const adminEvent = adminWorkspaceData?.events.find(
                        (row) => row.id === event.id,
                      );

                      if (
                        [
                          "campus_admin",
                          "super_admin",
                          "hod",
                          "staff",
                          "student",
                          "security",
                          "maintenance",
                          "event_coordinator",
                          "apollo_caretaker",
                          "librarian",
                        ].includes(currentRole)
                      ) {
                        return (
                          <div
                            key={event.id}
                            className="border-b border-slate-100 transition last:border-b-0 hover:bg-violet-50/40"
                          >
                            <div
                              className={`grid grid-cols-1 gap-3 px-4 py-4 transition lg:items-center lg:gap-3 lg:px-5 ${isAdminRole ? "lg:grid-cols-[minmax(160px,1.5fr)_minmax(120px,1fr)_minmax(140px,1.1fr)_minmax(95px,.8fr)_minmax(115px,.8fr)_minmax(100px,.8fr)_minmax(100px,.8fr)_minmax(190px,auto)]" : isStudent ? "lg:grid-cols-[minmax(210px,2fr)_minmax(150px,1.1fr)_minmax(160px,1.2fr)_minmax(170px,auto)]" : "lg:grid-cols-[minmax(210px,2fr)_minmax(150px,1.1fr)_minmax(160px,1.2fr)_minmax(175px,auto)_minmax(170px,auto)]"}`}
                            >
                              <button
                                type="button"
                                onClick={() => void openEventDetails(event)}
                                className="min-w-0 text-left"
                              >
                                <span className="text-xs font-semibold uppercase tracking-wide text-violet-700">
                                  {event.category}
                                </span>
                                <h3 className="mt-1 truncate font-semibold text-navy-900">
                                  {event.title}
                                </h3>
                                {isAdminRole &&
                                adminEvent?.resource_requirements?.length ? (
                                  <span className="mt-1 block truncate text-xs text-slate-500">
                                    Resources:{" "}
                                    {adminEvent.resource_requirements.join(
                                      ", ",
                                    )}
                                  </span>
                                ) : null}
                              </button>
                              <span className="text-sm text-slate-600">
                                <span className="text-xs font-medium text-slate-400 lg:hidden">
                                  Date &amp; time:{" "}
                                </span>
                                {formatDate(event.event_date)}
                                <span className="block text-xs text-slate-500">
                                  {formatTime(event.start_time)}–
                                  {formatTime(event.end_time)}
                                </span>
                              </span>
                              <span className="text-sm text-slate-600">
                                <span className="text-xs font-medium text-slate-400 lg:hidden">
                                  Venue &amp; capacity:{" "}
                                </span>
                                {event.venue_name || "Venue not specified"}
                                <span className="block text-xs text-slate-500">
                                  {event.capacity} participants
                                </span>
                              </span>
                              {isAdminRole && (
                                <span className="text-sm text-slate-600">
                                  <span className="text-xs font-medium text-slate-400 lg:hidden">
                                    Department:{" "}
                                  </span>
                                  {adminEvent?.department_name ||
                                    "College-wide"}
                                </span>
                              )}
                              {isAdminRole && (
                                <span className="text-sm text-slate-600">
                                  <span className="text-xs font-medium text-slate-400 lg:hidden">
                                    Registrations / attendance:{" "}
                                  </span>
                                  {adminEvent
                                    ? `${adminEvent.registrations ?? 0} / ${adminEvent.attendance ?? 0}`
                                    : "—"}
                                </span>
                              )}
                              {isAdminRole && (
                                <span className="text-sm text-slate-600">
                                  <span className="text-xs font-medium text-slate-400 lg:hidden">
                                    Feedback:{" "}
                                  </span>
                                  {adminEvent
                                    ? `${adminEvent.feedback_count ?? 0} responses${adminEvent.feedback_count ? ` · ${adminEvent.average_rating}★` : ""}`
                                    : "—"}
                                </span>
                              )}
                              {!isStudent && (
                                <div className="flex items-center">
                                  <span className="mr-2 text-xs font-medium text-slate-400 lg:hidden">
                                    Status:
                                  </span>
                                  <StatusBadge status={event.status} />
                                </div>
                              )}
                              {isAdminRole ? (
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold">
                                  <button
                                    type="button"
                                    onClick={() => void openEventDetails(event)}
                                    className="text-violet-700 hover:underline"
                                  >
                                    View details
                                  </button>
                                  {event.status !== "cancelled" && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={!!actionEventId}
                                        onClick={() =>
                                          void manageAdminEvent(
                                            event,
                                            "reschedule",
                                          )
                                        }
                                        className="text-violet-700 hover:underline disabled:opacity-50"
                                      >
                                        Reschedule
                                      </button>
                                      <button
                                        type="button"
                                        disabled={!!actionEventId}
                                        onClick={() =>
                                          void manageAdminEvent(event, "cancel")
                                        }
                                        className="text-rose-700 hover:underline disabled:opacity-50"
                                      >
                                        {actionEventId === event.id
                                          ? "Saving…"
                                          : "Cancel"}
                                      </button>
                                    </>
                                  )}
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void openEventDetails(event)}
                                  className="whitespace-nowrap text-left text-sm font-semibold text-violet-700 hover:text-violet-900 hover:underline"
                                >
                                  View more details{" "}
                                  <span aria-hidden="true">→</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      }

                      return (
                        <article
                          key={event.id}
                          className="rounded-xl border border-slate-200 p-5 transition hover:border-brand-200"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <span className="text-xs font-semibold uppercase tracking-wide text-brand-600">
                                {event.category}
                              </span>

                              <h3 className="mt-1 text-lg font-semibold text-navy-900">
                                {event.title}
                              </h3>
                            </div>

                            {!isStudent && (
                              <StatusBadge status={event.status} />
                            )}
                          </div>

                          <p className="mt-3 text-sm leading-6 text-slate-600">
                            {event.description}
                          </p>

                          <div className="mt-4 grid grid-cols-1 gap-3 text-sm text-slate-600 sm:grid-cols-2">
                            <div className="flex items-center gap-2">
                              <CalendarDays className="h-4 w-4 text-slate-400" />
                              {formatDate(event.event_date)}
                            </div>

                            <div className="flex items-center gap-2">
                              <Clock className="h-4 w-4 text-slate-400" />
                              {formatTime(event.start_time)} –{" "}
                              {formatTime(event.end_time)}
                            </div>

                            <div className="flex items-center gap-2">
                              <MapPin className="h-4 w-4 text-slate-400" />
                              {event.venue_name ?? "Venue not specified"}
                            </div>

                            <div className="flex items-center gap-2">
                              <Users className="h-4 w-4 text-slate-400" />
                              Capacity: {event.capacity}
                              {event.registration_type === "team" && (
                                <span className="ml-1 rounded-full bg-brand-50 px-2 py-0.5 text-xs text-brand-600">
                                  Team ({event.min_team_size}–
                                  {event.max_team_size})
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Admin/Staff actions */}
                          <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                            {canScanAttendance && (
                              <button
                                type="button"
                                onClick={() => void openEventDetails(event)}
                                className="btn-secondary"
                              >
                                <CalendarCheck className="h-4 w-4" />
                                View more details
                              </button>
                            )}
                            {canViewApprovalHistory && (
                              <button
                                type="button"
                                onClick={() => void openApprovalHistory(event)}
                                className="btn-secondary"
                              >
                                <History className="h-4 w-4" />
                                Approval History
                              </button>
                            )}

                            {[
                              // "campus_admin",
                              "super_admin",
                              "hod",
                              "staff",
                              "event_coordinator",
                            ].includes(currentRole) && (
                              <button
                                type="button"
                                onClick={() =>
                                  void openParticipantManagement(event)
                                }
                                className="btn-secondary"
                              >
                                <Users className="h-4 w-4" />
                                Participants
                              </button>
                            )}

                            {[
                              "campus_admin",
                              "super_admin",
                              "hod",
                              "staff",
                              "event_coordinator",
                            ].includes(currentRole) &&
                              isCompleted && (
                                <button
                                  type="button"
                                  onClick={() => setFeedbackViewEvent(event)}
                                  className="btn-secondary"
                                >
                                  <Star className="h-4 w-4" />
                                  Feedback
                                </button>
                              )}
                          </div>

                          {/* HOD/Admin review */}
                          {canReview && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  handleReview(event.id, "approved")
                                }
                                disabled={actionEventId === event.id}
                                className="btn-primary"
                              >
                                {actionEventId === event.id ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="h-4 w-4" />
                                )}
                                Approve
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  handleReview(event.id, "rejected")
                                }
                                disabled={actionEventId === event.id}
                                className="btn-secondary text-red-600"
                              >
                                <XCircle className="h-4 w-4" />
                                Reject
                              </button>
                            </div>
                          )}

                          {/* Student: individual registration */}
                          {canRegister &&
                            event.registration_type === "individual" && (
                              <div className="mt-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleRegistration(event.id)
                                  }
                                  disabled={actionEventId === event.id}
                                  className="btn-primary"
                                >
                                  {actionEventId === event.id ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <CalendarCheck className="h-4 w-4" />
                                  )}
                                  Register for Event
                                </button>
                              </div>
                            )}

                          {/* Student: team registration */}
                          {isStudent &&
                            event.status === "approved" &&
                            isUpcoming &&
                            event.registration_type === "team" && (
                              <div className="mt-3">
                                <button
                                  type="button"
                                  onClick={() => setTeamRegEvent(event)}
                                  className="btn-primary"
                                >
                                  <Users className="h-4 w-4" />
                                  {isRegistered
                                    ? "View Team & Invite Code"
                                    : "Register as a Team"}
                                </button>
                              </div>
                            )}

                          {/* Student: registered badge */}
                          {isStudent && isRegistered && isUpcoming && (
                            <p className="mt-3 text-sm font-medium text-emerald-700">
                              ✓ You are registered for this event.
                            </p>
                          )}

                          {/* Student: attendance QR */}
                          {isStudent &&
                            isRegistered &&
                            registrationId &&
                            isUpcoming && (
                              <StudentAttendanceQR
                                registrationId={registrationId}
                              />
                            )}

                          {/* Student: certificate download */}
                          {isStudent && isRegistered && isCompleted && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setCertRecipient(null);
                                  setCertEvent(event);
                                }}
                                className="btn-secondary"
                              >
                                <Award className="h-4 w-4" />
                                Certificate
                              </button>

                              {canGiveFeedback && (
                                <button
                                  type="button"
                                  onClick={() => setFeedbackEvent(event)}
                                  className="btn-secondary"
                                >
                                  <Star className="h-4 w-4" />
                                  Give Feedback
                                </button>
                              )}
                            </div>
                          )}

                          {/* Status hints */}
                          {event.status === "pending_admin" && (
                            <p className="mt-3 text-xs text-orange-700">
                              Awaiting Campus Admin approval.
                            </p>
                          )}
                          {event.status === "pending_hod" && (
                            <p className="mt-3 text-xs text-orange-700">
                              Awaiting Campus Admin approval.
                            </p>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}

      {/* ── Notifications panel ──────────────────────────────────────────── */}
      {showNotifications && (
        <EventNotificationsPanel
          onClose={() => {
            setShowNotifications(false);
            void loadNotifCount();
          }}
        />
      )}

      {/* ── Participant management modal ─────────────────────────────────── */}
      <Modal
        open={!!participantEvent}
        title={`Participant Management — ${participantEvent?.title ?? ""}`}
        onClose={() => setParticipantEvent(null)}
        size="xl"
      >
        {participantsError && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {participantsError}
          </div>
        )}

        {participantsLoading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin" />
            Loading participants...
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-sm text-slate-500">Total Registrations</p>
                <h3 className="mt-2 text-2xl font-bold">
                  {participants.length}
                </h3>
              </div>

              <div className="rounded-xl bg-emerald-50 p-4">
                <p className="text-sm text-emerald-700">Active</p>
                <h3 className="mt-2 text-2xl font-bold text-emerald-800">
                  {
                    participants.filter(
                      (p) => p.registration_status === "registered",
                    ).length
                  }
                </h3>
              </div>

              <div className="rounded-xl bg-brand-50 p-4">
                <p className="text-sm text-brand-700">Attended</p>
                <h3 className="mt-2 text-2xl font-bold text-brand-800">
                  {
                    participants.filter(
                      (p) => p.registration_status === "attended",
                    ).length
                  }
                </h3>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-3 md:flex-row">
              <input
                type="text"
                value={participantSearch}
                onChange={(e) => setParticipantSearch(e.target.value)}
                placeholder="Search by name or ID..."
                className="input flex-1"
              />

              <select
                value={participantStatus}
                onChange={(e) =>
                  setParticipantStatus(
                    e.target.value as typeof participantStatus,
                  )
                }
                className="input md:max-w-48"
              >
                <option value="all">All statuses</option>
                <option value="registered">Registered</option>
                <option value="cancelled">Cancelled</option>
                <option value="attended">Attended</option>
              </select>

              <button
                type="button"
                onClick={exportParticipantsCSV}
                disabled={filteredParticipants.length === 0}
                className="btn-secondary"
              >
                <Download className="h-4 w-4" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={exportParticipantsExcel}
                disabled={filteredParticipants.length === 0}
                className="btn-primary"
              >
                <Download className="h-4 w-4" />
                Export Excel
              </button>
            </div>

            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Student ID</th>
                    <th className="px-4 py-3">Team</th>
                    <th className="px-4 py-3">Registered On</th>
                    <th className="px-4 py-3">Status</th>
                    {certificateMode && (
                      <th className="px-4 py-3">Certificate</th>
                    )}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {filteredParticipants.map((p) => (
                    <tr key={p.registration_id}>
                      <td className="px-4 py-3 font-medium text-slate-800">
                        {p.student_name}
                      </td>

                      <td className="px-4 py-3 text-slate-600">
                        {p.student_id}
                      </td>

                      <td className="px-4 py-3 text-slate-600">
                        {p.team_name ?? "—"}
                      </td>

                      <td className="px-4 py-3 text-slate-600">
                        {new Date(p.registered_at).toLocaleString("en-IN")}
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            p.registration_status === "registered"
                              ? "bg-emerald-50 text-emerald-700"
                              : p.registration_status === "attended"
                                ? "bg-brand-50 text-brand-700"
                                : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {p.registration_status}
                        </span>
                      </td>
                      {certificateMode && (
                        <td className="px-4 py-3">
                          {p.registration_status === "attended" ? (
                            <button
                              type="button"
                              className="btn-secondary whitespace-nowrap"
                              onClick={() => {
                                if (!participantEvent) return;
                                setCertRecipient({
                                  studentName: p.student_name,
                                  registrationId: p.registration_id,
                                });
                                setCertEvent(participantEvent);
                                setParticipantEvent(null);
                              }}
                            >
                              <Award className="h-4 w-4" />
                              Generate
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">
                              Attendance required
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}

                  {filteredParticipants.length === 0 && (
                    <tr>
                      <td
                        colSpan={certificateMode ? 6 : 5}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        No participants found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <p className="mt-3 text-xs text-slate-500">
              Showing {filteredParticipants.length} of {participants.length}{" "}
              registrations.
            </p>
          </>
        )}
      </Modal>

      {/* ── Approval history modal ───────────────────────────────────────── */}
      <Modal
        open={!!historyEvent}
        title={`Approval History — ${historyEvent?.title ?? ""}`}
        onClose={() => setHistoryEvent(null)}
        size="md"
      >
        {historyLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin" />
            Loading...
          </div>
        ) : historyError ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {historyError}
          </div>
        ) : approvalHistory.length === 0 ? (
          <div className="py-10 text-center">
            <History className="mx-auto mb-3 h-9 w-9 text-slate-300" />
            <p className="text-sm text-slate-500">No approval records yet.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {approvalHistory.map((approval) => (
              <div key={approval.id} className="relative pl-8">
                <div
                  className={`absolute left-0 top-1 flex h-6 w-6 items-center justify-center rounded-full ${
                    approval.decision === "approved"
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-red-100 text-red-700"
                  }`}
                >
                  {approval.decision === "approved" ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <XCircle className="h-4 w-4" />
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold text-navy-900">
                      {approval.approval_level === "hod"
                        ? "HOD Review"
                        : "Campus Administrator Review"}
                    </h3>

                    <DecisionBadge decision={approval.decision} />
                  </div>

                  <p className="mt-2 text-sm text-slate-700">
                    {approval.reviewer_name}
                  </p>

                  <p className="text-xs capitalize text-slate-500">
                    {approval.reviewer_role.replace(/_/g, " ")}
                  </p>

                  <p className="mt-2 text-xs text-slate-500">
                    {new Date(approval.reviewed_at).toLocaleString("en-IN", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </p>

                  {approval.comments && (
                    <div className="mt-3 rounded-lg bg-slate-50 p-3">
                      <p className="text-xs font-semibold text-slate-600">
                        Comments
                      </p>

                      <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                        {approval.comments}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* ── Student feedback submission modal ───────────────────────────── */}
      <Modal
        open={!!feedbackEvent}
        title={`Event Feedback — ${feedbackEvent?.title ?? ""}`}
        onClose={() => setFeedbackEvent(null)}
        size="md"
      >
        {feedbackEvent && (
          <EventFeedbackForm
            event={feedbackEvent}
            onClose={() => setFeedbackEvent(null)}
          />
        )}
      </Modal>

      {/* ── Feedback viewer modal (staff/admin/hod) ──────────────────────── */}
      <Modal
        open={!!feedbackViewEvent}
        title={`Feedback Summary — ${feedbackViewEvent?.title ?? ""}`}
        onClose={() => setFeedbackViewEvent(null)}
        size="lg"
      >
        {feedbackViewEvent && <EventFeedbackViewer event={feedbackViewEvent} />}
      </Modal>

      {/* ── Certificate modal ────────────────────────────────────────────── */}
      <Modal
        open={!!certEvent}
        title={`Participation Certificate — ${certEvent?.title ?? ""}`}
        onClose={() => {
          setCertEvent(null);
          setCertRecipient(null);
        }}
        size="xl"
      >
        {certEvent && (
          <EventCertificate
            event={certEvent}
            studentName={certRecipient?.studentName ?? userName}
            registrationId={
              certRecipient?.registrationId ??
              registrationIds[certEvent.id] ??
              certEvent.id
            }
          />
        )}
      </Modal>

      {/* ── Team registration modal ──────────────────────────────────────── */}
      <Modal
        open={!!teamRegEvent}
        title={`Team Registration — ${teamRegEvent?.title ?? ""}`}
        onClose={() => setTeamRegEvent(null)}
        size="md"
      >
        {teamRegEvent && (
          <EventTeamRegistration
            event={teamRegEvent}
            onRegistered={(registrationId) => {
              setRegistrationIds((prev) => ({
                ...prev,
                [teamRegEvent.id]: registrationId,
              }));

              setRegistrations((prev) =>
                prev.includes(teamRegEvent.id)
                  ? prev
                  : [...prev, teamRegEvent.id],
              );

              toast("Team registration updated.", "success");
            }}
          />
        )}
      </Modal>

      {/* ── Event Review Dialog ──────────────────────────────────────────── */}
      <Modal
        open={!!reviewDialog}
        title={
          reviewDialog?.decision === "approved"
            ? "Approve Event"
            : "Reject Event"
        }
        onClose={() => setReviewDialog(null)}
        size="md"
      >
        <div className="space-y-4">
          {reviewDialog?.decision === "approved" ? (
            <div className="flex items-start gap-3 rounded-xl bg-emerald-50 p-4">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <p className="text-sm font-medium text-emerald-800">
                  Confirm Approval
                </p>
                <p className="mt-1 text-sm text-emerald-700">
                  You are about to approve this event. It will move to the next
                  stage of the approval workflow.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-xl bg-red-50 p-4">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div>
                <p className="text-sm font-medium text-red-800">
                  Confirm Rejection
                </p>
                <p className="mt-1 text-sm text-red-700">
                  You are about to reject this event. The organiser will be
                  notified.
                </p>
              </div>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {reviewDialog?.decision === "rejected"
                ? "Reason for rejection *"
                : "Comments (optional)"}
            </label>
            <textarea
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder={
                reviewDialog?.decision === "rejected"
                  ? "Enter the reason for rejection..."
                  : "Add an optional comment..."
              }
              className="input w-full resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setReviewDialog(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={
                !!actionEventId ||
                (reviewDialog?.decision === "rejected" && !reviewComment.trim())
              }
              className={
                reviewDialog?.decision === "approved"
                  ? "btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
                  : "inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
              }
              onClick={() => void confirmReview()}
            >
              {actionEventId ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : reviewDialog?.decision === "approved" ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <XCircle className="h-4 w-4" />
              )}
              {actionEventId
                ? "Processing..."
                : reviewDialog?.decision === "approved"
                  ? "Confirm Approval"
                  : "Confirm Rejection"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
