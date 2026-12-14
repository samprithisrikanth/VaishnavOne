import { Router } from 'express';
import { modelFor } from '../models/Record.js';

const router = Router();
const hallManagementRoles = new Set([
  'super_admin',
  'campus_admin',
  'hod',
  'staff',
  'event_coordinator',
]);

router.get('/availability/halls', async (req, res) => {
  try {
    if (!hallManagementRoles.has(req.user.role)) {
      return res.status(403).json({ error: 'Not authorized to check hall availability.' });
    }

    const { date, start, end } = req.query;
    if (!date || !start || !end || String(end) <= String(start)) {
      return res.status(400).json({ error: 'Provide date and a valid time range.' });
    }

    const halls = await modelFor('campus_halls')
      .find({ is_active: { $ne: false } })
      .lean();
    const bookings = await modelFor('hall_bookings')
      .find({
        booking_date: String(date),
        status: { $in: ['approved', 'pending'] },
        start_time: { $lt: String(end) },
        end_time: { $gt: String(start) },
      })
      .select('hall_id status start_time end_time')
      .lean();

    return res.json({
      data: halls.map((hall) => ({
        id: String(hall._id),
        name: hall.name,
        capacity: hall.capacity,
        location: hall.location,
        available: !bookings.some((booking) => booking.hall_id === String(hall._id)),
        pendingConflict: bookings.some(
          (booking) => booking.hall_id === String(hall._id) && booking.status === 'pending',
        ),
      })),
    });
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }
});

export default router;
