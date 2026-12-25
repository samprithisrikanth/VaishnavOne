import { ReportChart } from '@/components/ui/ReportChart';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Clock,
  CreditCard,
  RefreshCw,
  Search,
  Users,
  CheckCircle2,
  Download,
  Copy,
  Filter,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
  Sparkles,
} from 'lucide-react';
import type { Role } from '@/types';
import { api } from '@/lib/api';
import { toast } from '@/lib/toast';
import { SectionSelector } from '@/components/ui/SectionSelector';
import {
  createLatecomerRecord,
  getLatecomerRecords,
  getLatecomerSummary,
  getMyLatecomerRecords,
  getRepeatLatecomers,
  markIdCardCollected,
  markIdCardReceivedByHod,
  markIdCardReturned,
} from '@/lib/latecomers';
import type {
  LatecomerRecord,
  LatecomerSummary,
  RepeatLatecomer,
} from './latecomer.types';

interface LatecomerPageProps {
  userId: string;
  role: Role;
}

interface StudentOption {
  id: string;
  full_name: string;
  register_number?: string | null;
  email?: string;
}

interface DepartmentOption {
  id: string;
  name: string;
}

interface WeeklyLatecomerClassification {
  classification: 'monitor' | 'parent_concern';
  rationale: string;
  parentContactProposal: string | null;
}
interface ParentFollowup { id: string; student_id: string; student_name: string; department_name?: string; message: string; contacted_at: string; contacted_by_name?: string; late_arrivals?: number; meeting_completed_at?: string; meeting_completed_by_name?: string }

const EMPTY_SUMMARY: LatecomerSummary = {
  totalRecords: 0,
  pendingIdCards: 0,
  returnedIdCards: 0,
  repeatStudents: 0,
};

function formatDate(value: string) {
  return new Date(value).toLocaleString([], {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function formatDateShort(value: string) {
  return new Date(value).toLocaleDateString([], { dateStyle: 'medium' });
}

// ─── CSV Export ────────────────────────────────────────────────────────────────

function exportToCSV(records: LatecomerRecord[]) {
  const header = [
    'Student Name',
    'Department',
    'Arrival Date & Time',
    'Reason',
    'ID Card Collected',
    'ID Card Returned',
    'Notes',
  ].join(',');

  const rows = records.map((r) => {
    const escape = (v: string | null | undefined) =>
      `"${(v ?? '').replace(/"/g, '""')}"`;
    return [
      escape(r.student?.full_name),
      escape(r.department?.name),
      escape(formatDate(r.arrival_at)),
      escape(r.reason),
      r.id_card_collected_at ? formatDate(r.id_card_collected_at) : 'No',
      r.id_card_returned_at ? formatDate(r.id_card_returned_at) : 'No',
      escape(r.notes),
    ].join(',');
  });

  const csv = [header, ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `latecomer-report-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function exportToExcel(records: LatecomerRecord[], date: string) {
  const escape = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] || character);
  const rows = records.map((record) => `<tr><td>${escape(record.student?.full_name || 'Student')}</td><td>${escape(record.student?.register_number || '—')}</td><td>${escape(record.department?.name || '—')}</td><td>${escape(formatDate(record.arrival_at))}</td><td>${record.id_card_received_by_hod_at ? 'Received by department' : record.id_card_returned_at ? 'Handed to department' : record.id_card_collected_at ? 'Collected by Security' : 'Not collected'}</td></tr>`).join('');
  const html = `<html><head><meta charset="utf-8"></head><body><table border="1"><thead><tr><th>Student name</th><th>Roll number</th><th>Department</th><th>Entry date and time</th><th>ID card status</th></tr></thead><tbody>${rows}</tbody></table></body></html>`;
  const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `latecomers-${date || new Date().toISOString().slice(0, 10)}.xls`;
  anchor.click();
  URL.revokeObjectURL(url);
}

// ─── Stat Card ─────────────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  icon: Icon,
  color = 'slate',
}: {
  label: string;
  value: number;
  icon: typeof Clock;
  color?: 'slate' | 'amber' | 'green' | 'red';
}) {
  const colorMap = {
    slate: 'text-slate-500 bg-slate-50',
    amber: 'text-amber-600 bg-amber-50',
    green: 'text-green-600 bg-green-50',
    red: 'text-red-600 bg-red-50',
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">{label}</p>
        <span className={`rounded-lg p-2 ${colorMap[color]}`}>
          <Icon className="h-5 w-5" />
        </span>
      </div>

      <p className="mt-3 text-2xl font-semibold text-slate-900">{value}</p>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

export function LatecomerPage({ userId, role }: LatecomerPageProps) {
  const [adminSection, setAdminSection] = useState<'reports' | 'records' | 'recurring'>('reports');
  const canManage = role === 'staff' || role === 'security';
  const canManageCards = role === 'security';
  const canConfirmIdCards = role === 'hod' || role === 'staff';
  const isAdminReview = role === 'campus_admin' || role === 'super_admin';
  const isHodReview = role === 'hod';
  const isWeeklyReview = isAdminReview || isHodReview;
  const canViewWeeklyRepeaters = canManage || isAdminReview || role === 'hod';
  const isStudent = role === 'student';

  const [records, setRecords] = useState<LatecomerRecord[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [summary, setSummary] = useState<LatecomerSummary>(EMPTY_SUMMARY);
  const [repeatStudents, setRepeatStudents] = useState<RepeatLatecomer[]>([]);
  const [parentFollowups, setParentFollowups] = useState<Record<string, ParentFollowup>>({});
  const [weeklyClassifications, setWeeklyClassifications] = useState<Record<string, WeeklyLatecomerClassification>>({});
  const [classifyingWeekly, setClassifyingWeekly] = useState(false);
  const [classificationProvider, setClassificationProvider] = useState('');
  const [hodSubmodule, setHodSubmodule] = useState<'id-card-handover' | 'repeat-latecomers'>('id-card-handover');
  const [selectedParentStudent, setSelectedParentStudent] = useState<RepeatLatecomer | null>(null);
  const [parentMessageDraft, setParentMessageDraft] = useState('');
  const [threshold,setThreshold]=useState(4);
  const [reportPeriod,setReportPeriod]=useState<'week'|'month'>('week');
  const [savingThreshold,setSavingThreshold]=useState(false);
  const [notifyingHods,setNotifyingHods]=useState(false);
  const [savingParentFollowup,setSavingParentFollowup]=useState(false);

  // Form state
  const [selectedStudent, setSelectedStudent] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [showStudentOptions, setShowStudentOptions] = useState(false);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');

  // Filter state
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [selectedEntryDate, setSelectedEntryDate] = useState(() => { const date = new Date(); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); return date.toISOString().slice(0, 10); });
  const [fromDate, setFromDate] = useState(() => role === 'security' ? selectedEntryDate : '');
  const [toDate, setToDate] = useState(() => role === 'security' ? selectedEntryDate : '');
  const [idCardFilter, setIdCardFilter] = useState('all');
  const [showFilters, setShowFilters] = useState(false);

  // UI state
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);

  const filteredStudents = useMemo(() => {
    const term = studentSearch.trim().toLowerCase();
    return students
      .filter((student) =>
        !term ||
        student.full_name.toLowerCase().includes(term) ||
        student.email?.toLowerCase().includes(term)
      )
      .slice(0, 50);
  }, [students, studentSearch]);

  const loadData = useCallback(async () => {
    setLoading(true);

    try {
      const periodStart = new Date();
      periodStart.setHours(0, 0, 0, 0);
      if(reportPeriod==='week')periodStart.setDate(periodStart.getDate()-((periodStart.getDay()+6)%7));
      else periodStart.setDate(1);
      const weekFilters = { from: periodStart.toISOString(), to: new Date().toISOString() };
      const [recordData, summaryData, repeatData] = await Promise.all([
        isHodReview||isAdminReview
          ? getLatecomerRecords()
          : isStudent
            ? getMyLatecomerRecords(userId)
            : getLatecomerRecords(),
        isHodReview ? Promise.resolve(EMPTY_SUMMARY) : getLatecomerSummary(),
        canViewWeeklyRepeaters
          ? getRepeatLatecomers(weekFilters, threshold)
          : Promise.resolve([]),
      ]);

      setRecords(recordData);
      setSummary(summaryData);

      if (isHodReview) {
        const { data: followups, error: followupError } = await api.functions.invoke('latecomer-parent-followups', { body: { action: 'list' } });
        if (followupError) throw followupError;
        const followupMap = Object.fromEntries(((followups || []) as ParentFollowup[]).map((item) => [item.student_id, item]));
        setParentFollowups(followupMap);
        setRepeatStudents(repeatData.filter((student) => !followupMap[student.studentId]));
      } else { setParentFollowups({}); setRepeatStudents(repeatData); }

      if(role==='campus_admin'||role==='hod'){
        const {data,error}=await api.functions.invoke('latecomer-admin-settings',{body:{action:'get'}});
        if(error)throw error;
        if(data?.weekly_threshold)setThreshold(data.weekly_threshold);
      }

      if (canManage) {
        const [studentsRes, deptsRes] = await Promise.all([
          api
            .from('profiles')
            .select('id, full_name, email, register_number')
            .eq('role', 'student')
            .eq('is_active', true)
            .order('full_name'),
          api
            .from('departments')
            .select('id, name')
            .order('name'),
        ]);

        if (studentsRes.error) throw studentsRes.error;
        if (deptsRes.error) throw deptsRes.error;

        setStudents(studentsRes.data ?? []);
        setDepartments(deptsRes.data ?? []);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to load latecomer records.', 'error');
    } finally {
      setLoading(false);
    }
  }, [canManage, canViewWeeklyRepeaters, hodSubmodule, isAdminReview, isHodReview, isStudent, isWeeklyReview, role, userId, threshold, reportPeriod]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Client-side filtering
  const filteredRecords = useMemo(() => {
    const term = search.trim().toLowerCase();
    const from = fromDate ? new Date(fromDate).getTime() : null;
    const to = toDate
      ? new Date(toDate + 'T23:59:59').getTime()
      : null;

    return records.filter((record) => {
      const studentName = record.student?.full_name ?? '';
      const deptName = record.department?.name ?? '';
      const arrivalTime = new Date(record.arrival_at).getTime();
      const collected = Boolean(record.id_card_collected_at);
      const returned = Boolean(record.id_card_returned_at);

      const matchesSearch =
        !term ||
        studentName.toLowerCase().includes(term) ||
        deptName.toLowerCase().includes(term) ||
        (record.reason ?? '').toLowerCase().includes(term);

      const matchesDept =
        deptFilter === 'all' || record.department_id === deptFilter;

      const matchesFrom = !from || arrivalTime >= from;
      const matchesTo = !to || arrivalTime <= to;

      const matchesIdCard =
        idCardFilter === 'all' ||
        (idCardFilter === 'not_collected' && !collected) ||
        (idCardFilter === 'collected' && collected && !returned) ||
        (idCardFilter === 'returned' && returned);

      return (
        matchesSearch &&
        matchesDept &&
        matchesFrom &&
        matchesTo &&
        matchesIdCard
      );
    });
  }, [records, search, deptFilter, fromDate, toDate, idCardFilter]);

  const handleCreate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedStudent) {
      toast('Please select a student.', 'error');
      return;
    }
    setSaving(true);
    try {
      await createLatecomerRecord({
        studentId: selectedStudent,
        reason: reason.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      setSelectedStudent('');
      setStudentSearch('');
      setReason('');
      setNotes('');
      toast('Late arrival recorded successfully.', 'success');
      await loadData();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to record late arrival.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCardAction = async (recordId: string, action: 'collect' | 'return' | 'receive') => {
    setActionId(recordId);
    try {
      if (action === 'collect') {
        await markIdCardCollected(recordId);
        toast('ID card marked as collected.', 'success');
      } else if (action === 'return') {
        await markIdCardReturned(recordId);
        toast('ID card marked as returned.', 'success');
      } else {
        await markIdCardReceivedByHod(recordId);
        toast('ID card receipt confirmed.', 'success');
      }
      await loadData();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to update ID-card status.', 'error');
    } finally {
      setActionId(null);
    }
  };

  const handleGenerateParentMessage = async (student: RepeatLatecomer) => {
    setSelectedParentStudent(student);
    setParentMessageDraft(parentFollowups[student.studentId]?.message || '');
    if (parentFollowups[student.studentId]) {
      setClassificationProvider('Saved parent follow-up');
      setWeeklyClassifications((current) => ({ ...current, [student.studentId]: { classification: 'parent_concern', rationale: 'Parent contact has already been recorded for this week.', parentContactProposal: parentFollowups[student.studentId].message } }));
      return;
    }
    setParentMessageDraft('');
    setClassificationProvider('');
    setClassifyingWeekly(true);
    try {
      const { data, error } = await api.functions.invoke('classify-weekly-latecomers', {
        body: { students: [{ count: student.count, studentName: student.studentName, departmentName: student.departmentName }] },
      });
      if (error || !data?.success) throw error ?? new Error(data?.error || 'AI message generation failed.');
      const result = data.classifications?.[0];
      const message = typeof result?.parentContactMessage === 'string' && result.parentContactMessage.trim()
        ? result.parentContactMessage.trim()
        : `Dear Parent/Guardian of ${student.studentName},\n\nI hope you are well. Our attendance records show that ${student.studentName} has arrived late to college ${student.count} times this week. We would like to discuss this concern with you and understand how we can support ${student.studentName}.\n\nYour attendance at an in-person meeting with the Head of Department is required. The HOD will contact you to arrange a suitable meeting time. Thank you for your cooperation and partnership.\n\nBest regards,\n${student.studentName}`;
      setWeeklyClassifications((current) => ({
        ...current,
        [student.studentId]: {
          classification: 'parent_concern',
          rationale: result?.rationale || 'More than three late arrivals were recorded this week. A respectful in-person parent meeting is proposed for HOD review.',
          parentContactProposal: message,
        },
      }));
      setParentMessageDraft(message);
      setClassificationProvider(data.provider || 'AI');
    } catch (error) {
      console.warn('Parent message generation unavailable:', error);
      const fallback = `Dear Parent/Guardian of ${student.studentName},\n\nI hope you are well. Our attendance records show that ${student.studentName} has arrived late to college ${student.count} times this week. We would like to discuss this concern with you and understand how we can support ${student.studentName}.\n\nYour attendance at an in-person meeting with the Head of Department is required. The HOD will contact you to arrange a suitable meeting time. Thank you for your cooperation and partnership.\n\nBest regards,\n${student.studentName}`;
      setParentMessageDraft(fallback);
      setWeeklyClassifications((current) => ({
        ...current,
        [student.studentId]: {
          classification: 'parent_concern',
          rationale: 'A threshold-based message is ready. Please review and edit it before contacting the parent.',
          parentContactProposal: fallback,
        },
      }));
      setClassificationProvider('Standard proposal');
    } finally {
      setClassifyingWeekly(false);
    }
  };

  const markParentMessageSent = async () => {
    if (!selectedParentStudent || !parentMessageDraft.trim()) return;
    setSavingParentFollowup(true);
    try {
      const { data, error } = await api.functions.invoke('latecomer-parent-followups', { body: { action: 'mark_sent', student_id: selectedParentStudent.studentId, message: parentMessageDraft.trim() } });
      if (error) throw error;
      const saved = data as ParentFollowup;
      setParentFollowups((current) => ({ ...current, [saved.student_id]: saved }));
      toast('Parent contact recorded for this student this week.', 'success');
      setSelectedParentStudent(null);
      await loadData();
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Unable to record parent contact.', 'error');
    } finally { setSavingParentFollowup(false); }
  };

  const markParentMeetingDone = async (followup: ParentFollowup) => {
    try {
      const { data, error } = await api.functions.invoke('latecomer-parent-followups', { body: { action: 'mark_meeting_done', followup_id: followup.id } });
      if (error) throw error;
      const saved = data as ParentFollowup;
      setParentFollowups((current) => ({ ...current, [saved.student_id]: saved }));
      toast('Parent meeting completion saved. Campus Admin has been notified.', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Unable to save parent meeting completion.', 'error');
    }
  };

  const clearFilters = () => {
    setSearch('');
    setDeptFilter('all');
    setFromDate('');
    setToDate('');
    setIdCardFilter('all');
  };

  const hasActiveFilters =
    search || deptFilter !== 'all' || fromDate || toDate || idCardFilter !== 'all';

  const pendingHodCards = records.filter(
    (record) => record.id_card_returned_at && !record.id_card_received_by_hod_at
  );

  if (loading) {
    return (
      <div className="flex min-h-60 items-center justify-center">
        <RefreshCw className="h-5 w-5 animate-spin text-slate-500" />
        <span className="ml-2 text-sm text-slate-500">
          Loading latecomer records...
        </span>
      </div>
    );
  }

  if (isHodReview && selectedParentStudent) {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <button
          type="button"
          onClick={() => setSelectedParentStudent(null)}
          className="inline-flex items-center gap-2 rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm font-medium text-violet-800 transition hover:bg-violet-50"
        >
          <ArrowLeft className="h-4 w-4" /> Back to repeated late arrivals
        </button>
        <section className="rounded-2xl border border-violet-200 bg-violet-50/60 p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">AI parent meeting proposal</p>
              <h1 className="mt-1 text-2xl font-semibold text-slate-900">{selectedParentStudent.studentName}</h1>
              <p className="mt-1 text-sm text-slate-600">{selectedParentStudent.departmentName} · Late to college {selectedParentStudent.count} times this week</p>
              {weeklyClassifications[selectedParentStudent.studentId]?.rationale && (
                <p className="mt-2 max-w-2xl text-sm text-slate-600">{weeklyClassifications[selectedParentStudent.studentId].rationale}</p>
              )}
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-violet-800 ring-1 ring-violet-200">
              <Sparkles className="h-3.5 w-3.5" /> {classifyingWeekly ? 'Generating…' : `${classificationProvider || 'AI'} proposal`}
            </span>
          </div>

          <div className="mt-5 rounded-xl border border-violet-100 bg-white p-4 sm:p-5">
            <label htmlFor="parent-message-draft" className="block text-sm font-semibold text-slate-800">Review and edit the message</label>
            <p className="mt-1 text-xs leading-5 text-slate-500">Copy the prepared message and contact the parent through your usual channel. Then mark it sent once; the follow-up is saved for this student and week to avoid repeat prompts.</p>
            {parentFollowups[selectedParentStudent.studentId] && <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">Parent contact already recorded on {formatDate(parentFollowups[selectedParentStudent.studentId].contacted_at)}. This student will not be prompted again this week.</p>}
            {classifyingWeekly && !parentMessageDraft ? (
              <div className="mt-4 flex items-center gap-2 py-5 text-sm text-violet-700">
                <RefreshCw className="h-4 w-4 animate-spin" /> Generating a respectful message…
              </div>
            ) : (
              <textarea
                id="parent-message-draft"
                rows={13}
                value={parentMessageDraft}
                onChange={(event) => setParentMessageDraft(event.target.value)}
                className="mt-3 w-full resize-y rounded-xl border border-slate-200 px-4 py-3 text-sm leading-6 text-slate-700 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                placeholder="The generated parent message will appear here. You can edit it before copying."
              />
            )}
          </div>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            {!parentFollowups[selectedParentStudent.studentId] && <button
              type="button"
              onClick={() => void handleGenerateParentMessage(selectedParentStudent)}
              disabled={classifyingWeekly}
              className="rounded-lg border border-violet-200 bg-white px-4 py-2 text-sm font-semibold text-violet-800 transition hover:bg-violet-50 disabled:opacity-50"
            >
              Regenerate message
            </button>}
            <button
              type="button"
              disabled={!parentMessageDraft.trim() || classifyingWeekly}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(parentMessageDraft);
                  toast('Edited message copied. Review it before contacting the parent.', 'success');
                } catch {
                  toast('Unable to copy the message in this browser.', 'error');
                }
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-800 disabled:opacity-50"
            >
              <Copy className="h-4 w-4" /> Copy message
            </button>
          </div>
          {!parentFollowups[selectedParentStudent.studentId] ? <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate-500">After contacting the parent, record the follow-up once for this week.</p><button type="button" disabled={savingParentFollowup || !parentMessageDraft.trim()} onClick={() => void markParentMessageSent()} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">{savingParentFollowup ? 'Saving…' : 'Mark parent message sent'}</button></div> : <p className="mt-3 text-right text-xs text-slate-500">Saved by {parentFollowups[selectedParentStudent.studentId].contacted_by_name || 'HOD'}; this weekly follow-up is complete.</p>}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            {isWeeklyReview ? (isHodReview ? 'Late Arrival Follow-up' : 'Recurring Latecomers') : 'Latecomer Management'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {isWeeklyReview
              ? isHodReview
                ? 'Review ID-card handovers from Security and the weekly repeated late-arrival list.'
                : 'Weekly view only. Students with more than three late arrivals are flagged for their department HOD to review.'
              : 'Record late arrivals and track ID-card collection and return.'}
          </p>
        </div>

        <div className="flex gap-2">
          {!isStudent && filteredRecords.length > 0 && (
            <button
              type="button"
              onClick={() => role === 'security' ? exportToExcel(filteredRecords, selectedEntryDate) : exportToCSV(filteredRecords)}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              {role === 'security' ? 'Download Excel' : 'Export CSV'}
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        </div>
      </div>

      {role === 'campus_admin' && <SectionSelector value={adminSection} onChange={setAdminSection} options={[
        { id: 'reports', label: 'Campus reports' }, { id: 'records', label: 'Daily records' }, { id: 'recurring', label: 'Recurring late arrivals' },
      ]} />}
      {role === 'campus_admin' && adminSection === 'reports' && (
        <section className="space-y-4 rounded-xl border border-violet-200 bg-violet-50/60 p-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div><h2 className="font-semibold text-violet-950">Campus late-arrival reports</h2><p className="mt-1 text-sm text-slate-600">All departments · review repeat arrivals and notify HODs.</p></div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-sm font-medium">Report period<select value={reportPeriod} onChange={e => setReportPeriod(e.target.value as 'week' | 'month')} className="mt-1 block rounded-lg border border-violet-200 bg-white px-3 py-2"><option value="week">Weekly</option><option value="month">Monthly</option></select></label>
              <label className="text-sm font-medium">Threshold<input type="number" min="1" max="20" value={threshold} onChange={e => setThreshold(Number(e.target.value))} className="mt-1 block w-24 rounded-lg border border-violet-200 bg-white px-3 py-2" /></label>
              <button disabled={savingThreshold} onClick={async () => { setSavingThreshold(true); try { const { error } = await api.functions.invoke('latecomer-admin-settings', { body: { action: 'save', weekly_threshold: threshold } }); if (error) throw error; toast('Late-arrival threshold saved.', 'success'); await loadData(); } catch (error) { toast(error instanceof Error ? error.message : 'Unable to save threshold.', 'error'); } finally { setSavingThreshold(false); } }} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white">Save threshold</button>
              <button disabled={notifyingHods} onClick={async () => { setNotifyingHods(true); const start = new Date(); start.setHours(0, 0, 0, 0); if (reportPeriod === 'week') start.setDate(start.getDate() - ((start.getDay() + 6) % 7)); else start.setDate(1); try { const { data, error } = await api.functions.invoke('notify-latecomer-hods', { body: { threshold, from: start.toISOString(), to: new Date().toISOString() } }); if (error) throw new Error(error.message || 'Unable to notify HODs.'); if (!data?.notificationsSent && data?.alreadyNotified) { toast('HODs have already been notified for the qualifying students in this period.', 'success'); return; } if (!data?.notificationsSent) { toast(data?.warning || 'No HOD notifications were sent for students crossing this threshold in the selected period.', 'error'); return; } toast(`Sent ${data.notificationsSent} HOD notification${data.notificationsSent === 1 ? '' : 's'} for ${data.studentsCrossingThreshold} student${data.studentsCrossingThreshold === 1 ? '' : 's'}.`, 'success'); } catch (error) { toast(error instanceof Error ? error.message : 'Unable to notify HODs.', 'error'); } finally { setNotifyingHods(false); } }} className="rounded-lg border border-violet-300 bg-white px-4 py-2 text-sm font-semibold text-violet-800 disabled:cursor-not-allowed disabled:opacity-60">{notifyingHods ? 'Notifying…' : 'Notify HODs'}</button>
            </div>
          </div>
          <ReportChart title="Daily late arrivals by department" rows={Array.from(new Set(records.map(r => r.department_id).filter(Boolean))).map(id => ({ label: id || 'Unassigned', value: records.filter(r => r.department_id === id).length }))}/>
          <div className="grid gap-3 sm:grid-cols-3"><StatCard label="Daily late-arrival records" value={records.length} icon={Clock} color="slate"/><StatCard label={`Students at threshold (${reportPeriod})`} value={repeatStudents.length} icon={Users} color="amber"/><StatCard label="Departments represented" value={new Set(records.map(r => r.department_id).filter(Boolean)).size} icon={CheckCircle2} color="green"/></div>
        </section>
      )}

      {isHodReview && (
        <nav aria-label="Late arrival submodules" className="grid gap-3 sm:grid-cols-2">
          {isHodReview && <button
            type="button"
            onClick={() => setHodSubmodule('id-card-handover')}
            aria-current={hodSubmodule === 'id-card-handover' ? 'page' : undefined}
            className={`rounded-xl border p-4 text-left transition ${hodSubmodule === 'id-card-handover' ? 'border-violet-300 bg-violet-100/80 ring-1 ring-violet-200' : 'border-slate-200 bg-white hover:border-violet-200 hover:bg-violet-50/50'}`}
          >
            <span className="flex items-center justify-between gap-3">
              <span className="font-semibold text-slate-900">ID Card Handover</span>
              <span className="rounded-full bg-violet-700 px-2.5 py-1 text-xs font-semibold text-white">{pendingHodCards.length} waiting</span>
            </span>
            <span className="mt-1 block text-sm text-slate-500">Confirm ID cards received from Security.</span>
          </button>}
          <button
            type="button"
            onClick={() => setHodSubmodule('repeat-latecomers')}
            aria-current={hodSubmodule === 'repeat-latecomers' ? 'page' : undefined}
            className={`rounded-xl border p-4 text-left transition ${hodSubmodule === 'repeat-latecomers' ? 'border-violet-300 bg-violet-100/80 ring-1 ring-violet-200' : 'border-slate-200 bg-white hover:border-violet-200 hover:bg-violet-50/50'}`}
          >
            <span className="flex items-center justify-between gap-3">
              <span className="font-semibold text-slate-900">Repeated Late Arrivals</span>
              <span className="rounded-full bg-violet-700 px-2.5 py-1 text-xs font-semibold text-white">{repeatStudents.length} students</span>
            </span>
            <span className="mt-1 block text-sm text-slate-500">Review more than three late-to-college arrivals this week.</span>
          </button>
        </nav>
      )}

      {/* Summary stats */}
      {!isStudent && (!isWeeklyReview || (role==='campus_admin' && adminSection === 'reports')) && (
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <StatCard
            label="Total late arrivals"
            value={summary.totalRecords}
            icon={Clock}
            color="slate"
          />
          <StatCard
            label="ID cards pending"
            value={summary.pendingIdCards}
            icon={CreditCard}
            color="amber"
          />
          <StatCard
            label="ID cards returned"
            value={summary.returnedIdCards}
            icon={CheckCircle2}
            color="green"
          />
          <StatCard
            label="Repeat latecomers"
            value={summary.repeatStudents}
            icon={Users}
            color="red"
          />
        </div>
      )}

      {canConfirmIdCards && (!isHodReview || hodSubmodule === 'id-card-handover') && (
        <section className="overflow-hidden rounded-xl border border-violet-200 bg-violet-50/50">
          <div className="border-b border-violet-100 px-5 py-4">
            <h2 className="font-semibold text-violet-950">ID Cards Received from Security</h2>
            <p className="mt-1 text-sm text-slate-600">Confirm receipt when Security hands over a collected student ID card.</p>
          </div>
          {records.filter((record) => record.id_card_returned_at).length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">No ID cards are waiting for handover.</p>
          ) : (
            <div className="divide-y divide-violet-100">
              {records.filter((record) => record.id_card_returned_at).map((record) => (
                <div key={record.id} className="flex flex-wrap items-center justify-between gap-3 bg-white/70 px-5 py-4">
                  <div>
                    <p className="font-medium text-slate-900">{record.student?.full_name ?? 'Student'}</p>
                    <p className="mt-0.5 text-sm text-slate-500">Handed over {formatDate(record.id_card_returned_at!)}{record.id_card_received_by_hod_at ? ` · Received ${formatDate(record.id_card_received_by_hod_at)}` : ''}</p>
                  </div>
                  {record.id_card_received_by_hod_at ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> Received</span>
                  ) : (
                    <button type="button" disabled={actionId === record.id} onClick={() => void handleCardAction(record.id, 'receive')} className="rounded-lg bg-violet-700 px-3 py-2 text-sm font-semibold text-white transition hover:bg-violet-800 disabled:opacity-50">
                      {actionId === record.id ? 'Saving…' : 'Confirm receipt'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Record form */}
      {canManage && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-slate-200 bg-white p-5"
        >
          <h2 className="text-base font-semibold text-slate-900">
            Record a late arrival
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {role === 'security' ? 'Select the student. The current date and entry time are recorded automatically.' : 'Select the student and optionally record the reason.'}
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {role === 'security' && <label className="text-sm font-medium text-slate-700">Calendar date<input type="date" value={selectedEntryDate} onChange={(event) => { setSelectedEntryDate(event.target.value); setFromDate(event.target.value); setToDate(event.target.value); }} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100" /></label>}
            <div className="relative text-sm font-medium text-slate-700">
              <label htmlFor="latecomer-student-search">Student</label>
              <div className="relative mt-1.5">
                <input
                  id="latecomer-student-search"
                  type="text"
                  role="combobox"
                  aria-autocomplete="list"
                  aria-expanded={showStudentOptions}
                  aria-controls="latecomer-student-options"
                  autoComplete="off"
                  value={studentSearch}
                  onFocus={() => setShowStudentOptions(true)}
                  onBlur={() => window.setTimeout(() => setShowStudentOptions(false), 120)}
                  onChange={(event) => {
                    setStudentSearch(event.target.value);
                    setSelectedStudent('');
                    setShowStudentOptions(true);
                  }}
                  placeholder="Search students by name or email"
                  required={!selectedStudent}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal outline-none placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                />
                {showStudentOptions && (
                  <div
                    id="latecomer-student-options"
                    role="listbox"
                    className="absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
                  >
                    {filteredStudents.length ? filteredStudents.map((student) => (
                      <button
                        key={student.id}
                        type="button"
                        role="option"
                        aria-selected={selectedStudent === student.id}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          setSelectedStudent(student.id);
                          setStudentSearch(student.full_name);
                          setShowStudentOptions(false);
                        }}
                        className="flex w-full flex-col px-3 py-2 text-left font-normal hover:bg-brand-50 focus:bg-brand-50 focus:outline-none"
                      >
                        <span className="text-slate-800">{student.full_name}</span>
                        <span className="text-xs text-slate-500">{student.register_number || 'Roll number unavailable'}{student.email ? ` · ${student.email}` : ''}</span>
                      </button>
                    )) : (
                      <p className="px-3 py-2 font-normal text-slate-500">
                        No matching active students found.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {role !== 'security' && <label className="text-sm font-medium text-slate-700">
              Reason
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason for late arrival"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              />
            </label>}

            {role !== 'security' && <label className="text-sm font-medium text-slate-700 md:col-span-2">
              Notes (optional)
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="Additional notes"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              />
            </label>}
          </div>

          <button
            type="submit"
            disabled={saving || !selectedStudent}
            className="mt-4 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Record late arrival'}
          </button>
        </form>
      )}

      {/* Records table */}
      {(!isWeeklyReview || (role==='campus_admin' && adminSection === 'records')) && <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold text-slate-900">Late arrival records</h2>
              <p className="mt-0.5 text-sm text-slate-500">
                {filteredRecords.length}{' '}
                {filteredRecords.length !== records.length
                  ? `of ${records.length} records`
                  : 'records'}
              </p>
            </div>

            <div className="flex gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search student or dept."
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-brand-500"
                />
              </div>

              {!isStudent && (
                <button
                  type="button"
                  onClick={() => setShowFilters((p) => !p)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                    hasActiveFilters
                      ? 'border-brand-300 bg-brand-50 text-brand-700'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Filter className="h-4 w-4" />
                  Filters
                  {showFilters ? (
                    <ChevronUp className="h-3 w-3" />
                  ) : (
                    <ChevronDown className="h-3 w-3" />
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Expanded filters */}
          {showFilters && !isStudent && (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 border-t border-slate-100 pt-4">
              {/* Department filter */}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Department
                </label>
                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="all">All Departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* From date */}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  From Date
                </label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              {/* To date */}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  To Date
                </label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              {/* ID card status */}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  ID Card Status
                </label>
                <select
                  value={idCardFilter}
                  onChange={(e) => setIdCardFilter(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="all">All Statuses</option>
                  <option value="not_collected">Not Collected</option>
                  <option value="collected">Collected (Pending Return)</option>
                  <option value="returned">Returned</option>
                </select>
              </div>

              {hasActiveFilters && (
                <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="text-xs text-brand-600 hover:underline"
                  >
                    Clear all filters
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {filteredRecords.length === 0 ? (
          <div className="p-10 text-center">
            <Clock className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-700">
              No latecomer records found
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {hasActiveFilters
                ? 'Try adjusting your filters.'
                : 'Records will appear here when late arrivals are registered.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Student / Roll number</th>
                  <th className="px-5 py-3 font-medium">Department</th>
                  <th className="px-5 py-3 font-medium">Arrival</th>
                  {role !== 'security' && <th className="px-5 py-3 font-medium">Reason</th>}
                  <th className="px-5 py-3 font-medium">ID Card</th>
                  {canManageCards && (
                    <th className="px-5 py-3 font-medium">Action</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRecords.map((record) => {
                  const collected = Boolean(record.id_card_collected_at);
                  const returned = Boolean(record.id_card_returned_at);

                  return (
                    <tr key={record.id} className="hover:bg-slate-50">
                      <td className="px-5 py-4 font-medium text-slate-900">
                        <span className="block">{record.student?.full_name ?? 'Student'}</span>
                        {record.student?.register_number && <span className="mt-1 block text-xs font-normal text-slate-500">{record.student.register_number}</span>}
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {record.department?.name ?? '—'}
                      </td>
                      <td className="px-5 py-4 text-slate-600 whitespace-nowrap">
                        {formatDate(record.arrival_at)}
                      </td>
                      {role !== 'security' && <td className="max-w-xs px-5 py-4 text-slate-600">{record.reason || '—'}</td>}
                      <td className="px-5 py-4">
                        {returned ? (
                          <div>
                            <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${record.id_card_received_by_hod_at ? 'bg-green-50 text-green-700' : 'bg-sky-50 text-sky-700'}`}>
                              {record.id_card_received_by_hod_at ? 'Received by department' : 'Handed to department'}
                            </span>
                            <p className="mt-1 text-xs text-slate-400">
                              {formatDateShort(record.id_card_returned_at!)}
                            </p>
                          </div>
                        ) : collected ? (
                          <div>
                            <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${record.id_card_received_by_hod_at ? 'bg-violet-50 text-violet-700' : 'bg-amber-50 text-amber-700'}`}>
                              {record.id_card_received_by_hod_at ? 'Received by HOD' : 'Collected'}
                            </span>
                            <p className="mt-1 text-xs text-slate-400">
                              {formatDateShort(record.id_card_collected_at!)}
                            </p>
                          </div>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                            Not collected
                          </span>
                        )}
                      </td>
                      {canManageCards && (
                        <td className="px-5 py-4">
                          {!collected ? (
                            <button
                              type="button"
                              disabled={actionId === record.id}
                              onClick={() =>
                                void handleCardAction(record.id, 'collect')
                              }
                              className="text-xs font-medium text-brand-700 hover:underline disabled:opacity-50"
                            >
                              Mark collected
                            </button>
                          ) : !returned ? (
                            <button
                              type="button"
                              disabled={actionId === record.id}
                              onClick={() =>
                                void handleCardAction(record.id, 'return')
                              }
                              className="text-xs font-medium text-green-700 hover:underline disabled:opacity-50"
                            >
                              Mark handed to department
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">
                              Completed
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>}

      {/* Repeat latecomers */}
      {canViewWeeklyRepeaters && (!isHodReview || hodSubmodule === 'repeat-latecomers') && (role !== 'campus_admin' || adminSection === 'recurring') && (
        <section className={`rounded-xl border p-5 ${isWeeklyReview ? 'border-violet-200 bg-violet-50/60' : 'border-slate-200 bg-white'}`}>
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Recurring late arrivals this week</h2>
              <p className="mt-1 text-sm text-slate-500">
                More than three recorded arrivals since Monday. The HOD can review and follow up with the parent or guardian.
              </p>
            </div>
            {isHodReview && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-violet-800 ring-1 ring-violet-200">
                <Sparkles className="h-3.5 w-3.5" />
                AI parent messages on demand
              </span>
            )}
            {repeatStudents.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const csv =
                    'Student Name,Department,Late Arrivals This Week\n' +
                    repeatStudents
                      .map(
                        (s) =>
                          `"${s.studentName}","${s.departmentName}",${s.count}`
                      )
                      .join('\n');
                  const blob = new Blob([csv], { type: 'text/csv' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `weekly-repeat-latecomers-${new Date().toISOString().slice(0, 10)}.csv`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export
              </button>
            )}
          </div>

          {repeatStudents.length === 0 ? (
            <p className="py-5 text-center text-sm text-slate-500">
              No students have more than three late arrivals this week.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-left text-sm">
                <thead className="text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 font-medium">#</th>
                    <th className="py-2 font-medium">Student</th>
                    <th className="py-2 font-medium">Department</th>
                    <th className="py-2 text-right font-medium">This week</th>
                    {isHodReview && <th className="py-2 pl-4 text-right font-medium">Parent follow-up</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {repeatStudents.map((student, index) => (
                    <tr key={student.studentId} className="align-top">
                      <td className="py-3 text-slate-400 text-xs">
                        {index + 1}
                      </td>
                      <td className="py-3 font-medium text-slate-800">
                        {student.studentName}
                      </td>
                      <td className="py-3 text-slate-600">
                        {student.departmentName}
                      </td>
                      <td className="py-3 text-right">
                        <span
                          className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${
                            student.count >= 5
                              ? 'bg-red-50 text-red-700'
                              : student.count >= 3
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {student.count}×
                        </span>
                      </td>
                      {isHodReview && (
                        <td className="py-3 pl-4 text-right">
                          <button
                            type="button"
                            onClick={() => void handleGenerateParentMessage(student)}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white transition ${parentFollowups[student.studentId] ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-violet-700 hover:bg-violet-800'}`}
                          >
                            {parentFollowups[student.studentId] ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}{parentFollowups[student.studentId] ? 'View sent message' : 'Prepare parent message'}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {isHodReview && hodSubmodule === 'repeat-latecomers' && Object.keys(parentFollowups).length > 0 && <section className="overflow-hidden rounded-xl border border-emerald-200 bg-white">
        <div className="border-b border-emerald-100 bg-emerald-50/70 px-5 py-4"><h2 className="font-semibold text-emerald-950">Parent contact follow-ups this week</h2><p className="mt-1 text-sm text-slate-600">Sent messages are removed from the active recurring list. Mark the parent meeting complete after it has taken place; Campus Admin will be notified.</p></div>
        <div className="divide-y divide-emerald-100">{Object.values(parentFollowups).sort((a, b) => b.contacted_at.localeCompare(a.contacted_at)).map((followup) => <article key={followup.id} className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5"><div className="min-w-0"><h3 className="font-semibold text-slate-900">{followup.student_name}</h3><p className="mt-1 text-sm text-slate-600">{followup.department_name || 'Your department'} · {followup.late_arrivals || '—'} late arrivals · Parent contacted {formatDate(followup.contacted_at)}</p>{followup.meeting_completed_at && <p className="mt-1 text-xs font-medium text-emerald-700">Parent meeting completed {formatDate(followup.meeting_completed_at)} · Campus Admin notified</p>}</div><div className="flex flex-wrap items-center gap-2"><button type="button" onClick={() => { setSelectedParentStudent({ studentId: followup.student_id, studentName: followup.student_name, departmentName: followup.department_name || 'Your department', count: followup.late_arrivals || 0 }); setParentMessageDraft(followup.message); setClassificationProvider('Saved parent follow-up'); }} className="rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50">View sent message</button>{followup.meeting_completed_at ? <span className="rounded-full bg-emerald-100 px-3 py-2 text-xs font-semibold text-emerald-800">Meeting completed</span> : <button type="button" onClick={() => void markParentMeetingDone(followup)} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800">Parent meeting held and done</button>}</div></article>)}</div>
      </section>}
    </div>
  );
}
