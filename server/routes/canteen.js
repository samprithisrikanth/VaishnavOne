import { Router } from 'express';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';
import bcrypt from 'bcryptjs';
import { publishNotification } from '../services/liveNotifications.js';

const router = Router();
const outletsSeed = [
  { name: 'Main Canteen', slug: 'main-canteen', location: 'Media Block', categories: ['Food', 'Snacks', 'Drinks & Juices'] },
  { name: 'Campus Bites', slug: 'cafeteria', location: 'Garden Block', categories: ['Snacks'] },
  { name: 'Foodies Gram', slug: 'foodies-gram', location: 'Smart Block', categories: ['Snacks'] },
];
const mainCanteenDemoMenu = [
  ['chilli-parotta', 'Chilli Parotta', 'Food', 40, '/canteen/chilli parotta.png'], ['lemon-rice', 'Lemon Rice', 'Food', 40, '/canteen/lemon rice.png'],
  ['curd-rice', 'Curd Rice', 'Food', 35, '/canteen/curd rice.png'], ['veg-biryani', 'Veg Biryani', 'Food', 70, '/canteen/Veg Biryani.png'],
  ['tomato-rice', 'Tomato Rice', 'Food', 40, '/canteen/tomato rice.png'], ['idli', 'Idli (2 pieces)', 'Food', 20, '/canteen/idli.png'],
  ['dosa', 'Dosa', 'Food', 35, '/canteen/dosa.png'], ['pongal', 'Pongal', 'Food', 40, '/canteen/pongal.png'],
  ['veg-puff', 'Veg Puff', 'Snacks', 20, '/canteen/veg puff.png'],
  ['samosa', 'Samosa', 'Snacks', 15, '/canteen/samosa.png'],
  ['onion-samosa', 'Onion Samosa', 'Snacks', 12, '/canteen/onion samosa.png'],
  ['veg-sandwich', 'Veg Sandwich', 'Snacks', 35, '/canteen/veg sandwich.png'],
  ['masala-vada', 'Masala Vada', 'Snacks', 15, '/canteen/masala_vadai.png'],
  ['pani-puri', 'Pani Puri', 'Snacks', 35, '/canteen/panipuri.png'],
  ['maggi', 'Maggi', 'Snacks', 40, '/canteen/maggi.png'],
  ['fresh-lime-juice', 'Fresh Lime Juice', 'Drinks & Juices', 25, '/canteen/fresh_lime_juice.png'],
  ['watermelon-juice', 'Watermelon Juice', 'Drinks & Juices', 35, '/canteen/watermelon_juice.png'],
  ['mango-juice', 'Mango Juice', 'Drinks & Juices', 40, '/canteen/mango_juice.png'],
  ['cold-coffee', 'Cold Coffee', 'Drinks & Juices', 45, '/canteen/Cold-Coffee.png'],
  ['rose-milk', 'Rose Milk', 'Drinks & Juices', 30, '/canteen/rosemilk.png'],
  ['grape-juice', 'Grape Juice', 'Drinks & Juices', 40, '/canteen/grape juice.png'],
  ['avocado-juice', 'Avocado Juice', 'Drinks & Juices', 60, '/canteen/avacado juice.png'],
  ['pineapple-juice', 'Pineapple Juice', 'Drinks & Juices', 40, '/canteen/pineapple_juice.png'],
  ['apple-juice', 'Apple Juice', 'Drinks & Juices', 30, '/canteen/apple_juice.png'],
];
const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const allow = (...roles) => (req, res, next) => roles.includes(req.user?.role) ? next() : res.status(403).json({ error: 'You do not have permission to perform this action.' });
const clean = (doc) => { const row = doc?.toObject ? doc.toObject() : { ...doc }; if (!row) return row; row.id = String(row._id); delete row._id; delete row.__v; return row; };
const text = (v, max = 180) => String(v ?? '').trim().slice(0, max);
const money = (v) => Number(Number(v).toFixed(2));
const assignedOutlet = (req, outlet) => req.user.role !== 'canteen_staff' || req.user.canteen_outlet_id === outlet.slug || ['cafeteria', 'foodies-gram'].includes(outlet.slug);
const orderBelongsToStaffOutlet = async (req, order) => {
  if (req.user.role !== 'canteen_staff') return true;
  const outlet = await modelFor('canteen_outlets').findById(order.outlet_id).select('slug').lean();
  return Boolean(outlet && assignedOutlet(req, outlet));
};
async function audit(req, action, targetId, summary, outletId = '') {
  const now = new Date().toISOString();
  await modelFor('canteen_audit_logs').create({ action, actor_id: req.user.id, actor_name: req.user.full_name || req.user.name || req.user.email, actor_role: req.user.role, target_id: String(targetId || ''), outlet_id: String(outletId || ''), summary: text(summary, 500), created_at: now, updated_at: now });
}
async function notifyUsers(userIds, title, message, timestamp = new Date().toISOString()) {
  if (!userIds.length) return;
  const records = await modelFor('event_notifications').insertMany(userIds.map((userId) => ({ user_id: String(userId), title, message, is_read: false, created_at: timestamp, updated_at: timestamp })));
  records.forEach((record) => publishNotification(String(record.user_id), clean(record)));
}

export async function seedCanteenOutlets() {
  const Outlet = modelFor('canteen_outlets');
  const now = new Date().toISOString();
  await Outlet.bulkWrite(outletsSeed.map((outlet) => {
    const { categories, ...details } = outlet;
    return { updateOne: { filter: { slug: outlet.slug }, update: { $set: { ...details, categories }, $setOnInsert: { status: 'active', is_active: true, created_at: now, updated_at: now } }, upsert: true } };
  }));
  const outlets = await Outlet.find({ slug: { $in: outletsSeed.map(({ slug }) => slug) } }).lean();
  const outletsBySlug = new Map(outlets.map((outlet) => [outlet.slug, outlet]));
  const main = outletsBySlug.get('main-canteen');
  if (!main) throw new Error('Main Canteen outlet could not be initialized.');
  const MenuItem = modelFor('canteen_menu_items');
  const menuOperations = [];
  for (const [slug, name, category, price, image_url = ''] of mainCanteenDemoMenu) {
    menuOperations.push({ updateOne: { filter: { _id: `demo-canteen-${slug}` }, update: { $set: { image_url }, $setOnInsert: { _id: `demo-canteen-${slug}`, outlet_id: String(main._id), name, category, price, description: '', is_available: true, status: 'active', created_by: 'system-demo-seed', created_at: now, updated_at: now } }, upsert: true } });
  }
  const outletSnacks = [
    ['veg-puff', 'Veg Puff', 20],
    ['samosa', 'Samosa', 15],
    ['onion-samosa', 'Onion Samosa', 12],
    ['veg-sandwich', 'Veg Sandwich', 35],
    ['masala-vada', 'Masala Vada', 15],
    ['pani-puri', 'Pani Puri', 35],
    ['maggi', 'Maggi', 40],
  ];
  const mainSnackImages = new Map(mainCanteenDemoMenu.filter(([, , category]) => category === 'Snacks').map(([slug, , , , imageUrl]) => [slug, imageUrl || '']));
  for (const outletSlug of ['cafeteria', 'foodies-gram']) {
    const outlet = outletsBySlug.get(outletSlug);
    if (!outlet) throw new Error(`Canteen outlet ${outletSlug} could not be initialized.`);
    for (const [slug, name, price] of outletSnacks) {
      const image_url = mainSnackImages.get(slug) || '';
      menuOperations.push({ updateOne: { filter: { _id: `demo-canteen-${outletSlug}-${slug}` }, update: { $set: { image_url }, $setOnInsert: { _id: `demo-canteen-${outletSlug}-${slug}`, outlet_id: String(outlet._id), name, category: 'Snacks', price, description: '', is_available: true, status: 'active', created_by: 'system-demo-seed', created_at: now, updated_at: now } }, upsert: true } });
    }
  }
  if (menuOperations.length) await MenuItem.bulkWrite(menuOperations, { ordered: false });
}

router.get('/outlets', asyncRoute(async (req, res) => {
  const filter = ['campus_admin', 'super_admin'].includes(req.user.role) && req.query.include_inactive === 'true' ? {} : { is_active: true, status: 'active' };
  res.json({ data: (await modelFor('canteen_outlets').find(filter).sort({ name: 1 }).lean()).map(clean) });
}));

router.get('/announcements', allow('student', 'staff', 'hod', 'campus_admin', 'super_admin', 'canteen_staff'), asyncRoute(async (req, res) => {
  const role = req.user.role;
  const filter = {};
  if (role === 'canteen_staff') {
    const outlet = await modelFor('canteen_outlets').findOne({ slug: req.user.canteen_outlet_id }).select('_id name').lean();
    if (!outlet) return res.status(403).json({ error: 'This canteen account has no assigned outlet.' });
    filter.outlet_id = String(outlet._id);
  } else if (['student', 'staff', 'hod'].includes(role)) {
    filter.status = 'approved';
    const outletId = text(req.query.outlet_id, 100);
    if (outletId) filter.outlet_id = outletId;
  } else if (req.query.outlet_id) filter.outlet_id = text(req.query.outlet_id, 100);
  const rows = await modelFor('canteen_announcements').find(filter).sort({ created_at: -1 }).limit(500).lean();
  res.json({ data: rows.map(clean) });
}));

router.post('/announcements', allow('canteen_staff'), asyncRoute(async (req, res) => {
  const title = text(req.body?.title, 180), message = text(req.body?.message, 3000);
  if (!title || !message) return res.status(400).json({ error: 'Enter an announcement title and message.' });
  const outlet = await modelFor('canteen_outlets').findOne({ slug: req.user.canteen_outlet_id, is_active: true }).lean();
  if (!outlet) return res.status(403).json({ error: 'This canteen account has no active assigned outlet.' });
  const timestamp = new Date().toISOString();
  const announcement = await modelFor('canteen_announcements').create({ outlet_id: String(outlet._id), outlet_name: outlet.name, title, message, status: 'pending', submitted_by: req.user.id, submitted_by_name: req.user.full_name || req.user.name || 'Canteen Staff', created_at: timestamp, updated_at: timestamp });
  const admins = await User.find({ role: 'campus_admin', is_active: { $ne: false } }).select('_id').lean();
  await notifyUsers(admins.map((admin) => admin._id), 'Canteen announcement awaiting approval', `${outlet.name}: ${title} was submitted by canteen staff.`, timestamp);
  res.status(201).json({ data: clean(announcement) });
}));

router.patch('/announcements/:id/review', allow('campus_admin'), asyncRoute(async (req, res) => {
  const decision = text(req.body?.decision, 20);
  if (!['approve', 'reject'].includes(decision)) return res.status(400).json({ error: 'Choose approve or reject.' });
  const timestamp = new Date().toISOString();
  const announcement = await modelFor('canteen_announcements').findOneAndUpdate(
    { _id: req.params.id, status: 'pending' },
    { $set: { status: decision === 'approve' ? 'approved' : 'rejected', reviewed_by: req.user.id, reviewed_by_name: req.user.full_name || req.user.name || 'Campus Admin', review_remarks: text(req.body?.remarks, 500), reviewed_at: timestamp, updated_at: timestamp } },
    { new: true },
  );
  if (!announcement) return res.status(409).json({ error: 'This canteen announcement has already been reviewed or no longer exists.' });
  if (decision === 'approve') {
    const recipients = await User.find({ role: { $in: ['student', 'staff', 'hod'] }, is_active: { $ne: false } }).select('_id').lean();
    await notifyUsers(recipients.map((recipient) => recipient._id), `Canteen announcement: ${announcement.title}`, `${announcement.outlet_name}: an approved announcement is now available in the Canteen module.`, timestamp);
  } else {
    await notifyUsers([announcement.submitted_by], 'Canteen announcement not approved', `${announcement.title}${announcement.review_remarks ? `: ${announcement.review_remarks}` : '.'}`, timestamp);
  }
  res.json({ data: clean(announcement) });
}));

router.post('/outlets', allow('campus_admin', 'super_admin'), asyncRoute(async (req, res) => {
  const name = text(req.body?.name, 120), slug = text(req.body?.slug, 80).toLowerCase().replace(/[^a-z0-9-]/g, '-'), location = text(req.body?.location, 160);
  const categories = Array.isArray(req.body?.categories) ? req.body.categories.map((item) => text(item, 60)).filter(Boolean) : [];
  if (!name || !slug || !location || !categories.length) return res.status(400).json({ error: 'Outlet name, unique slug, location and at least one category are required.' });
  if (await modelFor('canteen_outlets').exists({ slug })) return res.status(409).json({ error: 'An outlet with this slug already exists.' });
  const now = new Date().toISOString();
  const outlet = await modelFor('canteen_outlets').create({ name, slug, location, categories, status: 'active', is_active: true, created_at: now, updated_at: now });
  await audit(req, 'outlet_created', outlet._id, `Created outlet ${name}`);
  res.status(201).json({ data: clean(outlet) });
}));

router.patch('/outlets/:outletId', allow('campus_admin', 'super_admin'), asyncRoute(async (req, res) => {
  const outlet = await modelFor('canteen_outlets').findOne({ $or: [{ _id: req.params.outletId }, { slug: req.params.outletId }] });
  if (!outlet) return res.status(404).json({ error: 'Canteen outlet not found.' });
  for (const key of ['name', 'location']) if (req.body?.[key] !== undefined) outlet[key] = text(req.body[key], key === 'name' ? 120 : 160);
  if (req.body?.categories !== undefined) {
    if (!Array.isArray(req.body.categories) || !req.body.categories.length) return res.status(400).json({ error: 'At least one outlet category is required.' });
    outlet.categories = req.body.categories.map((item) => text(item, 60)).filter(Boolean);
  }
  if (req.body?.is_active !== undefined) { outlet.is_active = Boolean(req.body.is_active); outlet.status = outlet.is_active ? 'active' : 'inactive'; }
  outlet.updated_at = new Date().toISOString(); await outlet.save();
  await audit(req, outlet.is_active ? 'outlet_updated' : 'outlet_deactivated', outlet._id, `Updated outlet ${outlet.name}`);
  res.json({ data: clean(outlet) });
}));

router.get('/admin/reports', allow('campus_admin', 'super_admin'), asyncRoute(async (req, res) => {
  const now = new Date();
  const period = ['day', 'week', 'month'].includes(req.query.period) ? req.query.period : 'day';
  const indiaStart = new Date(now.getTime() + 330 * 60 * 1000); indiaStart.setUTCHours(0, 0, 0, 0);
  if (period === 'week') indiaStart.setUTCDate(indiaStart.getUTCDate() - 6);
  if (period === 'month') indiaStart.setUTCDate(1);
  const start = new Date(indiaStart.getTime() - 330 * 60 * 1000);
  const outlets = await modelFor('canteen_outlets').find({}).select('_id name slug is_active').sort({ name: 1 }).lean();
  const outletIds = outlets.map((row) => String(row._id));
  const orders = await modelFor('canteen_orders').find({ outlet_id: { $in: outletIds }, created_at: { $gte: start.toISOString() } }).sort({ created_at: -1 }).limit(5000).lean();
  const rows = outlets.map((outlet) => {
    const scoped = orders.filter((order) => order.outlet_id === String(outlet._id));
    const paid = scoped.filter((order) => order.payment_status === 'confirmed');
    return { outlet_id: String(outlet._id), outlet_name: outlet.name, active: outlet.is_active !== false, orders: scoped.length, pending: scoped.filter((order) => ['new_order', 'pending_approval', 'pending_payment'].includes(order.order_status)).length, completed: scoped.filter((order) => order.order_status === 'completed').length, cash: paid.filter((order) => order.payment_method === 'cash').reduce((sum, order) => sum + Number(order.total_amount || 0), 0), upi: paid.filter((order) => order.payment_method === 'upi').reduce((sum, order) => sum + Number(order.total_amount || 0), 0), sales: paid.reduce((sum, order) => sum + Number(order.total_amount || 0), 0) };
  });
  res.json({ data: { period, from: start.toISOString(), to: now.toISOString(), orders: orders.length, sales: rows.reduce((sum, row) => sum + row.sales, 0), cash: rows.reduce((sum, row) => sum + row.cash, 0), upi: rows.reduce((sum, row) => sum + row.upi, 0), outlets: rows } });
}));

router.get('/admin/feedback', allow('campus_admin', 'super_admin'), asyncRoute(async (_req, res) => {
  const rows = await modelFor('service_feedback').find({ service: 'canteen' }).sort({ created_at: -1 }).limit(500).lean();
  const complaints = await modelFor('complaints').find({ $or: [{ category: /canteen/i }, { location: /canteen/i }, { title: /canteen/i }] }).sort({ created_at: -1 }).limit(500).lean();
  const submitterIds = [...new Set(complaints.map((row) => row.submitted_by).filter(Boolean))];
  const submitters = await User.find({ _id: { $in: submitterIds } }).select('full_name').lean();
  const names = new Map(submitters.map((row) => [String(row._id), row.full_name]));
  res.json({ data: { feedback: rows.map(clean), complaints: complaints.map((row) => ({ ...clean(row), student_name: names.get(String(row.submitted_by)) || 'Student' })) } });
}));

router.get('/admin/audit', allow('super_admin'), asyncRoute(async (_req, res) => {
  const rows = await modelFor('canteen_audit_logs').find({}).sort({ created_at: -1 }).limit(500).lean();
  res.json({ data: rows.map(clean) });
}));

router.get('/admin/payments', allow('campus_admin', 'super_admin'), asyncRoute(async (_req, res) => {
  const rows = await modelFor('canteen_orders').find({}).sort({ created_at: -1 }).limit(1500).lean();
  const outlets = await modelFor('canteen_outlets').find({}).select('name').lean();
  const names = new Map(outlets.map((row) => [String(row._id), row.name]));
  res.json({ data: rows.map((row) => ({ ...clean(row), outlet_name: row.outlet_name || names.get(row.outlet_id) || 'Unknown outlet' })) });
}));

router.get('/admin/settings', allow('campus_admin', 'super_admin'), asyncRoute(async (_req, res) => {
  const row = await modelFor('canteen_settings').findOne({ setting_key: 'platform' }).lean();
  res.json({ data: row ? clean(row) : { orders_enabled: true, cash_enabled: true, upi_enabled: true } });
}));

router.patch('/admin/settings', allow('super_admin'), asyncRoute(async (req, res) => {
  const fields = {};
  for (const key of ['orders_enabled', 'cash_enabled', 'upi_enabled']) if (req.body?.[key] !== undefined) fields[key] = Boolean(req.body[key]);
  if (!Object.keys(fields).length) return res.status(400).json({ error: 'Provide at least one canteen setting.' });
  const now = new Date().toISOString();
  const row = await modelFor('canteen_settings').findOneAndUpdate({ setting_key: 'platform' }, { $set: { ...fields, updated_by: req.user.id, updated_at: now }, $setOnInsert: { created_at: now } }, { new: true, upsert: true, setDefaultsOnInsert: true });
  await audit(req, 'settings_updated', 'platform', `Updated canteen settings: ${Object.keys(fields).join(', ')}`);
  res.json({ data: clean(row) });
}));

router.get('/admin/staff', allow('campus_admin', 'super_admin'), asyncRoute(async (_req, res) => {
  const rows = await User.find({ role: 'canteen_staff' }).select('full_name email canteen_outlet_id is_active created_at').sort({ full_name: 1 }).lean();
  res.json({ data: rows.map((row) => ({ id: String(row._id), full_name: row.full_name, email: row.email, canteen_outlet_id: row.canteen_outlet_id, is_active: row.is_active })) });
}));

router.post('/admin/staff', allow('campus_admin', 'super_admin'), asyncRoute(async (req, res) => {
  const email = text(req.body?.email, 180).toLowerCase(), fullName = text(req.body?.full_name, 120), password = String(req.body?.password || ''), outletSlug = text(req.body?.canteen_outlet_id, 80);
  if (!email || !fullName || password.length < 8 || !await modelFor('canteen_outlets').exists({ slug: outletSlug, is_active: true })) return res.status(400).json({ error: 'Enter a name, valid email, password of at least 8 characters, and active outlet.' });
  if (await User.exists({ email })) return res.status(409).json({ error: 'An account with this email already exists.' });
  const user = await User.create({ full_name: fullName, email, password_hash: await bcrypt.hash(password, 12), role: 'canteen_staff', canteen_outlet_id: outletSlug });
  await audit(req, 'staff_created', user._id, `Created canteen staff account for ${email}`, outletSlug);
  res.status(201).json({ data: { id: String(user._id), full_name: user.full_name, email: user.email, canteen_outlet_id: user.canteen_outlet_id, is_active: true } });
}));

router.patch('/admin/staff/:staffId', allow('campus_admin', 'super_admin'), asyncRoute(async (req, res) => {
  const user = await User.findOne({ _id: req.params.staffId, role: 'canteen_staff' });
  if (!user) return res.status(404).json({ error: 'Canteen staff account not found.' });
  if (req.body?.canteen_outlet_id !== undefined) {
    const slug = text(req.body.canteen_outlet_id, 80);
    if (!await modelFor('canteen_outlets').exists({ slug, is_active: true })) return res.status(400).json({ error: 'Choose an active outlet.' });
    user.canteen_outlet_id = slug;
  }
  if (req.body?.is_active !== undefined) user.is_active = Boolean(req.body.is_active);
  user.updated_at = new Date().toISOString(); await user.save();
  await audit(req, 'staff_updated', user._id, `Updated canteen staff account ${user.email}`, user.canteen_outlet_id);
  res.json({ data: { id: String(user._id), full_name: user.full_name, email: user.email, canteen_outlet_id: user.canteen_outlet_id, is_active: user.is_active } });
}));

router.get('/outlets/:outletId/menu', asyncRoute(async (req, res) => {
  const outlet = await modelFor('canteen_outlets').findOne({ $or: [{ _id: req.params.outletId }, { slug: req.params.outletId }], is_active: true, status: 'active' }).lean();
  if (!outlet) return res.status(404).json({ error: 'Canteen outlet not found.' });
  if (!assignedOutlet(req, outlet)) return res.status(403).json({ error: 'You can only access your assigned outlet.' });
  const items = await modelFor('canteen_menu_items').find({ outlet_id: String(outlet._id), status: 'active' }).sort({ category: 1, name: 1 }).lean();
  const displayItems = items.map((item) => {
    const row = clean(item);
    const storedImage = String(row.image_url || '');
    const relative = storedImage.replace(/^\/?(?:uploads\/)?canteen-menu\//, '');
    const privateUpload = Boolean(storedImage && relative !== storedImage && !storedImage.startsWith('http'));
    if (privateUpload) {
      const expires = Math.floor(Date.now() / 1000) + 600;
      const signature = createHmac('sha256', process.env.JWT_SECRET).update(`canteen-menu/${relative}:${expires}:${req.user.id}`).digest('hex');
      const encoded = relative.split('/').map(encodeURIComponent).join('/');
      row.image_display_url = `${req.protocol}://${req.get('host')}/uploads/canteen-menu/${encoded}?expires=${expires}&uid=${encodeURIComponent(req.user.id)}&sig=${signature}`;
    }
    return row;
  });
  res.json({ data: { outlet: clean(outlet), items: displayItems } });
}));

router.post('/outlets/:outletId/menu', allow('super_admin', 'campus_admin', 'canteen_manager', 'canteen_staff'), asyncRoute(async (req, res) => {
  const outlet = await modelFor('canteen_outlets').findOne({ $or: [{ _id: req.params.outletId }, { slug: req.params.outletId }], is_active: true, status: 'active' }).lean();
  if (!outlet) return res.status(404).json({ error: 'Canteen outlet not found.' });
  if (!assignedOutlet(req, outlet)) return res.status(403).json({ error: 'You can only manage your assigned outlet.' });
  const { name, description, category } = req.body || {};
  const price = money(req.body?.price);
  const allowedCategories = outlet.categories || [];
  if (!text(name, 120) || !Number.isFinite(price) || price <= 0 || !allowedCategories.includes(text(category, 60))) return res.status(400).json({ error: 'Enter a name, valid positive price, and category supported by this outlet.' });
  const now = new Date().toISOString();
  const item = await modelFor('canteen_menu_items').create({ outlet_id: String(outlet._id), name: text(name, 120), description: text(description, 800), category: text(category, 60), price, image_url: text(req.body.image_url, 500), is_available: req.body.is_available !== false, status: 'active', created_by: req.user.id, created_at: now, updated_at: now });
  await audit(req, 'menu_item_created', item._id, `Added ${item.name} to ${outlet.name}`, String(outlet._id));
  res.status(201).json({ data: clean(item) });
}));

router.patch('/outlets/:outletId/menu/:itemId', allow('super_admin', 'campus_admin', 'canteen_manager', 'canteen_staff'), asyncRoute(async (req, res) => {
  const outlet = await modelFor('canteen_outlets').findOne({ $or: [{ _id: req.params.outletId }, { slug: req.params.outletId }], is_active: true, status: 'active' }).lean();
  if (!outlet) return res.status(404).json({ error: 'Canteen outlet not found.' });
  if (!assignedOutlet(req, outlet)) return res.status(403).json({ error: 'You can only manage your assigned outlet.' });
  const item = await modelFor('canteen_menu_items').findOne({ _id: req.params.itemId, outlet_id: String(outlet._id), status: 'active' });
  if (!item) return res.status(404).json({ error: 'Menu item not found for this outlet.' });
  const body = req.body || {};
  if (body.name !== undefined) item.name = text(body.name, 120);
  if (body.description !== undefined) item.description = text(body.description, 800);
  if (body.category !== undefined) {
    const category = text(body.category, 60);
    if (!(outlet.categories || []).includes(category)) return res.status(400).json({ error: 'Category is not supported by this outlet.' });
    item.category = category;
  }
  if (body.price !== undefined) { const price = money(body.price); if (!Number.isFinite(price) || price <= 0) return res.status(400).json({ error: 'Price must be greater than zero.' }); item.price = price; }
  if (body.image_url !== undefined) item.image_url = text(body.image_url, 500);
  if (body.is_available !== undefined) item.is_available = Boolean(body.is_available);
  item.updated_by = req.user.id; item.updated_at = new Date().toISOString(); await item.save();
  await audit(req, 'menu_item_updated', item._id, `Updated ${item.name} in ${outlet.name}`, String(outlet._id));
  res.json({ data: clean(item) });
}));

router.delete('/outlets/:outletId/menu/:itemId', allow('super_admin', 'campus_admin', 'canteen_manager', 'canteen_staff'), asyncRoute(async (req, res) => {
  const outlet = await modelFor('canteen_outlets').findOne({ $or: [{ _id: req.params.outletId }, { slug: req.params.outletId }], is_active: true, status: 'active' }).lean();
  if (!outlet) return res.status(404).json({ error: 'Canteen outlet not found.' });
  if (!assignedOutlet(req, outlet)) return res.status(403).json({ error: 'You can only manage your assigned outlet.' });
  const item = await modelFor('canteen_menu_items').findOneAndUpdate({ _id: req.params.itemId, outlet_id: String(outlet._id), status: 'active' }, { $set: { status: 'inactive', is_available: false, updated_by: req.user.id, updated_at: new Date().toISOString() } }, { new: true });
  if (!item) return res.status(404).json({ error: 'Menu item not found for this outlet.' });
  await audit(req, 'menu_item_removed', item._id, `Removed ${item.name} from ${outlet.name}`, String(outlet._id));
  res.json({ data: clean(item) });
}));

router.post('/orders', allow('student', 'staff', 'hod'), asyncRoute(async (req, res) => {
  const { outlet_id: outletId, items: requestedItems, payment_method: paymentMethod } = req.body || {};
  const settings = await modelFor('canteen_settings').findOne({ setting_key: 'platform' }).lean();
  if (settings?.orders_enabled === false) return res.status(403).json({ error: 'Canteen pre-orders are temporarily paused.' });
  if (paymentMethod === 'cash' && settings?.cash_enabled === false) return res.status(403).json({ error: 'Cash payment is currently unavailable.' });
  if (paymentMethod === 'upi' && settings?.upi_enabled === false) return res.status(403).json({ error: 'UPI payment is currently unavailable.' });
  if (!Array.isArray(requestedItems) || !requestedItems.length || requestedItems.length > 30 || !['cash', 'upi'].includes(paymentMethod)) return res.status(400).json({ error: 'Provide menu items and choose cash or UPI payment.' });
  const outlet = await modelFor('canteen_outlets').findOne({ $or: [{ _id: text(outletId) }, { slug: text(outletId) }], is_active: true, status: 'active' }).lean();
  if (!outlet) return res.status(404).json({ error: 'Canteen outlet not found.' });
  const quantities = new Map();
  for (const row of requestedItems) { const id = text(row?.menu_item_id, 100), qty = Number(row?.quantity); if (!id || !Number.isInteger(qty) || qty < 1 || qty > 50) return res.status(400).json({ error: 'Each item must have a valid menu item and quantity.' }); quantities.set(id, (quantities.get(id) || 0) + qty); }
  const menu = await modelFor('canteen_menu_items').find({ _id: { $in: [...quantities.keys()] }, outlet_id: String(outlet._id), status: 'active', is_available: true }).lean();
  if (menu.length !== quantities.size) return res.status(409).json({ error: 'One or more selected items are unavailable. Refresh the menu and try again.' });
  const orderItems = menu.map((item) => ({ menu_item_id: String(item._id), name: item.name, quantity: quantities.get(String(item._id)), unit_price: item.price, line_total: money(item.price * quantities.get(String(item._id))) }));
  const amount = money(orderItems.reduce((sum, item) => sum + item.line_total, 0));
  const now = new Date().toISOString(), orderId = randomUUID(), pickupCode = randomBytes(5).toString('hex').toUpperCase();
  const student = await User.findById(req.user.id).select('full_name email role').lean();
  if (!student) return res.status(404).json({ error: 'Your account details could not be loaded.' });
  const customerGroup = ['staff', 'hod'].includes(student.role) ? 'faculty' : 'student';
  const paymentStatus = paymentMethod === 'cash' ? 'awaiting_cash' : 'pending_verification';
  const order = await modelFor('canteen_orders').create({ _id: orderId, order_number: `CN-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`, outlet_id: String(outlet._id), outlet_name: outlet.name, customer_group: customerGroup, student_id: req.user.id, student_name: student.full_name, student_email: student.email, items: orderItems, total_amount: amount, payment_method: paymentMethod, payment_status: paymentStatus, order_status: 'new_order', pickup_code: pickupCode, created_at: now, updated_at: now });
  await modelFor('canteen_payments').create({ order_id: orderId, student_id: req.user.id, method: paymentMethod, amount, status: paymentStatus, ...(paymentMethod === 'upi' ? { provider: 'manual_upi_verification' } : {}), created_at: now, updated_at: now });
  await audit(req, 'order_created', orderId, `${customerGroup === 'faculty' ? 'Faculty member' : 'Student'} placed ${paymentMethod.toUpperCase()} order ${order.order_number}`, String(outlet._id));
  res.status(201).json({ data: clean(order) });
}));

router.get('/orders/mine', allow('student', 'staff', 'hod'), asyncRoute(async (req, res) => {
  const orders = await modelFor('canteen_orders').find({ student_id: req.user.id }).sort({ created_at: -1 }).limit(100).lean();
  const outletIds = [...new Set(orders.map((order) => order.outlet_id))];
  const outlets = await modelFor('canteen_outlets').find({ _id: { $in: outletIds } }).select('name').lean();
  const outletNames = new Map(outlets.map((outlet) => [String(outlet._id), outlet.name]));
  res.json({ data: orders.map((order) => ({ ...clean(order), outlet_name: order.outlet_name || outletNames.get(String(order.outlet_id)) || 'Campus outlet' })) });
}));

router.delete('/orders/:orderId', allow('student'), asyncRoute(async (req, res) => {
  const order = await modelFor('canteen_orders').findOneAndDelete({
    _id: req.params.orderId,
    student_id: req.user.id,
    order_status: 'new_order',
    payment_status: { $in: ['awaiting_cash', 'pending_verification'] },
    staff_approved_at: null,
    upi_transaction_id: { $in: [null, ''] },
  });
  if (!order) return res.status(409).json({ error: 'Only your unapproved order with no submitted or confirmed payment can be deleted.' });
  await modelFor('canteen_payments').deleteOne({ order_id: String(order._id), status: { $in: ['awaiting_cash', 'pending_verification'] } });
  await audit(req, 'order_deleted', order._id, `Student deleted unapproved order ${order.order_number}`, order.outlet_id);
  res.json({ message: 'Order deleted.' });
}));

router.get('/orders', allow('canteen_manager', 'canteen_staff', 'campus_admin', 'super_admin'), asyncRoute(async (req, res) => {
  const outletId = text(req.query.outlet_id, 100);
  if (!outletId) return res.status(400).json({ error: 'Select an outlet to view its orders.' });
  const outlet = await modelFor('canteen_outlets').findOne({ $or: [{ _id: outletId }, { slug: outletId }] }).lean();
  if (!outlet) return res.status(404).json({ error: 'Canteen outlet not found.' });
  if (!assignedOutlet(req, outlet)) return res.status(403).json({ error: 'You can only access orders for your assigned outlet.' });
  const reviewableStatuses = ['new_order', 'pending_approval', 'pending_payment'];
  const [pendingOrders, recentOrders] = await Promise.all([
    modelFor('canteen_orders').find({ outlet_id: String(outlet._id), order_status: { $in: reviewableStatuses } }).sort({ created_at: -1 }).limit(250).lean(),
    modelFor('canteen_orders').find({ outlet_id: String(outlet._id), order_status: { $nin: reviewableStatuses } }).sort({ created_at: -1 }).limit(250).lean(),
  ]);
  const orders = [...pendingOrders, ...recentOrders];
  res.json({ data: orders.map((order) => ({ ...clean(order), outlet_name: outlet.name })) });
}));

router.patch('/orders/:orderId/approval', allow('canteen_staff', 'canteen_manager', 'campus_admin', 'super_admin'), asyncRoute(async (req, res) => {
  const decision = text(req.body?.decision || 'approved', 20);
  if (!['approved', 'rejected'].includes(decision)) return res.status(400).json({ error: 'Choose approve or reject.' });
  const order = await modelFor('canteen_orders').findById(req.params.orderId);
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  if (!await orderBelongsToStaffOutlet(req, order)) return res.status(403).json({ error: 'You can only manage orders for your assigned outlet.' });
  const reviewableStatuses = ['new_order', 'pending_approval', 'pending_payment'];
  if (!reviewableStatuses.includes(order.order_status)) return res.status(409).json({ error: 'Only new orders can be approved or rejected.' });
  const now = new Date().toISOString();
  const reason = text(req.body?.reason, 400);
  const updated = await modelFor('canteen_orders').findOneAndUpdate(
    { _id: order._id, order_status: order.order_status },
    { $set: decision === 'approved'
      ? { order_status: 'approved', staff_approved_at: now, staff_approved_by: req.user.id, confirmed_at: now, updated_at: now }
      : { order_status: 'rejected', payment_status: order.payment_status === 'confirmed' ? 'refund_required' : 'cancelled', staff_rejected_at: now, staff_rejected_by: req.user.id, rejection_reason: reason, updated_at: now } },
    { new: true },
  );
  if (!updated) return res.status(409).json({ error: 'This order was already reviewed. Refresh before continuing.' });
  if (decision === 'rejected') {
    await modelFor('canteen_payments').updateOne({ order_id: String(order._id) }, { $set: { status: order.payment_status === 'confirmed' ? 'refund_required' : 'cancelled', failure_reason: reason || 'Order rejected by canteen staff.', verified_by: req.user.id, verified_at: now, updated_at: now } });
  }
  await audit(req, `order_${decision}`, order._id, `${decision === 'approved' ? 'Approved' : 'Rejected'} order ${order.order_number}${reason ? `: ${reason}` : ''}`, order.outlet_id);
  res.json({ data: clean(updated) });
}));

router.patch('/orders/:orderId/cash-payment', allow('canteen_staff', 'canteen_manager', 'campus_admin', 'super_admin'), asyncRoute(async (req, res) => {
  const order = await modelFor('canteen_orders').findById(req.params.orderId);
  if (!order || order.payment_method !== 'cash') return res.status(404).json({ error: 'Cash order not found.' });
  if (!await orderBelongsToStaffOutlet(req, order)) return res.status(403).json({ error: 'You can only manage orders for your assigned outlet.' });
  if (!['approved', 'confirmed'].includes(order.order_status)) return res.status(409).json({ error: 'Accept the order before recording counter payment.' });
  if (order.payment_status !== 'awaiting_cash') return res.status(409).json({ error: 'Cash payment is not awaiting confirmation.' });
  const now = new Date().toISOString();
  const updated = await modelFor('canteen_orders').findOneAndUpdate(
    { _id: order._id, order_status: order.order_status, payment_status: 'awaiting_cash' },
    { $set: { payment_status: 'confirmed', cash_received_at: now, cash_received_by: req.user.id, updated_at: now } },
    { new: true },
  );
  if (!updated) return res.status(409).json({ error: 'This payment changed just now. Refresh before continuing.' });
  await modelFor('canteen_payments').updateOne({ order_id: String(order._id), status: 'awaiting_cash' }, { $set: { status: 'confirmed', verified_by: req.user.id, verified_at: now, updated_at: now } });
  await audit(req, 'cash_payment_confirmed', order._id, `Recorded cash payment for ${order.order_number}`, order.outlet_id);
  res.json({ data: clean(updated) });
}));

router.patch('/orders/:orderId/ready', allow('canteen_staff', 'canteen_manager', 'campus_admin', 'super_admin'), asyncRoute(async (req, res) => {
  const order = await modelFor('canteen_orders').findById(req.params.orderId);
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  if (!await orderBelongsToStaffOutlet(req, order)) return res.status(403).json({ error: 'You can only manage orders for your assigned outlet.' });
  if (!['approved', 'confirmed'].includes(order.order_status)) return res.status(409).json({ error: 'Only approved orders can be marked ready.' });
  if (order.payment_status !== 'confirmed') return res.status(409).json({ error: 'Record payment at the counter before marking the order ready.' });
  const now = new Date().toISOString();
  const updated = await modelFor('canteen_orders').findOneAndUpdate(
    { _id: order._id, order_status: order.order_status, payment_status: order.payment_status },
    { $set: { order_status: 'ready_for_collection', ready_at: now, ready_by: req.user.id, updated_at: now } },
    { new: true },
  );
  if (!updated) return res.status(409).json({ error: 'This order changed just now. Refresh before continuing.' });
  await audit(req, 'order_ready', order._id, `Marked order ${order.order_number} ready for collection`, order.outlet_id);
  res.json({ data: clean(updated) });
}));

router.post('/orders/:orderId/received', allow('student', 'staff', 'hod'), asyncRoute(async (req, res) => {
  const OrderModel = modelFor('canteen_orders');
  const order = await OrderModel.findOne({ _id: req.params.orderId, student_id: req.user.id });
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  if (order.order_status !== 'ready_for_collection' && order.order_status !== 'ready') return res.status(409).json({ error: 'You can mark food received after canteen staff marks the order ready for collection.' });
  if (order.payment_method === 'upi' && order.payment_status !== 'confirmed') return res.status(409).json({ error: 'UPI payment must be verified before confirming receipt.' });
  if (order.payment_method === 'cash' && !['awaiting_cash', 'confirmed'].includes(order.payment_status)) return res.status(409).json({ error: 'This cash order is no longer awaiting payment.' });
  const now = new Date().toISOString();
  const set = { order_status: 'completed', completed_at: now, completed_by: req.user.id, collected_at: now, collected_by: req.user.id, student_received_at: now, student_received_by: req.user.id, updated_at: now };
  if (order.payment_method === 'cash' && order.payment_status === 'awaiting_cash') set.payment_status = 'confirmed';
  const updated = await OrderModel.findOneAndUpdate({ _id: order._id, student_id: req.user.id, order_status: order.order_status, payment_status: order.payment_status }, { $set: set }, { new: true });
  if (!updated) return res.status(409).json({ error: 'Receipt was already recorded. Refresh your order history.' });
  if (order.payment_method === 'cash' && order.payment_status === 'awaiting_cash') await modelFor('canteen_payments').updateOne({ order_id: String(order._id), status: 'awaiting_cash' }, { $set: { status: 'confirmed', verified_by: req.user.id, verified_at: now, updated_at: now } });
  await audit(req, 'order_received', order._id, `Student confirmed receipt of ${order.order_number}`, order.outlet_id);
  res.json({ data: clean(updated), message: 'Food receipt saved to your order history.' });
}));

router.post('/orders/:orderId/upi-verification', allow('student', 'staff', 'hod'), asyncRoute(async (req, res) => {
  const reference = text(req.body?.upi_transaction_id, 100);
  if (!reference) return res.status(400).json({ error: 'Enter the UPI transaction reference.' });
  const order = await modelFor('canteen_orders').findOne({ _id: req.params.orderId, student_id: req.user.id, payment_method: 'upi' });
  if (!order) return res.status(404).json({ error: 'UPI order not found.' });
  if (!['approved', 'confirmed'].includes(order.order_status)) return res.status(409).json({ error: 'Wait for canteen staff to accept the order before paying at the counter.' });
  if (order.payment_status !== 'pending_verification') return res.status(409).json({ error: 'This payment is already under review or completed.' });
  order.payment_status = 'verification_pending'; order.upi_transaction_id = reference; order.updated_at = new Date().toISOString(); await order.save();
  await modelFor('canteen_payments').updateOne({ order_id: String(order._id) }, { $set: { status: 'verification_pending', upi_transaction_id: reference, updated_at: order.updated_at } });
  res.status(202).json({ data: clean(order), message: 'UPI payment submitted for verification. The order will be confirmed after the outlet verifies the transaction.' });
}));

router.patch('/orders/:orderId/upi-payment', allow('canteen_staff', 'campus_admin', 'super_admin'), asyncRoute(async (req, res) => {
  const status = text(req.body?.status, 30);
  if (!['confirmed', 'failed'].includes(status)) return res.status(400).json({ error: 'Payment status must be confirmed or failed.' });
  const order = await modelFor('canteen_orders').findById(req.params.orderId);
  if (!order || order.payment_method !== 'upi') return res.status(404).json({ error: 'UPI order not found.' });
  if (!await orderBelongsToStaffOutlet(req, order)) return res.status(403).json({ error: 'You can only verify payments for your assigned outlet.' });
  if (order.payment_status !== 'verification_pending') return res.status(409).json({ error: 'UPI payment is not awaiting verification.' });
  const now = new Date().toISOString(); order.payment_status = status; order.updated_at = now;
  await order.save();
  await modelFor('canteen_payments').updateOne({ order_id: String(order._id) }, { $set: { status, verified_by: req.user.id, verified_at: now, updated_at: now } });
  await audit(req, `upi_${status}`, order._id, `${status === 'confirmed' ? 'Verified' : 'Rejected'} UPI payment for ${order.order_number}`, order.outlet_id);
  res.json({ data: clean(order) });
}));

export default router;
