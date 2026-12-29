import { useEffect, useState, type ReactNode } from 'react';
import {
  Activity, ArrowUpRight, Bell, BookOpen, Building2, CalendarCheck, CalendarDays, CalendarRange,
  CheckCheck, ChevronRight, ClipboardCheck, DoorOpen, FileText, GraduationCap, HeartPulse, Inbox,
  Landmark, Megaphone, MessagesSquare, NotebookPen, QrCode, RefreshCw, Repeat2, UserCog, Users,
  UsersRound, type LucideIcon,
} from 'lucide-react';
import { Loader } from '@/components/ui/Loader';
import { Modal } from '@/components/ui/Modal';
import { api } from '@/lib/api';
import type { User } from '@/types';
import type { PageId } from '@/nav';
import './Today.css';

type ClassSlot = {
  _id: string; course: string; venue?: string; academic_year?: string; section?: string;
  period_start?: number; period_end?: number; start_time?: string; end_time?: string;
  created_by_name?: string; cover?: string; covering?: boolean;
};
type Notification = { _id: string; title?: string; message?: string; is_read: boolean; created_at: string };
type Overview = {
  date: string; time: string; dayOrder: number;
  halls: number; visits: number; openComplaints: number;
  complaints: { _id: string; code: string; title: string; status: string }[];
  notices: { _id: string; title: string; author_name: string; audience: string; published_at: string; created_at: string }[];
  notifications: Notification[];
};
type Faculty = Overview & {
  classes: ClassSlot[]; taskCount: number; studentLeaves: number; staffLeaves: number; substitutePending: number; medical: number; passes: number;
  tasks: { _id: string; title: string; course: string; due_at: string }[];
  substitutions: { _id: string; subject: string; absence_date: string; period: string; status: string }[];
};
type Campus = Overview & {
  canViewEvents: boolean; proposals: number | null; rooms: number | null; library: number; leaves: number;
  agenda: { id: string; title: string; day: string; time: string; venue?: string; type: 'events' | 'hall-booking' }[];
} & ({ students: number; staff: number; departments: number; scholarships: number } | { coverPending: number; covered: number; medicalReviews: number });
type Navigate = (page: PageId) => void;
type Action = [label: string, page: PageId, icon: LucideIcon];
type Metric = [label: string, count: number, icon: LucideIcon, action: () => void];
type QueueItem = [label: string, count: number, icon: LucideIcon, page: PageId, info?: string];

function dateLabel(day: string, long = false) {
  if (!day || !Number.isFinite(Date.parse(day))) return '';
  return new Date(day).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata', day: 'numeric', month: long ? 'long' : 'short',
    ...(long && { weekday: 'long', year: 'numeric' }),
  });
}

function Panel({ title, icon: Icon, children, action, id }: {
  title: string; icon: LucideIcon; children: ReactNode; action?: ReactNode; id?: string;
}) {
  return <section className="today-panel" id={id}>
    <div className="today-heading">
      <h2><Icon size={18} />{title}</h2>{action}
    </div>
    {children}
  </section>;
}

function Empty({ children, icon: Icon = Inbox }: { children: ReactNode; icon?: LucideIcon }) {
  return <div className="today-empty"><Icon strokeWidth={1.5} size={25} />{children}</div>;
}

function Line({ title, detail, onClick, children, tag }: {
  title: string; detail: string; onClick: () => void; children?: ReactNode; tag?: ReactNode;
}) {
  return <button className="today-line" onClick={onClick}>
    {children}
    <span className="min-w-0 flex-1"><strong>{title}</strong>{detail && <small>{detail}</small>}</span>
    {tag || <ChevronRight size={15} className="text-slate-400" />}
  </button>;
}

function Status({ value }: { value: string }) {
  const tone = /resolved|accepted|approved/i.test(value) ? 'green' : /rejected/i.test(value) ? 'rose' : 'gold';
  return <span className={`today-badge ${tone}`}>{value}</span>;
}

function Timetable({ data, hod, change, navigate }: {
  data: Faculty; hod: boolean; change: (order: number) => void; navigate: Navigate;
}) {
  return <Panel title={hod ? 'Department timetable' : 'My timetable'} id="schedule" icon={CalendarRange}
    action={<select aria-label="Timetable day order" className="today-select" value={data.dayOrder}
      onChange={event => change(Number(event.target.value))}>
      <option value={0}>Weekday only</option>
      {[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>Day order {n}</option>)}
    </select>}>
    {data.classes.length ? <div className="today-agenda">
      {data.classes.map(slot => {
        const period = slot.period_start === slot.period_end || !slot.period_end
          ? slot.period_start : `${slot.period_start}–${slot.period_end}`;
        const detail = [slot.academic_year, slot.section, slot.venue, hod && slot.created_by_name,
          slot.cover && `Covered by ${slot.cover}`, slot.covering && 'Substitute class'].filter(Boolean).join(' · ');
        return <Line key={slot._id} title={slot.course} detail={detail} onClick={() => navigate('academic-hub')}>
          <span className="today-period">{period ? `P${period}` : slot.start_time}
            <small>{period ? 'Period' : slot.end_time}</small>
          </span>
        </Line>;
      })}
    </div> : <Empty icon={CalendarDays}>No classes scheduled for this selection.</Empty>}
    <div className="today-foot">Day order defaults to the weekday. Adjust for timetable changes.</div>
  </Panel>;
}

function Agenda({ data, navigate }: { data: Campus; navigate: Navigate }) {
  return <Panel title={data.canViewEvents ? "Events & hall bookings" : "Hall bookings"} icon={CalendarRange} id="schedule"
    action={data.canViewEvents && <button className="today-link" onClick={() => navigate('events')}>Events <ArrowUpRight size={15} /></button>}>
    {data.agenda.length ? <div className="today-agenda">{data.agenda.map(entry =>
      <Line key={entry.type + entry.id} title={entry.title || 'Hall booking'}
        detail={[entry.time, entry.venue, entry.type === 'events' ? 'Event' : 'Hall booking'].filter(Boolean).join(' · ')}
        onClick={() => navigate(entry.type)}>
        <span className="today-period">{entry.day.slice(-2)}<small>{dateLabel(entry.day).split(' ')[1]}</small></span>
      </Line>)}</div> : <Empty icon={CalendarCheck}>No upcoming events or approved bookings.</Empty>}
  </Panel>;
}

function jump(id: string) {
  document.getElementById(id)?.scrollIntoView({ block: 'start' });
}

export function Today({ user, onNavigate }: { user: User; onNavigate: Navigate }) {
  const [data, setData] = useState<Faculty | Campus>();
  const [override, setOverride] = useState<{ date: string; order: number }>();
  const order = data && override?.date === data.date ? override.order : undefined;
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  const [notification, setNotification] = useState<Notification>();
  const reload = () => setRefresh(v => v + 1);
  useEffect(() => {
    const controller = new AbortController();
    async function update() {
      setBusy(true);
      try {
        const next = await api.today(order, controller.signal);
        if (!controller.signal.aborted) {
          setData(next);
          setError(false);
        }
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    void update();
    const timer = setInterval(() => { if (!document.hidden) reload(); }, 120000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [order, refresh, user.id]);

  const hod = user.role === 'hod';
  const superAdmin = user.role === 'super_admin';
  const admin = superAdmin || user.role === 'campus_admin';
  const actions: Action[] = admin
    ? [['Admin tools', superAdmin ? 'super-admin' : 'campus-admin', UserCog], ['Meetings', 'meeting-announcements', MessagesSquare]]
    : [['Academics', 'academic-hub', BookOpen], ['Visitor approvals', 'visitor-approvals', UsersRound]];
  if (superAdmin) actions.splice(1, 0, ['Users', 'user-management', Users]);
  const shortcuts = <div className="today-actions">{actions.map(([label, page, Icon]) =>
    <button key={page} onClick={() => onNavigate(page)}><Icon size={15}/>{label}</button>)}</div>;
  if (!data) return error
    ? <div role="alert" className="today-error">Couldn’t update Today. <button onClick={reload}>Try again</button>{shortcuts}</div>
    : <div className="grid min-h-[55vh] place-items-center"><Loader /></div>;

  const faculty = 'classes' in data;
  const hour = Number(data.time.slice(0, 2));
  const names = user.name.trim().split(/\s+/);
  const greetingName = /^(dr|prof|ms|mrs|mr)\.?$/i.test(names[0]) ? names.slice(0, 2).join(' ') : names[0];
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const complaintsPage = admin ? 'admin-complaints' : 'staff-complaints';
  const queue: QueueItem[] = [
    [faculty ? 'Student leave' : 'Leave requests', faculty ? data.studentLeaves : data.leaves,
      CalendarDays, 'leaves', admin ? 'Awaiting faculty review' : undefined],
    ['Hall bookings', data.halls, Landmark, 'hall-booking', !admin ? 'My requests with admin' : undefined],
    ['Visitor approvals', data.visits, UsersRound, 'visitor-approvals'],
  ];
  if (faculty) {
    if (hod) queue.splice(1, 0, ['Staff leave', data.staffLeaves, Users, 'leaves']);
    if (data.substitutePending) queue.push(['Substitutions', data.substitutePending, Repeat2, 'substitutes', hod ? 'Awaiting staff response' : undefined]);
    queue.push(['Gate passes', data.passes, QrCode, 'gate-pass', hod ? undefined : 'Awaiting HOD review']);
    if (!hod) queue.push(['Medical requests', data.medical, HeartPulse, 'apollo-shine']);
  } else {
    if (data.library) queue.push([superAdmin ? 'Library donations' : 'Library announcements', data.library, BookOpen, 'library']);
    if ('medicalReviews' in data && data.medicalReviews) queue.push(['Medical announcements', data.medicalReviews, HeartPulse, 'apollo-shine']);
    if ('scholarships' in data && data.scholarships) queue.push(['Scholarships', data.scholarships, GraduationCap, 'scholarships']);
    if (data.proposals !== null) queue.push(['Event proposals', data.proposals, CalendarCheck, 'events']);
    if (data.rooms !== null) queue.push(['Classroom requests', data.rooms, DoorOpen, 'classrooms']);
  }
  const approvals = queue.reduce((total, [, value, , , info]) => info ? total : total + value, 0);
  const pending: Metric = ['To review', approvals, ClipboardCheck, () => jump('requests')];
  const open: Metric = ['Open complaints', data.openComplaints, MessagesSquare, () => onNavigate(complaintsPage)];
  const metrics: Metric[] = faculty
    ? [['Classes today', data.classes.length, BookOpen, () => jump('schedule')], pending,
      ['Assignments due', data.taskCount, NotebookPen, () => jump('assignments')], open]
    : 'students' in data
      ? [['Active students', data.students, GraduationCap, () => onNavigate('user-management')],
        ['Staff & HODs', data.staff, Users, () => onNavigate('user-management')],
        ['Departments', data.departments, Building2, () => onNavigate('user-management')], pending]
      : [pending, open, ['Pending leaves', data.leaves, CalendarDays, () => onNavigate('leaves')],
        ['Substitutes needed', data.coverPending, Repeat2, () => jump('coverage')]];
  const link = (page: PageId) => <button className="today-link" onClick={() => onNavigate(page)}>View all <ArrowUpRight size={14} /></button>;

  return <div className="today">
    <section className="today-hero">
      <div className="today-date"><CalendarDays size={15} />{dateLabel(data.date, true)}</div>
      <h1>{greeting}, {greetingName}!</h1>
      {shortcuts}
    </section>
    {error && <div role="alert" className="today-error">Showing the last available update. <button onClick={reload}>Retry</button></div>}
    <div className="today-overview">
      <h2>{admin ? 'Campus overview' : hod ? 'Department overview' : 'My overview'}</h2>
      <div className="today-sync">
        {admin && !error && <span title="The API and database responded to the latest refresh"><Activity size={14} /> API &amp; database online</span>}
        <button onClick={reload} disabled={busy} aria-label="Refresh dashboard" title="Refresh dashboard">
          {data.time} IST <RefreshCw size={14} className={busy ? 'animate-spin' : ''} />
        </button>
      </div>
    </div>
    <div className="today-metrics">
      {metrics.map(([label, value, Icon, action]) => <button key={label} onClick={action}>
        <span className="today-icon"><Icon size={21} strokeWidth={1.9} /></span>
        <span><b>{value.toLocaleString('en-IN')}</b>{label}</span>
      </button>)}
    </div>
    <div className="today-grid">
      {faculty ? <Timetable data={data} hod={hod} navigate={onNavigate} change={value => setOverride({ date: data.date, order: value })} /> : <Agenda data={data} navigate={onNavigate} />}
      <Panel title="Pending requests" icon={ClipboardCheck} id="requests">
        {queue.map(([label, value, Icon, page, info]) =>
          <Line key={label} title={label} detail={info || ''} onClick={() => onNavigate(page)}
            tag={<><span className={value ? 'today-count' : 'today-count zero'}>{value}</span><ChevronRight size={14} className="text-slate-400" /></>}>
            <Icon size={17} className="text-brand-600" />
          </Line>)}
      </Panel>
      {faculty && <Panel title="Upcoming assignments" id="assignments" icon={NotebookPen} action={link('academic-hub')}>
        {data.tasks.length ? data.tasks.map(task => <Line key={task._id} title={task.title} detail={task.course}
          tag={<span className="today-badge gold">Due {dateLabel(task.due_at)}</span>} onClick={() => onNavigate('academic-hub')} />)
          : <Empty icon={CheckCheck}>No upcoming assignment deadlines.</Empty>}
      </Panel>}
      {faculty && <Panel title="Staff substitutions" icon={Repeat2} action={link('substitutes')}>
        {data.substitutions.length ? data.substitutions.map(sub => <Line key={sub._id} title={sub.subject}
          detail={`${dateLabel(sub.absence_date)} · Period ${sub.period}`} tag={<Status value={sub.status}/>} onClick={() => onNavigate('substitutes')} />)
          : <Empty icon={Repeat2}>No substitution updates.</Empty>}
      </Panel>}
      <Panel title="Recent complaints" icon={MessagesSquare} action={link(complaintsPage)}>
        {data.complaints.length ? data.complaints.map(item => <Line key={item._id} title={item.title} detail={item.code}
          tag={<Status value={item.status}/>} onClick={() => onNavigate(complaintsPage)} />)
          : <Empty icon={CheckCheck}>No complaints to display.</Empty>}
      </Panel>
      {'coverPending' in data && <Panel title="Staff substitutions" icon={Repeat2} id="coverage">
        <div className="today-summary"><b>{data.covered}</b>Classes covered today</div>
        <div className="today-summary"><b>{data.coverPending}</b>Upcoming classes awaiting a substitute</div>
      </Panel>}
      <Panel title="Announcements" icon={Megaphone} action={link('official-information')}>
        {data.notices.length ? data.notices.map(note => <Line key={note._id} title={note.title}
          detail={[note.audience?.startsWith('department') ? 'Department' : 'Campus', note.author_name, dateLabel(note.published_at || note.created_at)].filter(Boolean).join(' · ')}
          onClick={() => onNavigate('official-information')} />)
          : <Empty icon={FileText}>No recent announcements.</Empty>}
      </Panel>
      {user.notificationPreferences?.in_app_enabled !== false && <Panel title="Notifications" icon={Bell}>
        {data.notifications.length ? data.notifications.map(item => <Line key={item._id} title={item.title || 'Campus update'}
          detail={item.message || dateLabel(item.created_at)} onClick={() => setNotification(item)}>
          <span className={item.is_read ? 'today-dot read' : 'today-dot'} />
        </Line>) : <Empty icon={Bell}>No new notifications.</Empty>}
      </Panel>}
    </div>
    <Modal open={!!notification} title={notification?.title || 'Campus update'}
      subtitle={dateLabel(notification?.created_at || '', true)} onClose={() => setNotification(undefined)}>
      <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{notification?.message}</p>
    </Modal>
  </div>;
}
