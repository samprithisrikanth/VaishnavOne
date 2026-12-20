
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  DoorOpen,
  Users,
  Building2,
  Pencil,
  Power,
  RefreshCw,
  X,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Clock4,
  Eye,
  Wifi,
  Monitor,
  Wind,
  Volume2,
  Tv2,
  Camera,
  Droplets,
  FlameKindling,
  AlertCircle,
} from 'lucide-react';

import {
  createClassroom,
  getClassroomWorkspace,
  updateAvailability,
  updateClassroom,
  type ClassroomWorkspace,
} from '@/lib/classrooms';

import { ClassroomForm } from './ClassroomForm';
import { ClassroomRoleWorkspace } from './ClassroomRoleWorkspace';
import { Modal } from '@/components/ui/Modal';
import { SectionSelector } from '@/components/ui/SectionSelector';
import { toast } from '@/lib/toast';

import type {
  AvailabilityStatus,
  Classroom,
  ClassroomInput,
} from './classroom.types';

import type { Role } from '@/types';

interface Props {
  role: Role;
}

const typeLabels: Record<string, string> = {
  classroom: 'Classroom',
  laboratory: 'Laboratory',
  seminar_hall: 'Seminar Hall',
  other: 'Other',
};

const availabilityConfig: Record<
  AvailabilityStatus,
  { label: string; badge: string; dot: string; icon: typeof CheckCircle2 }
> = {
  available: {
    label: 'Available',
    badge: 'bg-green-50 text-green-700 border border-green-200',
    dot: 'bg-green-500',
    icon: CheckCircle2,
  },
  occupied: {
    label: 'Occupied',
    badge: 'bg-amber-50 text-amber-700 border border-amber-200',
    dot: 'bg-amber-500',
    icon: Clock4,
  },
  maintenance: {
    label: 'Maintenance',
    badge: 'bg-red-50 text-red-700 border border-red-200',
    dot: 'bg-red-500',
    icon: AlertTriangle,
  },
};

const facilityIcons: Record<string, typeof Wifi> = {
  'Wi-Fi': Wifi,
  'Smart Board': Tv2,
  'Computers': Monitor,
  'Air Conditioning': Wind,
  'Audio System': Volume2,
  'Projector': Monitor,
  'CCTV': Camera,
  'Drinking Water': Droplets,
  'Fire Exit': FlameKindling,
};

// ─── Room details ──────────────────────────────────────────────────────────────

function ClassroomDetailModal({
  room,
  canManage,
  onClose,
  onEdit,
  onToggleStatus,
  onAvailabilityChange,
}: {
  room: Classroom;
  canManage: boolean;
  onClose: () => void;
  onEdit: (room: Classroom) => void;
  onToggleStatus: (room: Classroom) => void;
  onAvailabilityChange: (
    room: Classroom,
    status: AvailabilityStatus,
    note?: string
  ) => void;
}) {
  const [availNote, setAvailNote] = useState(room.availability_note ?? '');
  const [pendingStatus, setPendingStatus] = useState<AvailabilityStatus>(
    room.availability_status ?? 'available'
  );
  const [saving, setSaving] = useState(false);

  const avail = availabilityConfig[room.availability_status ?? 'available'];

  const handleAvailSave = async () => {
    setSaving(true);
    try {
      await onAvailabilityChange(room, pendingStatus, availNote);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="mx-auto w-full max-w-5xl overflow-hidden rounded-2xl border border-violet-200 bg-violet-50/60 shadow-sm">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-violet-100 bg-violet-100/70 p-5 sm:p-6">
          <div>
            <p className="text-xs font-semibold text-brand-700 uppercase tracking-wide">
              {room.room_code}
            </p>
            <h2 className="text-xl font-bold text-slate-900 mt-1">{room.name}</h2>
            <p className="text-sm text-slate-500 mt-0.5">
              {room.building} · Floor {room.floor} ·{' '}
              {typeLabels[room.room_type] ?? room.room_type}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg border border-violet-200 bg-white p-2 text-violet-700 transition hover:bg-violet-50">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          {/* Stats row */}
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-xl border border-violet-100 bg-white p-4 text-center">
              <p className="text-2xl font-bold text-slate-900">{room.capacity}</p>
              <p className="text-xs text-slate-500 mt-1">Seating Capacity</p>
            </div>
            <div className="rounded-xl border border-violet-100 bg-white p-4 text-center">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${avail.badge}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${avail.dot}`} />
                {avail.label}
              </span>
              <p className="text-xs text-slate-500 mt-2">Current Status</p>
            </div>
          </div>

          {/* Availability note */}
          {room.availability_note && (
            <div className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">
              {room.availability_note}
            </div>
          )}

          {/* Facilities */}
          {room.facilities?.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-slate-700 mb-3">
                Facilities
              </h3>
              <div className="flex flex-wrap gap-2">
                {room.facilities.map((facility) => {
                  const Icon = facilityIcons[facility];
                  return (
                    <span
                      key={facility}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700"
                    >
                      {Icon && <Icon size={12} />}
                      {facility}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Description */}
          {room.description && (
            <div>
              <h3 className="text-sm font-semibold text-slate-700 mb-1">
                Description
              </h3>
              <p className="text-sm text-slate-600">{room.description}</p>
            </div>
          )}

          {/* Availability quick-change (managers only) */}
          {canManage && (
            <div className="rounded-xl border border-violet-200 bg-white p-4 space-y-3">
              <h3 className="text-sm font-semibold text-slate-700">
                Update Availability
              </h3>

              <div className="grid grid-cols-3 gap-2">
                {(
                  ['available', 'occupied', 'maintenance'] as AvailabilityStatus[]
                ).map((status) => {
                  const cfg = availabilityConfig[status];
                  return (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setPendingStatus(status)}
                      className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                        pendingStatus === status
                          ? cfg.badge + ' ring-2 ring-offset-1 ring-brand-400'
                          : 'border-violet-200 text-violet-800 hover:bg-violet-50'
                      }`}
                    >
                      {cfg.label}
                    </button>
                  );
                })}
              </div>

              <input
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                placeholder="Note (e.g. Exam until 3 PM)"
                value={availNote}
                onChange={(e) => setAvailNote(e.target.value)}
              />

              <button
                type="button"
                disabled={saving}
                onClick={() => void handleAvailSave()}
                className="w-full rounded-lg bg-slate-900 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Availability'}
              </button>
            </div>
          )}

          {/* Actions */}
          {canManage && (
            <div className="flex flex-wrap gap-2 border-t border-violet-100 pt-4">
              <button
                onClick={() => {
                  onClose();
                  onEdit(room);
                }}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm text-violet-800 transition hover:bg-violet-50"
              >
                <Pencil size={15} />
                Edit Room
              </button>
              <button
                onClick={() => {
                  onClose();
                  onToggleStatus(room);
                }}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm text-violet-800 transition hover:bg-violet-50"
              >
                <Power size={15} />
                {room.is_active ? 'Deactivate' : 'Activate'}
              </button>
            </div>
          )}
        </div>
    </section>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

export function ClassroomPage({ role }: Props) {
  const isAdmin = role === 'super_admin' || role === 'campus_admin';
  const [classroomSection, setClassroomSection] = useState<'total' | 'directory' | 'operations' | 'allocations'>(isAdmin ? 'total' : 'allocations');
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [selectedCampusBlock, setSelectedCampusBlock] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<ClassroomWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [buildingFilter, setBuildingFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('active');
  const [availFilter, setAvailFilter] = useState('available');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Classroom | null>(null);
  const [viewing, setViewing] = useState<Classroom | null>(null);
  // Confirm toggle dialog
  const [confirmToggleRoom, setConfirmToggleRoom] = useState<Classroom | null>(null);
  const [toggling, setToggling] = useState(false);
  const canManage = role === 'super_admin' || (role === 'campus_admin' && workspace?.campusAdminPermissions?.manage_inventory !== false);

  const loadClassrooms = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getClassroomWorkspace();
      setWorkspace(data);
      setClassrooms(data.classrooms);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to load classrooms.', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadClassrooms();
  }, [loadClassrooms]);

  const visibleClassrooms = classrooms;
  const campusClassrooms = workspace?.campusClassrooms ?? classrooms;

  const buildings = useMemo(
    () => [...new Set(visibleClassrooms.map((r) => r.building))].sort(),
    [visibleClassrooms]
  );

  const filteredClassrooms = useMemo(() => {
    const term = search.trim().toLowerCase();
    return visibleClassrooms.filter((room) => {
      const matchesSearch =
        !term ||
        room.name.toLowerCase().includes(term) ||
        room.room_code.toLowerCase().includes(term) ||
        room.building.toLowerCase().includes(term);
      const matchesBuilding =
        buildingFilter === 'all' || room.building === buildingFilter;
      const matchesType =
        typeFilter === 'all' || room.room_type === typeFilter;
      const matchesStatus = classroomSection === 'directory' && isAdmin
        ? room.is_active && room.isBookable === true
        :
        statusFilter === 'all' ||
        (statusFilter === 'active' && room.is_active) ||
        (statusFilter === 'inactive' && !room.is_active);
      const matchesAvail = classroomSection === 'directory' && isAdmin
        ? true
        :
        availFilter === 'all' ||
        (room.availability_status ?? 'available') === availFilter;
      return (
        matchesSearch &&
        matchesBuilding &&
        matchesType &&
        matchesStatus &&
        matchesAvail
      );
    });
  }, [visibleClassrooms, search, buildingFilter, typeFilter, statusFilter, availFilter]);

  const activeCount = visibleClassrooms.filter((r) => r.is_active).length;
  const availableCount = visibleClassrooms.filter(
    (r) => r.is_active && (r.availability_status ?? 'available') === 'available'
  ).length;
  const totalCapacity = visibleClassrooms
    .filter((r) => r.is_active)
    .reduce((t, r) => t + r.capacity, 0);

  const saveClassroom = async (input: ClassroomInput) => {
    try {
      if (editing) {
        await updateClassroom(editing.id, input);
        toast('Classroom updated successfully.', 'success');
      } else {
        await createClassroom(input);
        toast('Classroom added successfully.', 'success');
      }
      setShowForm(false);
      setEditing(null);
      await loadClassrooms();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to save classroom.', 'error');
      throw err;
    }
  };

  const toggleStatus = (room: Classroom) => {
    setConfirmToggleRoom(room);
  };

  const confirmToggleStatus = async () => {
    if (!confirmToggleRoom) return;
    setToggling(true);
    try {
      await updateClassroom(confirmToggleRoom.id, {
        room_code: confirmToggleRoom.room_code,
        name: confirmToggleRoom.name,
        building: confirmToggleRoom.building,
        department_id: confirmToggleRoom.department_id || '',
        floor: confirmToggleRoom.floor,
        capacity: confirmToggleRoom.capacity,
        room_type: confirmToggleRoom.room_type,
        facilities: confirmToggleRoom.facilities ?? [],
        description: confirmToggleRoom.description ?? '',
        is_active: !confirmToggleRoom.is_active,
        isBookable: confirmToggleRoom.isBookable === true,
        availability_status: confirmToggleRoom.availability_status ?? 'available',
        availability_note: confirmToggleRoom.availability_note ?? '',
      });
      toast(`${confirmToggleRoom.room_code} ${confirmToggleRoom.is_active ? 'deactivated' : 'activated'} successfully.`, 'success');
      setConfirmToggleRoom(null);
      await loadClassrooms();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to update status.', 'error');
    } finally {
      setToggling(false);
    }
  };

  const handleAvailabilityChange = async (
    room: Classroom,
    status: AvailabilityStatus,
    note?: string
  ) => {
    try {
      await updateAvailability(room.id, status, note);
      toast('Availability updated successfully.', 'success');
      await loadClassrooms();
      if (viewing?.id === room.id) {
        setViewing((prev) =>
          prev ? { ...prev, availability_status: status, availability_note: note ?? null } : null
        );
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to update availability.', 'error');
    }
  };

  const openEdit = (room: Classroom) => {
    setEditing(room);
    setShowForm(true);
  };

  const openCreate = () => {
    setEditing(null);
    setShowForm(true);
  };

  if (viewing) {
    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => setViewing(null)}
          className="inline-flex items-center gap-2 rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm font-medium text-violet-800 transition hover:bg-violet-50"
        >
          <ArrowLeft size={16} /> Back to classrooms
        </button>
        <ClassroomDetailModal
          room={viewing}
          canManage={canManage}
          onClose={() => setViewing(null)}
          onEdit={openEdit}
          onToggleStatus={toggleStatus}
          onAvailabilityChange={handleAvailabilityChange}
        />
        <Modal
          open={!!confirmToggleRoom}
          title={confirmToggleRoom?.is_active ? 'Deactivate Room' : 'Activate Room'}
          onClose={() => setConfirmToggleRoom(null)}
          size="sm"
        >
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl bg-amber-50 p-4">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <p className="text-sm text-amber-700">
                Are you sure you want to <strong>{confirmToggleRoom?.is_active ? 'deactivate' : 'activate'}</strong>{' '}
                <strong>{confirmToggleRoom?.room_code}</strong>?
                {confirmToggleRoom?.is_active && ' Deactivated rooms will not be available for booking.'}
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setConfirmToggleRoom(null)}>Cancel</button>
              <button type="button" disabled={toggling} className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed" onClick={() => void confirmToggleStatus()}>
                {toggling ? 'Saving...' : confirmToggleRoom?.is_active ? 'Yes, Deactivate' : 'Yes, Activate'}
              </button>
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Classroom Management</h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage campus classrooms, laboratories, and real-time availability.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => void loadClassrooms()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-100"
          >
            <RefreshCw size={16} />
            Refresh
          </button>
          {canManage && (
            <button
              onClick={() => { setClassroomSection('directory'); openCreate(); }}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white hover:bg-slate-800"
            >
              <Plus size={17} />
              Add Room
            </button>
          )}
        </div>
      </div>

      <SectionSelector value={classroomSection} onChange={setClassroomSection} options={isAdmin ? [
        { id: 'total', label: 'Total Campus Classrooms' },
        { id: 'directory', label: 'Classroom Directory' },
        { id: 'operations', label: 'Room Management' },
        { id: 'allocations', label: 'Allocations and Schedules' },
      ] : [
        { id: 'total', label: 'Total Campus Classrooms' },
        { id: 'directory', label: 'Classroom Directory' },
        { id: 'operations', label: 'Room Management' },
        { id: 'allocations', label: 'Allocations and Schedules' },
      ]} />

      <Modal open={showForm && canManage} title={editing ? 'Edit Classroom' : 'Add New Classroom'} onClose={() => { setShowForm(false); setEditing(null); }} size="lg">
        <ClassroomForm classroom={editing} departments={workspace?.departments || []} onSave={saveClassroom} onCancel={() => { setShowForm(false); setEditing(null); }} />
      </Modal>

      {classroomSection === 'total' && <section className="overflow-hidden rounded-xl border border-violet-200 bg-white shadow-sm">
        <div className="border-b border-violet-100 bg-violet-50/70 px-5 py-4">
          <h2 className="text-lg font-semibold text-slate-900">Total Campus Classrooms</h2>
          <p className="mt-1 text-sm text-slate-600">Complete list of classrooms and learning spaces created for this campus.</p>
        </div>
        {loading ? <div className="p-10 text-center text-sm text-slate-500">Loading classrooms...</div> : campusClassrooms.length === 0 ? <div className="p-10 text-center text-sm text-slate-500">No classrooms have been created yet.</div> : <div className="space-y-5 p-5">
          {!selectedCampusBlock ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[...new Set(campusClassrooms.map((room) => room.building))].sort().map((block, index) => {
            const roomsInBlock = campusClassrooms.filter((room) => room.building === block);
            const blockTones = ['border-violet-200 bg-violet-50 text-violet-950', 'border-sky-200 bg-sky-50 text-sky-950', 'border-emerald-200 bg-emerald-50 text-emerald-950', 'border-amber-200 bg-amber-50 text-amber-950', 'border-rose-200 bg-rose-50 text-rose-950', 'border-teal-200 bg-teal-50 text-teal-950'];
            return <button type="button" key={block} onClick={() => setSelectedCampusBlock(block)} className={`min-h-28 rounded-xl border p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${blockTones[index % blockTones.length]}`}><span className="block font-semibold">{block}</span><span className="mt-2 block text-sm opacity-75">{roomsInBlock.length} classrooms · {new Set(roomsInBlock.map((room) => room.floor)).size} floors</span><span className="mt-3 inline-block text-xs font-semibold">View floors →</span></button>;
          })}</div> : <div className="space-y-4">
            <button type="button" onClick={() => setSelectedCampusBlock(null)} className="text-sm font-semibold text-violet-700 hover:underline">← All blocks</button>
            <h3 className="text-lg font-semibold text-slate-900">{selectedCampusBlock}</h3>
            {[...new Set(campusClassrooms.filter((room) => room.building === selectedCampusBlock).map((room) => room.floor))].sort((a, b) => a - b).map((floor, index) => {
              const floorTones = ['border-sky-100 bg-sky-50/50', 'border-emerald-100 bg-emerald-50/50', 'border-amber-100 bg-amber-50/50', 'border-violet-100 bg-violet-50/50'];
              return <section key={floor} className={`overflow-hidden rounded-xl border shadow-sm ${floorTones[index % floorTones.length]}`}><h4 className="border-b border-inherit px-4 py-3 font-semibold text-slate-800">Floor {floor}</h4><div className="divide-y divide-white/80">{campusClassrooms.filter((room) => room.building === selectedCampusBlock && room.floor === floor).map((room) => <div key={room.id} className="flex flex-wrap items-center justify-between gap-3 bg-white/70 px-4 py-3"><div><button type="button" onClick={() => setViewing(room)} className="font-semibold text-violet-800 hover:underline">{room.name}</button><p className="text-xs text-slate-500">{room.room_code} · {room.capacity} seats</p></div>{isAdmin && <button type="button" onClick={() => openEdit(room)} className="rounded-lg border border-violet-200 bg-white px-3 py-1.5 text-sm font-semibold text-violet-700 hover:bg-violet-50">Edit</button>}</div>)}</div></section>;
            })}
          </div>}
        </div>}
      </section>}

      {classroomSection === 'directory' && <>
      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard
          label="Total Rooms"
          value={classrooms.length}
          icon={<DoorOpen size={20} />}
          color="slate"
        />
        <StatCard
          label="Active Rooms"
          value={activeCount}
          icon={<Building2 size={20} />}
          color="brand"
        />
        <StatCard
          label="Available Now"
          value={availableCount}
          icon={<CheckCircle2 size={20} />}
          color="green"
        />
        <StatCard
          label="Total Capacity"
          value={totalCapacity.toLocaleString()}
          icon={<Users size={20} />}
          color="purple"
        />
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="mb-3 flex flex-wrap gap-2" aria-label="Classroom availability">
          <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">Available classrooms</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search rooms, codes, buildings..."
              className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2.5 text-sm"
            />
          </div>

          <select
            value={buildingFilter}
            onChange={(e) => setBuildingFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
          >
            <option value="all">All Buildings</option>
            {buildings.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
          >
            <option value="all">All Types</option>
            {Object.entries(typeLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={availFilter}
            onChange={(e) => setAvailFilter(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm"
          >
            <option value="all">All Availability</option>
            <option value="available">Available</option>
            <option value="occupied">Occupied</option>
            <option value="maintenance">Maintenance</option>
          </select>
        </div>

        {/* Active / Inactive toggle */}
        <div className="flex gap-2 mt-3">
          {['active', 'inactive', 'all'].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                statusFilter === s
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Room list */}
      {loading ? (
        <div className="rounded-xl border border-violet-100 bg-white p-12 text-center text-sm text-slate-500">
          <RefreshCw className="animate-spin mx-auto mb-2 text-slate-400" size={22} />
          Loading classrooms...
        </div>
      ) : filteredClassrooms.length === 0 ? (
        <div className="rounded-xl border border-violet-100 bg-white p-12 text-center">
          <DoorOpen className="mx-auto mb-3 text-violet-300" size={36} />
          <p className="font-medium text-slate-700">No classrooms found</p>
          <p className="text-sm text-slate-500 mt-1">
            Try changing your search or filters.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-violet-200 bg-violet-50/50">
          {filteredClassrooms.map((room) => {
            const avail =
              availabilityConfig[room.availability_status ?? 'available'];
            return (
              <article key={room.id} className="border-b border-violet-100 bg-white/80 last:border-b-0 transition-colors hover:bg-violet-50/70">
                <button type="button" onClick={() => setViewing(room)} className="grid w-full grid-cols-1 items-center gap-3 px-4 py-4 text-left sm:grid-cols-[minmax(180px,1.5fr)_minmax(130px,1fr)_minmax(125px,0.8fr)_minmax(130px,auto)] sm:px-5">
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold uppercase tracking-wide text-violet-700">{room.room_code}</span>
                    <span className="mt-0.5 block truncate font-semibold text-slate-900">{room.name}</span>
                  </span>
                  <span className="text-sm text-slate-600"><span className="sm:hidden">Location: </span>{room.building} · Floor {room.floor}</span>
                  <span className="text-sm text-slate-600">{typeLabels[room.room_type] ?? room.room_type} · {room.capacity} seats</span>
                  <span className="flex flex-wrap items-center gap-2 sm:justify-end">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${room.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{room.is_active ? 'Active' : 'Inactive'}</span>
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${avail.badge}`}><span className={`h-1.5 w-1.5 rounded-full ${avail.dot}`} />{avail.label}</span>
                    <span className="inline-flex items-center gap-1 text-sm font-semibold text-violet-700"><Eye size={14} />View details <span aria-hidden="true">→</span></span>
                  </span>
                </button>
              </article>
            );
          })}
        </div>
      )}

      <p className="text-xs text-slate-400 text-right">
        Showing {filteredClassrooms.length} of {visibleClassrooms.length} rooms
      </p>

      </>}
      {workspace && classroomSection === 'operations' && <ClassroomRoleWorkspace role={role} workspace={workspace} view="management" onRefresh={() => void loadClassrooms()} />}
      {workspace && classroomSection === 'allocations' && <ClassroomRoleWorkspace role={role} workspace={workspace} view="allocations" onRefresh={() => void loadClassrooms()} />}

      {/* Confirm Activate/Deactivate Modal */}
      <Modal
        open={!!confirmToggleRoom}
        title={confirmToggleRoom?.is_active ? 'Deactivate Room' : 'Activate Room'}
        onClose={() => setConfirmToggleRoom(null)}
        size="sm"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl bg-amber-50 p-4">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <p className="text-sm text-amber-700">
              Are you sure you want to{' '}
              <strong>{confirmToggleRoom?.is_active ? 'deactivate' : 'activate'}</strong>{' '}
              <strong>{confirmToggleRoom?.room_code}</strong>?
              {confirmToggleRoom?.is_active && ' Deactivated rooms will not be available for booking.'}
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setConfirmToggleRoom(null)}>
              Cancel
            </button>
            <button
              type="button"
              disabled={toggling}
              className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
              onClick={() => void confirmToggleStatus()}
            >
              {toggling ? 'Saving...' : confirmToggleRoom?.is_active ? 'Yes, Deactivate' : 'Yes, Activate'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
  color,
}: {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  color: 'slate' | 'brand' | 'green' | 'purple';
}) {
  const colorMap = {
    slate: 'text-slate-500 bg-slate-50',
    brand: 'text-brand-600 bg-brand-50',
    green: 'text-green-600 bg-green-50',
    purple: 'text-purple-600 bg-purple-50',
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">{label}</p>
        <span className={`rounded-lg p-2 ${colorMap[color]}`}>{icon}</span>
      </div>
      <p className="text-2xl font-bold text-slate-900 mt-3">{value}</p>
    </div>
  );
}
