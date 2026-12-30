import { Router } from 'express';
import { modelFor } from '../models/Record.js';
import { readHelpConversation } from '../services/appHelpTopics.js';
import { answerAppHelp } from '../services/aiAssistant.js';
import { scopeFor } from './data.js';

const router = Router();
const hasRecordAccess = {
  complaints: ['student', 'hod', 'staff', 'maintenance', 'campus_admin', 'super_admin'],
  gatePass: ['student', 'hod', 'staff', 'campus_admin', 'super_admin'],
  events: ['student', 'hod', 'staff', 'campus_admin', 'super_admin', 'event_coordinator'],
  halls: ['hod', 'staff', 'campus_admin', 'super_admin'],
};

async function lookup(user, { topic, code }) {
  if (!hasRecordAccess[topic]?.includes(user.role)) return undefined;
  const scoped = (collection, fields, sort, filter = {}) => modelFor(collection)
    .find({ ...scopeFor(user, collection), ...filter }).select(`-_id ${fields}`).sort(sort).limit(4).lean();
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' });
  if (topic === 'complaints') {
    const filter = code ? { code: new RegExp(`^${code}$`, 'i') } : {};
    return scoped('complaints', 'code category status created_at', { created_at: -1 }, filter);
  }
  if (topic === 'gatePass') {
    return scoped('gate_pass_requests', 'departure_at expected_return_at status exit_verified_at return_verified_at', { created_at: -1 });
  }
  if (topic === 'events') {
    return scoped('events', 'title category event_date start_time end_time status', { event_date: 1, start_time: 1 }, {
      status: 'approved', published: { $ne: false }, event_date: { $gte: today },
    });
  }
  if (topic === 'halls') {
    return scoped('campus_halls', 'name location capacity', { name: 1 }, { is_active: { $ne: false } });
  }
  return undefined;
}

router.post('/chat', async (req, res, next) => {
  try {
    const conversation = readHelpConversation(req.body || {});
    const records = await lookup(req.user, conversation);
    const result = await answerAppHelp({ role: req.user.role, conversation, records });
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
});

export default router;
