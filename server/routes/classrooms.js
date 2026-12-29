import { Router } from 'express';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';

const router = Router();
const M = modelFor;
const admins = ['super_admin', 'campus_admin'];
const defaultCampusAdminPermissions = { view_all: true, manage_inventory: true, manage_allocations: true, review_requests: true, review_maintenance: true, view_analytics: true };
const departmentOf = (user) => user.department_id || user.academic_department_id || null;
const clean = (doc) => {
  if (!doc) return null;
  const value = doc.toObject ? doc.toObject() : { ...doc };
  value.id = String(value._id); delete value._id; delete value.__v;
  return value;
};
const audit = (user, action, entityType, entityId, summary, metadata = {}) => M('classroom_audit_logs').create({
  actor_id: user.id, actor_name: user.name || user.email, actor_role: user.role,
  action, entity_type: entityType, entity_id: String(entityId || ''), summary, metadata,
  created_at: new Date().toISOString(),
});
async function notifyUsers(users, title, message) {
  const now = new Date().toISOString();
  const ids = [...new Set(users.map((user) => String(user._id)))];
  if (ids.length) await M('event_notifications').insertMany(ids.map((user_id) => ({ user_id, title, message, is_read: false, created_at: now })));
}
function ensure(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}
async function ensureCampusPermission(user, permission) {
  if (user.role !== 'campus_admin') return;
  const settings = await M('classroom_settings').findOne({ setting_key: 'platform' }).lean();
  const permissions = { ...defaultCampusAdminPermissions, ...(settings?.settings?.campus_admin_permissions || {}) };
  ensure(permissions[permission] !== false, 'Super Admin has not granted this classroom permission to Campus Admin.', 403);
}
async function isAssignedToDepartment(roomId, departmentId) {
  if (!roomId || !departmentId) return false;
  const room = await M('classrooms').findById(roomId).select('department_id').lean();
  if (!room) return false;
  if (String(room.department_id || '') === String(departmentId)) return true;
  return Boolean(await M('classroom_allocations').exists({ classroom_id: String(roomId), department_id: String(departmentId), status: { $ne: 'cancelled' } }));
}
function indiaNowParts() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  return Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
}

router.get('/workspace', async (req, res) => {
  try {
    const user = req.user;
    const dept = departmentOf(user);
    const isAdmin = admins.includes(user.role);
    ensure(['super_admin', 'campus_admin', 'hod', 'staff'].includes(user.role), 'Classroom access is not available for this account.', 403);
    await ensureCampusPermission(user, 'view_all');
    let allocationFilter = {};
    if (!isAdmin) {
      ensure(dept, 'Your account is not assigned to a department.', 403);
      allocationFilter = { department_id: String(dept), status: { $in: ['active', 'pending', 'approved'] } };
    }
    const allocations = await M('classroom_allocations').find(allocationFilter).sort({ weekday: 1, start_time: 1 }).lean();
    const allocatedRoomIds = [...new Set(allocations.map((row) => String(row.classroom_id)))];
    const roomFilter = isAdmin ? {} : { is_active: { $ne: false }, isBookable: true };
    const campusInventory = isAdmin ? null : await M('classrooms').find({}).sort({ building: 1, room_code: 1 }).lean();
    const [rooms, departments, changeRequests, maintenanceRequests, settings, logs] = await Promise.all([
      M('classrooms').find(roomFilter).sort({ building: 1, room_code: 1 }).lean(),
      isAdmin ? M('departments').find({ is_active: { $ne: false } }).select('_id name code').sort({ name: 1 }).lean() : user.role === 'hod' && dept ? M('departments').find({ _id: String(dept), is_active: { $ne: false } }).select('_id name code').lean() : [],
      M('classroom_change_requests').find(isAdmin ? {} : user.role === 'hod' ? { department_id: String(dept) } : { requested_by: user.id }).sort({ created_at: -1 }).limit(300).lean(),
      M('classroom_maintenance_requests').find(isAdmin ? {} : user.role === 'hod' ? { department_id: String(dept) } : { reported_by: user.id }).sort({ created_at: -1 }).limit(300).lean(),
      admins.includes(user.role) ? M('classroom_settings').findOne({ setting_key: 'platform' }).lean() : null,
      user.role === 'super_admin' ? M('classroom_audit_logs').find({}).sort({ created_at: -1 }).limit(200).lean() : [],
    ]);
    const clock = indiaNowParts();
    const today = `${clock.year}-${clock.month}-${clock.day}`;
    const minuteNow = Number(clock.hour) * 60 + Number(clock.minute);
    const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', weekday: 'long' }).format(new Date());
    const bookedAtThisMinute = new Set(allocations.filter((booking) => {
      const start = String(booking.start_time || '').split(':').map(Number);
      const end = String(booking.end_time || '').split(':').map(Number);
      return ['active', 'approved'].includes(booking.status) && (!booking.booking_date || booking.booking_date === today) && booking.weekday === weekday && start.length === 2 && end.length === 2 && minuteNow >= start[0] * 60 + start[1] && minuteNow < end[0] * 60 + end[1];
    }).map((booking) => String(booking.classroom_id)));
    const visibleRooms = rooms.map((room) => bookedAtThisMinute.has(String(room._id)) && room.availability_status !== 'maintenance'
      ? { ...room, availability_status: 'occupied', availability_note: 'Booked for an active classroom allocation.' }
      : room.availability_status === 'occupied' && String(room.availability_note || '').startsWith('Booked for an active classroom allocation.')
        ? { ...room, availability_status: 'available', availability_note: '' }
        : room);
    const activeRooms = visibleRooms.filter((room) => room.is_active !== false);
    const roomIds = activeRooms.map((room) => String(room._id));
    const activeAllocations = allocations.filter((row) => ['active', 'approved', 'pending', 'rejected'].includes(row.status));
    const usage = new Map();
    for (const item of activeAllocations) usage.set(item.classroom_id, (usage.get(item.classroom_id) || 0) + 1);
    const analytics = {
      totalClassrooms: rooms.length, activeClassrooms: activeRooms.length,
      availableClassrooms: activeRooms.filter((room) => (room.availability_status || 'available') === 'available').length,
      allocatedClassrooms: new Set(activeAllocations.map((row) => row.classroom_id)).size,
      allocationCount: activeAllocations.length,
      unallocatedClassrooms: Math.max(0, activeRooms.length - new Set(activeAllocations.map((row) => row.classroom_id)).size),
      departmentAllocationCounts: Object.fromEntries([...new Set(activeAllocations.map((row) => row.department_id))].map((id) => [id, activeAllocations.filter((row) => row.department_id === id).length])),
      roomUsage: Object.fromEntries([...usage.entries()].filter(([id]) => roomIds.includes(id))),
    };
    if (user.role === 'campus_admin' && settings?.settings?.campus_admin_permissions?.view_analytics === false) {
      analytics.allocatedClassrooms = 0; analytics.allocationCount = 0; analytics.unallocatedClassrooms = 0; analytics.departmentAllocationCounts = {}; analytics.roomUsage = {};
    }
    res.json({ data: {
      classrooms: visibleRooms.map(clean), campusClassrooms: (campusInventory || visibleRooms).map(clean), allocations: activeAllocations.map(clean), departments: departments.map(clean),
      changeRequests: changeRequests.map(clean), maintenanceRequests: maintenanceRequests.map(clean),
      settings: clean(settings) || { settings: { default_period_minutes: 50, conflict_policy: 'prevent' } },
      campusAdminPermissions: { ...defaultCampusAdminPermissions, ...(settings?.settings?.campus_admin_permissions || {}) },
      auditLogs: logs.map(clean), analytics,
    } });
  } catch (error) { res.status(error.status || 400).json({ error: error.message }); }
});

router.post('/rooms', async (req, res) => {
  try {
    const user = req.user; const body = req.body || {};
    ensure(admins.includes(user.role), 'Only Campus Admin and Super Admin can manage classroom records.', 403); await ensureCampusPermission(user, 'manage_inventory');
    ensure(String(body.room_code || '').trim() && String(body.name || '').trim() && String(body.building || '').trim(), 'Room code, name and block are required.');
    ensure(Number.isInteger(Number(body.capacity)) && Number(body.capacity) > 0 && Number.isInteger(Number(body.floor)) && Number(body.floor) >= 0, 'Enter a valid floor and seating capacity.');
    const roomCode = String(body.room_code).trim().toUpperCase();
    ensure(!await M('classrooms').exists({ room_code: roomCode }), 'A classroom with this room code already exists.', 409);
    if (body.department_id) ensure(await M('departments').exists({ _id: String(body.department_id), is_active: { $ne: false } }), 'Selected department was not found.');
    const now = new Date().toISOString();
    const room = await M('classrooms').create({ room_code: roomCode, name: String(body.name).trim(), room_type: String(body.room_type || 'classroom'), building: String(body.building).trim(), floor: Number(body.floor), capacity: Number(body.capacity), department_id: body.department_id ? String(body.department_id) : null, facilities: Array.isArray(body.facilities) ? body.facilities.map(String).slice(0, 30) : [], description: String(body.description || '').slice(0, 1000), is_active: body.is_active !== false, isBookable: body.isBookable === true, availability_status: ['available', 'occupied', 'maintenance'].includes(body.availability_status) ? body.availability_status : 'available', availability_note: String(body.availability_note || '').slice(0, 400), created_at: now, updated_at: now });
    await audit(user, 'room_created', 'classroom', room._id, `Created classroom ${room.room_code}.`);
    res.status(201).json({ data: clean(room) });
  } catch (error) { res.status(error.status || 400).json({ error: error.message }); }
});

router.patch('/rooms/:id', async (req, res) => {
  try {
    const user = req.user; const body = req.body || {};
    ensure(admins.includes(user.role), 'Only Campus Admin and Super Admin can manage classroom records.', 403); await ensureCampusPermission(user, 'manage_inventory');
    const room = await M('classrooms').findById(req.params.id); ensure(room, 'Classroom not found.', 404);
    const allowed = ['room_code', 'name', 'room_type', 'building', 'department_id', 'floor', 'capacity', 'facilities', 'description', 'is_active', 'isBookable', 'availability_status', 'availability_note'];
    for (const key of allowed) if (body[key] !== undefined) room[key] = body[key];
    if (body.room_code !== undefined) room.room_code = String(body.room_code).trim().toUpperCase();
    if (body.department_id) ensure(await M('departments').exists({ _id: String(body.department_id), is_active: { $ne: false } }), 'Selected department was not found.');
    ensure(String(room.room_code || '').trim() && String(room.name || '').trim() && String(room.building || '').trim(), 'Room code, name and block are required.');
    ensure(Number.isInteger(Number(room.capacity)) && Number(room.capacity) > 0 && Number.isInteger(Number(room.floor)) && Number(room.floor) >= 0, 'Enter a valid floor and seating capacity.');
    room.updated_at = new Date().toISOString(); await room.save();
    await audit(user, body.is_active === false ? 'room_deactivated' : 'room_updated', 'classroom', room._id, `${body.is_active === false ? 'Deactivated' : 'Updated'} classroom ${room.room_code}.`);
    res.json({ data: clean(room) });
  } catch (error) { res.status(error.status || 400).json({ error: error.message }); }
});

router.post('/allocations', async (req, res) => {
  try {
    const user = req.user; const dept = departmentOf(user); const body = req.body || {};
    ensure(['super_admin', 'campus_admin', 'hod'].includes(user.role), 'Only administrators and HODs can allocate classrooms.', 403); await ensureCampusPermission(user, 'manage_allocations');
    const departmentId = user.role === 'hod' ? String(dept || '') : String(body.department_id || '');
    ensure(departmentId, 'Choose a department for this classroom allocation.');
    const room = await M('classrooms').findById(body.classroom_id).lean();
    ensure(room && room.is_active !== false, 'Choose an active classroom.');
    ensure(body.academic_year && body.section && body.weekday && body.start_time && body.end_time, 'Select the year, section, day and time range.');
    ensure(body.start_time < body.end_time, 'The end time must be later than the start time.');
    const bookingDate = String(body.booking_date || '');
    if (user.role === 'hod') {
      ensure(/^\d{4}-\d{2}-\d{2}$/.test(bookingDate), 'Choose a booking date.');
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
      ensure(bookingDate >= today, 'Booking date cannot be in the past.');
      ensure(String(body.notes || '').trim().length >= 5, 'Enter a purpose of at least 5 characters.');
    }
    const overlap = { booking_date: bookingDate || { $in: [null, '', undefined] }, weekday: String(body.weekday), status: { $in: ['active', 'approved'] }, start_time: { $lt: body.end_time }, end_time: { $gt: body.start_time } };
    const [roomConflict, cohortConflict] = await Promise.all([
      M('classroom_allocations').findOne({ ...overlap, classroom_id: String(room._id) }).lean(),
      M('classroom_allocations').findOne({ ...overlap, department_id: departmentId, academic_year: String(body.academic_year), section: String(body.section) }).lean(),
    ]);
    ensure(!roomConflict, `Schedule conflict: ${room.room_code} is already allocated to ${roomConflict?.department_name || 'another class'} at this time.`, 409);
    ensure(!cohortConflict, `Schedule conflict: ${body.academic_year}, section ${body.section} already has a classroom at this time.`, 409);
    const department = await M('departments').findById(departmentId).select('name').lean();
    ensure(department, 'Selected department was not found.');
    const now = new Date().toISOString();
    const status = user.role === 'hod' ? 'pending' : 'active';
    const allocation = await M('classroom_allocations').create({ classroom_id: String(room._id), department_id: departmentId, department_name: department.name, academic_year: String(body.academic_year), section: String(body.section), weekday: String(body.weekday), booking_date: bookingDate || null, day_order: Number(body.day_order) || 0, start_time: String(body.start_time), end_time: String(body.end_time), period_start: Number(body.period_start) || 0, period_end: Number(body.period_end) || 0, status, created_by: user.id, requested_by: user.role === 'hod' ? user.id : null, requester_name: user.role === 'hod' ? (user.name || user.full_name || user.email) : null, updated_by: user.id, notes: String(body.notes || '').slice(0, 400), created_at: now, updated_at: now });
    await audit(user, user.role === 'hod' ? 'allocation_requested' : 'allocation_created', 'allocation', allocation._id, `${user.role === 'hod' ? 'Requested' : 'Allocated'} ${room.room_code} for ${department.name}, ${body.academic_year}, section ${body.section}.`, { purpose: String(body.notes || '').slice(0, 400) });
    res.status(201).json({ data: clean(allocation) });
  } catch (error) { res.status(error.status || 400).json({ error: error.message }); }
});

router.patch('/allocations/:id', async (req, res) => {
  try {
    const user = req.user; const dept = departmentOf(user);
    ensure(['super_admin', 'campus_admin', 'hod'].includes(user.role), 'Only administrators and HODs can change allocations.', 403);
    const row = await M('classroom_allocations').findById(req.params.id);
    ensure(row, 'Classroom allocation not found.', 404);
    if (['approved', 'rejected'].includes(req.body?.status)) {
      ensure(['campus_admin', 'super_admin'].includes(user.role), 'Only Campus Admin can review classroom booking requests.', 403);
      ensure(row.status === 'pending' && row.requested_by, 'This request is no longer pending.', 409);
      if (req.body.status === 'approved') {
        const conflict = await M('classroom_allocations').findOne({ _id: { $ne: row._id }, classroom_id: row.classroom_id, booking_date: row.booking_date, status: { $in: ['active', 'approved'] }, start_time: { $lt: row.end_time }, end_time: { $gt: row.start_time } }).lean();
        ensure(!conflict, 'This classroom has another approved booking during the requested time.', 409);
      }
      const previousStatus = row.status;
      const result = await M('classroom_allocations').updateOne({ _id: row._id, status: 'pending' }, { $set: { status: req.body.status === 'approved' ? 'active' : 'rejected', updated_by: user.id, updated_at: new Date().toISOString() } });
      ensure(result.modifiedCount === 1, 'This request was already reviewed.', 409);
      await audit(user, `allocation_${req.body.status}`, 'allocation', row._id, `${req.body.status === 'approved' ? 'Approved' : 'Rejected'} classroom request for ${row.department_name}.`, { previous_status: previousStatus });
      row.status = req.body.status === 'approved' ? 'active' : 'rejected'; row.updated_by = user.id;
      return res.json({ data: clean(row) });
    }
    await ensureCampusPermission(user, 'manage_allocations');
    ensure(user.role !== 'hod' || String(row.department_id) === String(dept), 'You can only manage your department allocations.', 403);
    if (req.body?.status === 'cancelled') {
      row.status = 'cancelled'; row.updated_by = user.id; row.updated_at = new Date().toISOString(); await row.save();
      await audit(user, 'allocation_cancelled', 'allocation', row._id, `Cancelled classroom allocation for ${row.department_name}.`);
    }
    res.json({ data: clean(row) });
  } catch (error) { res.status(error.status || 400).json({ error: error.message }); }
});

router.post('/change-requests', async (req, res) => {
  try {
    const user = req.user; const body = req.body || {}; const dept = departmentOf(user);
    ensure(['staff', 'hod'].includes(user.role), 'Only staff and HODs can submit classroom requests.', 403);
    ensure(dept, 'Your account is not assigned to a department.');
    const type = String(body.request_type || 'temporary_change');
    ensure(['temporary_change', 'additional_classroom', 'scheduling_conflict'].includes(type), 'Choose a valid request type.');
    ensure(String(body.reason || '').trim().length >= 5, 'Add a short reason for the request.');
    const roomId = String(body.classroom_id || '');
    if (type !== 'additional_classroom') {
      ensure(roomId && body.requested_date && body.start_time && body.end_time && body.start_time < body.end_time, 'Select the affected classroom, date and a valid time range.');
      const requestedDate = String(body.requested_date);
      ensure(/^\d{4}-\d{2}-\d{2}$/.test(requestedDate), 'Choose a valid request date.');
      const parsedDate = new Date(`${requestedDate}T00:00:00.000Z`);
      ensure(!Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === requestedDate, 'Choose a valid request date.');
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
      ensure(requestedDate >= today, 'Request date cannot be in the past.');
      if (type === 'temporary_change') ensure(String(body.requested_classroom_id || ''), 'Choose the requested replacement classroom.');
    }
    if (roomId) {
      ensure(await M('classrooms').exists({ _id: roomId, is_active: { $ne: false } }), 'The selected classroom is unavailable.');
      ensure(await isAssignedToDepartment(roomId, dept), 'You can only request changes for classrooms assigned to your department.', 403);
    }
    const now = new Date().toISOString();
    const request = await M('classroom_change_requests').create({ request_type: type, requested_by: user.id, requester_name: user.name || user.email, requester_role: user.role, department_id: String(dept), classroom_id: roomId || null, requested_classroom_id: String(body.requested_classroom_id || ''), requested_date: String(body.requested_date || ''), weekday: String(body.weekday || ''), start_time: String(body.start_time || ''), end_time: String(body.end_time || ''), reason: String(body.reason).trim().slice(0, 1200), status: 'pending', reviewed_by: null, reviewer_name: null, reviewed_at: null, review_comment: '', created_at: now, updated_at: now });
    const reviewers = await User.find(type === 'additional_classroom' ? { role: 'campus_admin', is_active: true } : { role: 'hod', is_active: true, $or: [{ department_id: String(dept) }, { academic_department_id: String(dept) }] }).select('_id').lean();
    await notifyUsers(reviewers, 'Classroom request needs review', `${user.name || user.email} submitted a ${type.replaceAll('_', ' ')} request.`);
    await audit(user, 'change_request_submitted', 'change_request', request._id, `Submitted ${type.replaceAll('_', ' ')} request.`);
    res.status(201).json({ data: clean(request) });
  } catch (error) { res.status(error.status || 400).json({ error: error.message }); }
});

router.patch('/change-requests/:id', async (req, res) => {
  try {
    const user = req.user; const dept = departmentOf(user); const body = req.body || {};
    ensure(['hod', 'campus_admin', 'super_admin'].includes(user.role), 'You cannot review classroom requests.', 403); await ensureCampusPermission(user, 'review_requests');
    ensure(['approved', 'rejected'].includes(body.status), 'Choose approve or reject.');
    const request = await M('classroom_change_requests').findById(req.params.id);
    ensure(request, 'Classroom request not found.', 404);
    ensure(request.status === 'pending', 'This classroom request has already been reviewed.', 409);
    if (user.role === 'hod') {
      ensure(String(request.department_id) === String(dept), 'You can review requests from your department only.', 403);
      ensure(request.request_type !== 'additional_classroom', 'Additional classroom requests must be reviewed by Campus Admin.', 403);
    }
    if (request.request_type === 'additional_classroom') ensure(admins.includes(user.role), 'Additional classroom requests require Campus Admin review.', 403);
    if (body.status === 'rejected') ensure(String(body.review_comment || '').trim(), 'Add a reason when rejecting a request.');
    request.status = body.status; request.reviewed_by = user.id; request.reviewer_name = user.name || user.email; request.reviewed_at = new Date().toISOString(); request.review_comment = String(body.review_comment || '').trim().slice(0, 800); request.updated_at = request.reviewed_at; await request.save();
    await notifyUsers([{ _id: request.requested_by }], 'Classroom request update', `Your ${request.request_type.replaceAll('_', ' ')} request was ${request.status}.${request.review_comment ? ` ${request.review_comment}` : ''}`);
    await audit(user, `request_${body.status}`, 'change_request', request._id, `${body.status} ${request.request_type.replaceAll('_', ' ')} request.`);
    res.json({ data: clean(request) });
  } catch (error) { res.status(error.status || 400).json({ error: error.message }); }
});

router.post('/maintenance', async (req, res) => {
  try {
    const user = req.user; const body = req.body || {}; const dept = departmentOf(user);
    ensure(['staff', 'hod', 'campus_admin', 'super_admin'].includes(user.role), 'You cannot submit classroom maintenance requests.', 403);
    const room = await M('classrooms').findById(body.classroom_id).lean(); ensure(room, 'Choose a classroom.');
    const issue = String(body.issue_type || '').trim(); const description = String(body.description || '').trim();
    ensure(issue && description.length >= 5, 'Choose an issue type and describe the problem.');
    const departmentId = admins.includes(user.role) ? String(body.department_id || '') : String(dept || '');
    if (['staff', 'hod'].includes(user.role)) ensure(await isAssignedToDepartment(String(room._id), departmentId), 'You can only report issues for classrooms assigned to your department.', 403);
    const now = new Date().toISOString();
    const report = await M('classroom_maintenance_requests').create({ classroom_id: String(room._id), room_code: room.room_code, room_name: room.name, department_id: departmentId || null, reported_by: user.id, reporter_name: user.name || user.email, reporter_role: user.role, issue_type: issue.slice(0, 80), description: description.slice(0, 1200), priority: ['urgent', 'high', 'medium', 'low'].includes(body.priority) ? body.priority : 'medium', status: 'open', assigned_to: null, resolution_note: '', resolved_by: null, resolved_at: null, created_at: now, updated_at: now });
    const reviewers = await User.find({ role: { $in: ['hod', 'campus_admin'] }, is_active: true, ...(departmentId ? { $or: [{ department_id: departmentId }, { academic_department_id: departmentId }] } : {}) }).select('_id').lean();
    await notifyUsers(reviewers, 'Classroom maintenance reported', `${room.room_code}: ${issue} reported by ${user.name || user.email}.`);
    await audit(user, 'maintenance_reported', 'maintenance', report._id, `Reported ${issue} in ${room.room_code}.`);
    res.status(201).json({ data: clean(report) });
  } catch (error) { res.status(error.status || 400).json({ error: error.message }); }
});

router.patch('/maintenance/:id', async (req, res) => {
  try {
    const user = req.user; const dept = departmentOf(user); const body = req.body || {};
    ensure(['hod', 'campus_admin', 'super_admin'].includes(user.role), 'You cannot update maintenance requests.', 403); await ensureCampusPermission(user, 'review_maintenance');
    const report = await M('classroom_maintenance_requests').findById(req.params.id);
    ensure(report, 'Maintenance request not found.', 404);
    ensure(user.role !== 'hod' || String(report.department_id) === String(dept), 'You can manage maintenance requests from your department only.', 403);
    ensure(['open', 'in_progress', 'resolved', 'closed'].includes(body.status), 'Choose a valid maintenance status.');
    report.status = body.status; report.resolution_note = String(body.resolution_note || report.resolution_note || '').trim().slice(0, 1000); report.resolved_by = ['resolved', 'closed'].includes(body.status) ? user.id : report.resolved_by; report.resolved_at = ['resolved', 'closed'].includes(body.status) ? new Date().toISOString() : report.resolved_at; report.updated_at = new Date().toISOString(); await report.save();
    await notifyUsers([{ _id: report.reported_by }], 'Classroom maintenance update', `${report.room_code}: maintenance request is now ${report.status}.${report.resolution_note ? ` ${report.resolution_note}` : ''}`);
    await audit(user, `maintenance_${body.status}`, 'maintenance', report._id, `Updated ${report.room_code} maintenance status to ${body.status}.`);
    res.json({ data: clean(report) });
  } catch (error) { res.status(error.status || 400).json({ error: error.message }); }
});

router.put('/settings', async (req, res) => {
  try {
    ensure(req.user.role === 'super_admin', 'Only Super Admin can configure classroom policies.', 403);
    const incoming = req.body || {};
    const settings = { default_period_minutes: Number(incoming.default_period_minutes), conflict_policy: String(incoming.conflict_policy || 'prevent'), campus_admin_permissions: { ...defaultCampusAdminPermissions, ...(incoming.campus_admin_permissions || {}) } };
    ensure(Number.isInteger(settings.default_period_minutes) && settings.default_period_minutes >= 30 && settings.default_period_minutes <= 180, 'Class period length must be between 30 and 180 minutes.');
    ensure(['prevent', 'warn'].includes(settings.conflict_policy), 'Choose a valid conflict policy.');
    const now = new Date().toISOString();
    const saved = await M('classroom_settings').findOneAndUpdate({ setting_key: 'platform' }, { $set: { settings, updated_by: req.user.id, updated_at: now }, $setOnInsert: { setting_key: 'platform', created_at: now } }, { returnDocument: 'after', upsert: true });
    await audit(req.user, 'settings_updated', 'settings', 'platform', 'Updated system-wide classroom settings.', settings);
    res.json({ data: clean(saved) });
  } catch (error) { res.status(error.status || 400).json({ error: error.message }); }
});

export default router;
