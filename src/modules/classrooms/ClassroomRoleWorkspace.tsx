import { useEffect, useMemo, useState } from 'react';
import { Download, DoorOpen, Wrench, CalendarClock, ClipboardList, Settings2 } from 'lucide-react';
import { toast } from '@/lib/toast';
import { SectionSelector } from '@/components/ui/SectionSelector';
import {
  createClassroomAllocation, createClassroomChangeRequest, createClassroomMaintenanceRequest,
  reviewClassroomChangeRequest, saveClassroomSettings, updateClassroomAllocation,
  updateClassroomMaintenanceRequest, type ClassroomWorkspace,
} from '@/lib/classrooms';
import type { Role } from '@/types';

const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const years = ['1st Year', '2nd Year', '3rd Year'];
const panel = 'rounded-xl border border-violet-200 bg-white p-5 shadow-sm';
const field = 'w-full rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100';

export function ClassroomRoleWorkspace({ role, workspace, onRefresh }: { role: Role; workspace: ClassroomWorkspace; onRefresh: () => void }) {
  const isAdmin = role === 'campus_admin' || role === 'super_admin';
  const isHod = role === 'hod';
  const isStaff = role === 'staff';
  const campusPermissions = workspace.campusAdminPermissions || {};
  const canManageAllocations = role === 'super_admin' || isHod || (role === 'campus_admin' && campusPermissions.manage_allocations !== false);
  const canReviewChanges = role === 'super_admin' || isHod || (role === 'campus_admin' && campusPermissions.review_requests !== false);
  const canManageMaintenance = role === 'super_admin' || isHod || (role === 'campus_admin' && campusPermissions.review_maintenance !== false);
  const canViewReports = role !== 'campus_admin' || campusPermissions.view_analytics !== false;
  const [tab, setTab] = useState<'schedule' | 'requests' | 'maintenance' | 'reports'>(isStaff ? 'schedule' : 'schedule');
  const [saving, setSaving] = useState(false);
  const [allocation, setAllocation] = useState({ classroom_id: '', department_id: '', academic_year: '1st Year', section: 'A', weekday: 'Monday', start_time: '09:00', end_time: '09:50', notes: '' });
  const [change, setChange] = useState({ request_type: 'temporary_change', classroom_id: '', requested_classroom_id: '', requested_date: '', weekday: 'Monday', start_time: '09:00', end_time: '09:50', reason: '' });
  const [maintenance, setMaintenance] = useState({ classroom_id: '', issue_type: 'Projector', priority: 'medium', description: '' });
  const [reviewComment, setReviewComment] = useState<Record<string, string>>({});
  const [settings, setSettings] = useState({ default_period_minutes: 50, conflict_policy: 'prevent' as 'prevent' | 'warn', campus_admin_permissions: { view_all: true, manage_inventory: true, manage_allocations: true, review_requests: true, review_maintenance: true, view_analytics: true } });

  useEffect(() => {
    const saved = workspace.settings?.settings;
    if (saved) setSettings({ default_period_minutes: saved.default_period_minutes || 50, conflict_policy: saved.conflict_policy || 'prevent', campus_admin_permissions: { view_all: true, manage_inventory: true, manage_allocations: true, review_requests: true, review_maintenance: true, view_analytics: true, ...(saved.campus_admin_permissions || {}) } });
  }, [workspace.settings]);

  const activeRooms = useMemo(() => workspace.classrooms.filter((room) => room.is_active), [workspace.classrooms]);
  const roomById = useMemo(() => new Map(workspace.classrooms.map((room) => [room.id, room])), [workspace.classrooms]);
  const openMaintenance = workspace.maintenanceRequests.filter((request) => !['resolved', 'closed'].includes(request.status));

  const run = async (action: () => Promise<unknown>, success: string) => {
    setSaving(true);
    try { await action(); toast(success, 'success'); onRefresh(); }
    catch (error) { toast(error instanceof Error ? error.message : 'Unable to save classroom update.', 'error'); }
    finally { setSaving(false); }
  };
  const exportReport = () => {
    const rows = [['Room code', 'Room', 'Building', 'Floor', 'Capacity', 'Availability', 'Department allocations']];
    workspace.classrooms.forEach((room) => rows.push([room.room_code, room.name, room.building, String(room.floor), String(room.capacity), room.availability_status, String(workspace.analytics.roomUsage[room.id] || 0)]));
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); const link = document.createElement('a'); link.href = url; link.download = 'classroom-usage-report.csv'; link.click(); URL.revokeObjectURL(url);
  };

  return <section className="space-y-5">
    <SectionSelector value={tab} onChange={setTab} options={
      ([['schedule', 'Allocations & schedules'], ['requests', 'Change requests'], ['maintenance', 'Maintenance'], ...(canViewReports ? [['reports', 'Utilization & reports'] as const] : [])] as const).map(([id, label]) => ({ id, label }))
    } />

    {tab === 'schedule' && <div className="space-y-4">
      {canViewReports && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Active classrooms" value={workspace.analytics.activeClassrooms} /><Metric label="Available now" value={workspace.analytics.availableClassrooms} /><Metric label="Allocated classrooms" value={workspace.analytics.allocatedClassrooms} /><Metric label="Schedule entries" value={workspace.analytics.allocationCount} />
      </div>}
      {canManageAllocations && <form className={`${panel} space-y-3`} onSubmit={(event) => { event.preventDefault(); void run(async () => { await createClassroomAllocation(allocation); setAllocation((previous) => ({ ...previous, notes: '' })); }, 'Classroom allocation saved.'); }}>
        <div><h2 className="font-semibold text-slate-900">Allocate a classroom</h2><p className="mt-1 text-sm text-slate-500">Conflicting room schedules are blocked automatically.</p></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select required className={field} value={allocation.classroom_id} onChange={(e) => setAllocation({ ...allocation, classroom_id: e.target.value })}><option value="">Select classroom</option>{activeRooms.map((room) => <option key={room.id} value={room.id}>{room.room_code} · {room.name}</option>)}</select>
          {isAdmin && <select required className={field} value={allocation.department_id} onChange={(e) => setAllocation({ ...allocation, department_id: e.target.value })}><option value="">Select department</option>{workspace.departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select>}
          <select className={field} value={allocation.academic_year} onChange={(e) => setAllocation({ ...allocation, academic_year: e.target.value })}>{years.map((year) => <option key={year}>{year}</option>)}</select>
          <input required className={field} aria-label="Section" placeholder="Section" value={allocation.section} onChange={(e) => setAllocation({ ...allocation, section: e.target.value })} />
          <select className={field} value={allocation.weekday} onChange={(e) => setAllocation({ ...allocation, weekday: e.target.value })}>{weekdays.map((day) => <option key={day}>{day}</option>)}</select>
          <label className="text-xs text-slate-500">From<input required type="time" className={field} value={allocation.start_time} onChange={(e) => setAllocation({ ...allocation, start_time: e.target.value })} /></label>
          <label className="text-xs text-slate-500">Until<input required type="time" className={field} value={allocation.end_time} onChange={(e) => setAllocation({ ...allocation, end_time: e.target.value })} /></label>
          <button disabled={saving} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'Saving…' : 'Save allocation'}</button>
        </div>
      </form>}
      <div className={panel}><h2 className="mb-3 flex items-center gap-2 font-semibold text-slate-900"><CalendarClock size={18} className="text-violet-700" />Classroom schedule</h2>
        {workspace.allocations.length ? <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="bg-violet-50 text-xs uppercase text-slate-500"><tr>{(isAdmin ? ['Room', 'Department', 'Year / section', 'Day', 'Time', ''] : ['Room', 'Year / section', 'Day', 'Time', 'Status', '']).map((head) => <th className="px-3 py-3" key={head}>{head}</th>)}</tr></thead><tbody>{workspace.allocations.map((item) => <tr key={item.id} className="border-t border-slate-100"><td className="px-3 py-3 font-medium">{roomById.get(item.classroom_id)?.room_code || item.classroom_id}</td>{isAdmin && <td className="px-3 py-3">{item.department_name}</td>}<td className="px-3 py-3">{item.academic_year} · {item.section}</td><td className="px-3 py-3">{item.weekday}</td><td className="px-3 py-3">{item.start_time}–{item.end_time}</td>{!isAdmin && <td className="px-3 py-3"><span className="rounded-full bg-emerald-50 px-2 py-1 text-xs text-emerald-700">{item.status}</span></td>}<td className="px-3 py-3 text-right">{(isHod || isAdmin) && item.status === 'active' && <button disabled={saving} onClick={() => void run(() => updateClassroomAllocation(item.id, 'cancelled'), 'Classroom allocation cancelled.')} className="text-xs font-semibold text-rose-700">Remove</button>}</td></tr>)}</tbody></table></div> : <Empty>No classroom schedules have been assigned yet.</Empty>}
      </div>
    </div>}

    {tab === 'requests' && <div className="space-y-4">
      {(isStaff || isHod) && <form className={`${panel} space-y-3`} onSubmit={(event) => { event.preventDefault(); void run(async () => { await createClassroomChangeRequest(change); setChange({ ...change, reason: '' }); }, 'Classroom request submitted.'); }}>
        <div><h2 className="font-semibold text-slate-900">Request a classroom change</h2><p className="mt-1 text-sm text-slate-500">Staff requests go to your HOD. HOD requests for extra rooms go to Campus Admin.</p></div>
        {(isHod || isStaff) && <select className={field} value={change.request_type} onChange={(e) => setChange({ ...change, request_type: e.target.value })}><option value="temporary_change">Temporary classroom change</option>{isHod && <option value="additional_classroom">Request an additional classroom</option>}<option value="scheduling_conflict">Report a scheduling conflict</option></select>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select required={change.request_type !== 'additional_classroom'} className={field} value={change.classroom_id} onChange={(e) => setChange({ ...change, classroom_id: e.target.value })}><option value="">Affected classroom</option>{workspace.classrooms.map((room) => <option key={room.id} value={room.id}>{room.room_code} · {room.name}</option>)}</select>
          <select required={change.request_type === 'temporary_change'} className={field} value={change.requested_classroom_id} onChange={(e) => setChange({ ...change, requested_classroom_id: e.target.value })}><option value="">Requested replacement classroom</option>{activeRooms.map((room) => <option key={room.id} value={room.id}>{room.room_code} · {room.name}</option>)}</select>
          <input required={change.request_type !== 'additional_classroom'} className={field} type="date" value={change.requested_date} onChange={(e) => setChange({ ...change, requested_date: e.target.value })} />
          <select className={field} value={change.weekday} onChange={(e) => setChange({ ...change, weekday: e.target.value })}>{weekdays.map((day) => <option key={day}>{day}</option>)}</select>
          <label className="text-xs text-slate-500">From<input required={change.request_type !== 'additional_classroom'} className={field} type="time" value={change.start_time} onChange={(e) => setChange({ ...change, start_time: e.target.value })} /></label>
          <label className="text-xs text-slate-500">Until<input required={change.request_type !== 'additional_classroom'} className={field} type="time" value={change.end_time} onChange={(e) => setChange({ ...change, end_time: e.target.value })} /></label>
          <input required minLength={5} className={`${field} lg:col-span-2`} placeholder="Reason or conflict details" value={change.reason} onChange={(e) => setChange({ ...change, reason: e.target.value })} />
        </div><button disabled={saving} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white">Submit request</button>
      </form>}
      <div className={panel}><h2 className="mb-3 flex items-center gap-2 font-semibold"><ClipboardList size={18} className="text-violet-700" />Classroom change requests</h2>
        {workspace.changeRequests.length ? <div className="space-y-2">{workspace.changeRequests.map((request) => <article key={request.id} className="flex flex-col gap-3 rounded-lg border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold text-slate-900">{request.request_type.replaceAll('_', ' ')} · {request.requester_name}</p><p className="mt-1 text-sm text-slate-600">{request.reason}</p><p className="mt-1 text-xs text-slate-500">{request.requested_date || request.weekday || 'Schedule request'} {request.start_time && `· ${request.start_time}–${request.end_time}`} · <span className="capitalize">{request.status}</span>{request.review_comment && ` · ${request.review_comment}`}</p></div>{canReviewChanges && request.status === 'pending' && <div className="flex flex-wrap gap-2"><input className={`${field} min-w-36`} placeholder="Rejection reason" value={reviewComment[request.id] || ''} onChange={(e) => setReviewComment({ ...reviewComment, [request.id]: e.target.value })} /><button disabled={saving} onClick={() => void run(() => reviewClassroomChangeRequest(request.id, 'approved'), 'Request approved.')} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white">Approve</button><button disabled={saving || !(reviewComment[request.id] || '').trim()} onClick={() => void run(() => reviewClassroomChangeRequest(request.id, 'rejected', reviewComment[request.id]), 'Request rejected.')} className="rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700">Reject</button></div>}</article>)}</div> : <Empty>No classroom requests yet.</Empty>}
      </div>
    </div>}

    {tab === 'maintenance' && <div className="space-y-4">
      {(isStaff || isHod || isAdmin) && <form className={`${panel} space-y-3`} onSubmit={(event) => { event.preventDefault(); void run(async () => { await createClassroomMaintenanceRequest(maintenance); setMaintenance({ ...maintenance, description: '' }); }, 'Maintenance issue reported.'); }}>
        <div><h2 className="font-semibold text-slate-900">Report a classroom issue</h2><p className="mt-1 text-sm text-slate-500">Report damaged equipment, projectors, fans, lights or other issues.</p></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><select required className={field} value={maintenance.classroom_id} onChange={(e) => setMaintenance({ ...maintenance, classroom_id: e.target.value })}><option value="">Select classroom</option>{workspace.classrooms.map((room) => <option key={room.id} value={room.id}>{room.room_code} · {room.name}</option>)}</select><select className={field} value={maintenance.issue_type} onChange={(e) => setMaintenance({ ...maintenance, issue_type: e.target.value })}>{['Projector', 'Fan', 'Light', 'Smart board', 'Furniture', 'Electrical', 'Other'].map((issue) => <option key={issue}>{issue}</option>)}</select><select className={field} value={maintenance.priority} onChange={(e) => setMaintenance({ ...maintenance, priority: e.target.value })}><option value="low">Low priority</option><option value="medium">Medium priority</option><option value="high">High priority</option><option value="urgent">Urgent</option></select><input required minLength={5} className={field} placeholder="Describe the issue" value={maintenance.description} onChange={(e) => setMaintenance({ ...maintenance, description: e.target.value })} /></div><button disabled={saving} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white">Submit maintenance request</button>
      </form>}
      <div className={panel}><h2 className="mb-3 flex items-center gap-2 font-semibold"><Wrench size={18} className="text-violet-700" />Maintenance requests</h2>
        {workspace.maintenanceRequests.length ? <div className="space-y-2">{workspace.maintenanceRequests.map((request) => <article key={request.id} className="flex flex-col gap-3 rounded-lg border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold">{request.room_code} · {request.issue_type}<span className="ml-2 rounded-full bg-amber-50 px-2 py-1 text-xs capitalize text-amber-800">{request.priority}</span></p><p className="mt-1 text-sm text-slate-600">{request.description}</p><p className="mt-1 text-xs text-slate-500">Reported by {request.reporter_name} · <span className="capitalize">{request.status.replaceAll('_', ' ')}</span>{request.resolution_note && ` · ${request.resolution_note}`}</p></div>{canManageMaintenance && !['resolved', 'closed'].includes(request.status) && <div className="flex gap-2"><button disabled={saving} onClick={() => void run(() => updateClassroomMaintenanceRequest(request.id, 'in_progress'), 'Maintenance marked in progress.')} className="rounded-lg border border-violet-200 px-3 py-2 text-xs font-semibold text-violet-800">In progress</button><button disabled={saving} onClick={() => { const note = window.prompt('Add a brief resolution note'); if (note?.trim()) void run(() => updateClassroomMaintenanceRequest(request.id, 'resolved', note), 'Maintenance marked resolved.'); }} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white">Resolve</button></div>}</article>)}</div> : <Empty>No maintenance requests have been reported.</Empty>}
      </div>
    </div>}

    {tab === 'reports' && <div className="space-y-4">
      <div className={`${panel} flex flex-wrap items-center justify-between gap-3`}><div><h2 className="font-semibold text-slate-900">Classroom utilization</h2><p className="mt-1 text-sm text-slate-500">Usage is based on active scheduled allocations.</p></div><button onClick={exportReport} className="inline-flex items-center gap-2 rounded-lg border border-violet-200 px-4 py-2 text-sm font-semibold text-violet-800"><Download size={16} />Export usage report</button></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Metric label="Classrooms in platform" value={workspace.analytics.totalClassrooms} /><Metric label="Unallocated rooms" value={workspace.analytics.unallocatedClassrooms} /><Metric label="Open maintenance" value={openMaintenance.length} /><Metric label="Schedule conflicts" value={workspace.changeRequests.filter((request) => request.request_type === 'scheduling_conflict').length} /></div>
      {role === 'super_admin' && <div className={panel}><h2 className="flex items-center gap-2 font-semibold"><Settings2 size={18} className="text-violet-700" />System classroom policy and Campus Admin permissions</h2><form className="mt-3 space-y-4" onSubmit={(event) => { event.preventDefault(); void run(() => saveClassroomSettings(settings), 'Classroom settings saved.'); }}><div className="flex flex-wrap items-end gap-3"><label className="text-sm text-slate-600">Default period length (minutes)<input type="number" min="30" max="180" step="5" className={`${field} mt-1 w-52`} value={settings.default_period_minutes} onChange={(e) => setSettings({ ...settings, default_period_minutes: Number(e.target.value) })} /></label><label className="text-sm text-slate-600">Conflict policy<select className={`${field} mt-1 w-52`} value={settings.conflict_policy} onChange={(e) => setSettings({ ...settings, conflict_policy: e.target.value as 'prevent' | 'warn' })}><option value="prevent">Prevent overlapping allocations</option><option value="warn">Warn and require manual resolution</option></select></label></div><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{([['view_all', 'View all classrooms'], ['manage_inventory', 'Add, edit and deactivate classrooms'], ['manage_allocations', 'Manage schedules and allocations'], ['review_requests', 'Review classroom change requests'], ['review_maintenance', 'Manage maintenance requests'], ['view_analytics', 'View utilization reports']] as const).map(([key, label]) => <label key={key} className="flex items-center gap-2 rounded-lg border border-violet-100 bg-violet-50/50 p-3 text-sm text-slate-700"><input type="checkbox" checked={settings.campus_admin_permissions[key]} onChange={(e) => setSettings({ ...settings, campus_admin_permissions: { ...settings.campus_admin_permissions, [key]: e.target.checked } })} className="accent-violet-700" />{label}</label>)}</div><button disabled={saving} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white">Save policy</button></form></div>}
      {role === 'super_admin' && <div className={panel}><h2 className="mb-3 font-semibold">Recent classroom activity</h2>{workspace.auditLogs.length ? <div className="divide-y divide-slate-100">{workspace.auditLogs.map((log) => <p key={log.id} className="py-2 text-sm"><span className="font-medium">{log.actor_name}</span> · {log.summary}<span className="ml-2 text-xs text-slate-400">{new Date(log.created_at).toLocaleString()}</span></p>)}</div> : <Empty>No classroom activity has been recorded yet.</Empty>}</div>}
      {!isAdmin && <div className={panel}><h2 className="mb-3 font-semibold">Department classroom utilization</h2>{workspace.allocations.length ? <div className="space-y-2">{workspace.allocations.map((item) => <p key={item.id} className="flex justify-between rounded-lg bg-violet-50 px-3 py-2 text-sm"><span>{roomById.get(item.classroom_id)?.room_code} · {item.academic_year} {item.section} · {item.weekday}</span><span>{item.start_time}–{item.end_time}</span></p>)}</div> : <Empty>No classroom usage has been scheduled for your department.</Empty>}</div>}
    </div>}
  </section>;
}

function Metric({ label, value }: { label: string; value: number }) { return <div className="rounded-xl border border-violet-100 bg-violet-50/60 p-4"><p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-2xl font-semibold text-violet-950">{value}</p></div>; }
function Empty({ children }: { children: React.ReactNode }) { return <p className="rounded-lg bg-slate-50 px-4 py-5 text-center text-sm text-slate-500">{children}</p>; }
