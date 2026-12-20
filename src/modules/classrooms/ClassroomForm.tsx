
import { useEffect, useState } from 'react';
import type {
  AvailabilityStatus,
  Classroom,
  ClassroomInput,
  ClassroomType,
} from './classroom.types';

interface Props {
  classroom?: Classroom | null;
  departments?: { id: string; name: string }[];
  onSave: (input: ClassroomInput) => Promise<void>;
  onCancel: () => void;
}

const initialForm: ClassroomInput = {
  room_code: '',
  name: '',
  building: '',
  department_id: '',
  floor: 0,
  capacity: 60,
  room_type: 'classroom',
  facilities: [],
  description: '',
  is_active: true,
  isBookable: false,
  availability_status: 'available',
  availability_note: '',
};

const facilityOptions = [
  'Projector',
  'Smart Board',
  'Computers',
  'Wi-Fi',
  'Air Conditioning',
  'Whiteboard',
  'Audio System',
  'CCTV',
  'Drinking Water',
  'Fire Exit',
];

export function ClassroomForm({ classroom, departments = [], onSave, onCancel }: Props) {
  const [form, setForm] = useState<ClassroomInput>(initialForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (classroom) {
      setForm({
        room_code: classroom.room_code,
        name: classroom.name,
        building: classroom.building,
        department_id: classroom.department_id || '',
        floor: classroom.floor,
        capacity: classroom.capacity,
        room_type: classroom.room_type,
        facilities: classroom.facilities ?? [],
        description: classroom.description ?? '',
        is_active: classroom.is_active,
        isBookable: classroom.isBookable === true,
        availability_status: classroom.availability_status ?? 'available',
        availability_note: classroom.availability_note ?? '',
      });
    } else {
      setForm(initialForm);
    }
  }, [classroom]);

  const change = <K extends keyof ClassroomInput>(
    key: K,
    value: ClassroomInput[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const toggleFacility = (facility: string) => {
    const selected = form.facilities.includes(facility);
    change(
      'facilities',
      selected
        ? form.facilities.filter((f) => f !== facility)
        : [...form.facilities, facility]
    );
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    if (!form.room_code.trim() || !form.name.trim() || !form.building.trim()) {
      setError('Please fill in all required fields.');
      return;
    }

    if (
      !Number.isInteger(form.floor) ||
      !Number.isInteger(form.capacity) ||
      form.floor < 0 ||
      form.capacity <= 0
    ) {
      setError('Enter a valid floor and capacity.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        ...form,
        room_code: form.room_code.trim(),
        name: form.name.trim(),
        building: form.building.trim(),
        description: form.description.trim(),
        availability_note: form.availability_note.trim(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save classroom.');
    } finally {
      setSaving(false);
    }
  };

  const fieldClass =
    'w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100';

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium mb-1">Room Code *</label>
          <input
            className={fieldClass}
            value={form.room_code}
            onChange={(e) => change('room_code', e.target.value)}
            placeholder="A-101"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Room Name *</label>
          <input
            className={fieldClass}
            value={form.name}
            onChange={(e) => change('name', e.target.value)}
            placeholder="Computer Science Classroom"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Building *</label>
          <input
            className={fieldClass}
            value={form.building}
            onChange={(e) => change('building', e.target.value)}
            placeholder="Block A"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Assigned Department</label>
          <select className={fieldClass} value={form.department_id} onChange={(e) => change('department_id', e.target.value)}>
            <option value="">Shared / unassigned</option>
            {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Floor</label>
          <input
            type="number"
            min="0"
            className={fieldClass}
            value={form.floor}
            onChange={(e) => change('floor', Number(e.target.value))}
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Capacity *</label>
          <input
            type="number"
            min="1"
            className={fieldClass}
            value={form.capacity}
            onChange={(e) => change('capacity', Number(e.target.value))}
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Room Type</label>
          <select
            className={fieldClass}
            value={form.room_type}
            onChange={(e) => change('room_type', e.target.value as ClassroomType)}
          >
            <option value="classroom">Classroom</option>
            <option value="laboratory">Laboratory</option>
            <option value="seminar_hall">Seminar Hall</option>
            <option value="other">Other</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">
            Availability Status
          </label>
          <select
            className={fieldClass}
            value={form.availability_status}
            onChange={(e) =>
              change('availability_status', e.target.value as AvailabilityStatus)
            }
          >
            <option value="available">Available</option>
            <option value="occupied">Occupied</option>
            <option value="maintenance">Under Maintenance</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">
            Availability Note
          </label>
          <input
            className={fieldClass}
            value={form.availability_note}
            onChange={(e) => change('availability_note', e.target.value)}
            placeholder="e.g. Exam in progress until 3 PM"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium mb-2">
          Available Facilities
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {facilityOptions.map((facility) => (
            <label
              key={facility}
              className="flex items-center gap-2 text-sm text-slate-600"
            >
              <input
                type="checkbox"
                checked={form.facilities.includes(facility)}
                onChange={() => toggleFacility(facility)}
                className="rounded border-slate-300"
              />
              {facility}
            </label>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium mb-1">Description</label>
        <textarea
          className={fieldClass}
          rows={3}
          value={form.description}
          onChange={(e) => change('description', e.target.value)}
          placeholder="Additional room information..."
        />
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={form.is_active}
          onChange={(e) => change('is_active', e.target.checked)}
          className="rounded border-slate-300"
        />
        Classroom is active
      </label>

      <label className="flex items-center gap-2 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-sm">
        <input type="checkbox" checked={form.isBookable} onChange={(e) => change('isBookable', e.target.checked)} className="rounded border-slate-300" />
        Make available in Classroom Directory and HOD/Staff booking
      </label>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-lg border border-slate-200 text-sm"
          disabled={saving}
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2 rounded-lg bg-slate-900 text-white text-sm disabled:opacity-50"
        >
          {saving ? 'Saving...' : classroom ? 'Update Classroom' : 'Add Classroom'}
        </button>
      </div>
    </form>
  );
}
