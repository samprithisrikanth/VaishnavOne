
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
  getClassrooms,
  updateAvailability,
  updateClassroom,
} from '@/lib/classrooms';

import { ClassroomForm } from './ClassroomForm';
import { Modal } from '@/components/ui/Modal';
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

// ─── Detail Modal ──────────────────────────────────────────────────────────────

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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-xl overflow-y-auto max-h-[90vh]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 p-6 border-b border-slate-100">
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
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-slate-100 shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Stats row */}
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-xl bg-slate-50 p-4 text-center">
              <p className="text-2xl font-bold text-slate-900">{room.capacity}</p>
              <p className="text-xs text-slate-500 mt-1">Seating Capacity</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4 text-center">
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
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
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
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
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
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => {
                  onClose();
                  onEdit(room);
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 py-2 text-sm hover:bg-slate-50"
              >
                <Pencil size={15} />
                Edit Room
              </button>
              <button
                onClick={() => {
                  onClose();
                  onToggleStatus(room);
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 py-2 text-sm hover:bg-slate-50"
              >
                <Power size={15} />
                {room.is_active ? 'Deactivate' : 'Activate'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

export function ClassroomPage({ role }: Props) {
  const canManage = role === 'campus_admin' || role === 'super_admin' || role === 'staff' || role === 'hod';

  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [buildingFilter, setBuildingFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('active');
  const [availFilter, setAvailFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Classroom | null>(null);
  const [viewing, setViewing] = useState<Classroom | null>(null);
  // Confirm toggle dialog
  const [confirmToggleRoom, setConfirmToggleRoom] = useState<Classroom | null>(null);
  const [toggling, setToggling] = useState(false);

  const loadClassrooms = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getClassrooms();
      setClassrooms(data);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Unable to load classrooms.', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadClassrooms();
  }, [loadClassrooms]);

  const buildings = useMemo(
    () => [...new Set(classrooms.map((r) => r.building))].sort(),
    [classrooms]
  );

  const filteredClassrooms = useMemo(() => {
    const term = search.trim().toLowerCase();
    return classrooms.filter((room) => {
      const matchesSearch =
        !term ||
        room.name.toLowerCase().includes(term) ||
        room.room_code.toLowerCase().includes(term) ||
        room.building.toLowerCase().includes(term);
      const matchesBuilding =
        buildingFilter === 'all' || room.building === buildingFilter;
      const matchesType =
        typeFilter === 'all' || room.room_type === typeFilter;
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && room.is_active) ||
        (statusFilter === 'inactive' && !room.is_active);
      const matchesAvail =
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
  }, [classrooms, search, buildingFilter, typeFilter, statusFilter, availFilter]);

  const activeCount = classrooms.filter((r) => r.is_active).length;
  const availableCount = classrooms.filter(
    (r) => r.is_active && (r.availability_status ?? 'available') === 'available'
  ).length;
  const totalCapacity = classrooms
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
        floor: confirmToggleRoom.floor,
        capacity: confirmToggleRoom.capacity,
        room_type: confirmToggleRoom.room_type,
        facilities: confirmToggleRoom.facilities ?? [],
        description: confirmToggleRoom.description ?? '',
        is_active: !confirmToggleRoom.is_active,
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
              onClick={openCreate}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white hover:bg-slate-800"
            >
              <Plus size={17} />
              Add Room
            </button>
          )}
        </div>
      </div>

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

      {/* Add/Edit Form */}
      {showForm && canManage && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex justify-between items-center mb-5">
            <h2 className="font-semibold text-lg">
              {editing ? 'Edit Classroom' : 'Add New Classroom'}
            </h2>
            <button
              onClick={() => {
                setShowForm(false);
                setEditing(null);
              }}
              className="p-2 rounded-lg hover:bg-slate-100"
            >
              <X size={18} />
            </button>
          </div>
          <ClassroomForm
            classroom={editing}
            onSave={saveClassroom}
            onCancel={() => {
              setShowForm(false);
              setEditing(null);
            }}
          />
        </div>
      )}

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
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

      {/* Grid */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-sm text-slate-500">
          <RefreshCw className="animate-spin mx-auto mb-2 text-slate-400" size={22} />
          Loading classrooms...
        </div>
      ) : filteredClassrooms.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <DoorOpen className="mx-auto text-slate-300 mb-3" size={36} />
          <p className="font-medium text-slate-700">No classrooms found</p>
          <p className="text-sm text-slate-500 mt-1">
            Try changing your search or filters.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredClassrooms.map((room) => {
            const avail =
              availabilityConfig[room.availability_status ?? 'available'];
            return (
              <article
                key={room.id}
                className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col gap-4"
              >
                {/* Top */}
                <div className="flex justify-between items-start gap-3">
                  <div>
                    <p className="text-xs font-semibold text-brand-700 uppercase tracking-wide">
                      {room.room_code}
                    </p>
                    <h3 className="font-semibold text-slate-900 mt-0.5">
                      {room.name}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {room.building} · Floor {room.floor}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span
                      className={`text-xs px-2 py-1 rounded-full ${
                        room.is_active
                          ? 'bg-green-50 text-green-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {room.is_active ? 'Active' : 'Inactive'}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full ${avail.badge}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${avail.dot}`} />
                      {avail.label}
                    </span>
                  </div>
                </div>

                {/* Type + Capacity */}
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-500">
                    {typeLabels[room.room_type] ?? room.room_type}
                  </span>
                  <span className="font-medium text-slate-800">
                    {room.capacity} seats
                  </span>
                </div>

                {/* Availability note */}
                {room.availability_note && (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    {room.availability_note}
                  </p>
                )}

                {/* Facilities */}
                {room.facilities?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {room.facilities.slice(0, 4).map((f) => (
                      <span
                        key={f}
                        className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-600"
                      >
                        {f}
                      </span>
                    ))}
                    {room.facilities.length > 4 && (
                      <span className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-500">
                        +{room.facilities.length - 4} more
                      </span>
                    )}
                  </div>
                )}

                {/* Actions */}
                <div className="flex gap-2 border-t border-slate-100 pt-4 mt-auto">
                  <button
                    onClick={() => setViewing(room)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 py-2 text-xs font-medium hover:bg-slate-50"
                  >
                    <Eye size={14} />
                    View
                  </button>
                  {canManage && (
                    <>
                      <button
                        onClick={() => openEdit(room)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 py-2 text-xs font-medium hover:bg-slate-50"
                      >
                        <Pencil size={14} />
                        Edit
                      </button>
                      <button
                        onClick={() => toggleStatus(room)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 py-2 text-xs font-medium hover:bg-slate-50"
                      >
                        <Power size={14} />
                        {room.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <p className="text-xs text-slate-400 text-right">
        Showing {filteredClassrooms.length} of {classrooms.length} rooms
      </p>

      {/* Detail Modal */}
      {viewing && (
        <ClassroomDetailModal
          room={viewing}
          canManage={canManage}
          onClose={() => setViewing(null)}
          onEdit={openEdit}
          onToggleStatus={toggleStatus}
          onAvailabilityChange={handleAvailabilityChange}
        />
      )}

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
