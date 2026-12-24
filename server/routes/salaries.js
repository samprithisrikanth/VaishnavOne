import { Router } from 'express';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';

const router = Router();
const Salary = modelFor('staff_salary_records');
const admins = ['campus_admin', 'super_admin'];
const clean = value => {
  const row = value?.toObject ? value.toObject() : { ...value };
  row.id = String(row._id);
  delete row._id;
  return row;
};
const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && Number.isFinite(Date.parse(`${value}T00:00:00.000Z`)) && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value;

router.get('/', async (req, res) => {
  try {
    const user = req.user;
    if (!['staff', ...admins].includes(user.role)) return res.status(403).json({ error: 'Salary access denied.' });
    // Some earlier records used email/employee ID in staff_id. Match those
    // identifiers only against the authenticated staff account to keep access private.
    const filter = admins.includes(user.role)
      ? {}
      : { $or: [
        { staff_id: String(user.id) },
        ...(user.email ? [{ staff_id: String(user.email).toLowerCase() }, { staff_email: String(user.email).toLowerCase() }] : []),
        ...(user.employee_id ? [{ staff_id: String(user.employee_id) }] : []),
      ] };
    const rows = await Salary.find(filter).sort({ month: -1, created_at: -1 }).limit(5000).lean();
    const staff = admins.includes(user.role)
      ? await User.find({ role: 'staff' }).select('_id full_name email department_id').sort({ full_name: 1 }).lean()
      : [];
    res.json({ data: rows.map(clean), staff: staff.map(person => ({ id: String(person._id), name: person.full_name, email: person.email, department_id: person.department_id || '' })) });
  } catch (error) { res.status(400).json({ error: error.message }); }
});

router.post('/', async (req, res) => {
  try {
    const user = req.user;
    if (!admins.includes(user.role)) return res.status(403).json({ error: 'Only administrators can manage salary records.' });
    const body = req.body || {};
    const staff = await User.findOne({ _id: String(body.staff_id || ''), role: 'staff' }).lean();
    if (!staff) return res.status(404).json({ error: 'Staff account not found.' });
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(body.month || ''))) return res.status(400).json({ error: 'Choose a valid salary month.' });
    const effectiveDate = String(body.effective_date || `${body.month}-01`);
    if (!validDate(effectiveDate)) return res.status(400).json({ error: 'Enter a valid effective date.' });
    const values = ['basic_pay', 'hra', 'allowances', 'deductions'].map(key => Number(body[key] || 0));
    if (values.some(amount => !Number.isFinite(amount) || amount < 0)) return res.status(400).json({ error: 'Salary components must be non-negative amounts.' });
    const [basic_pay, hra, allowances, deductions] = values;
    const net_salary = Math.round((basic_pay + hra + allowances - deductions) * 100) / 100;
    if (net_salary < 0) return res.status(400).json({ error: 'Deductions cannot exceed gross salary.' });
    const now = new Date().toISOString();
    const key = { staff_id: String(staff._id), month: String(body.month) };
    let row = await Salary.findOne(key);
    if (row) {
      const previous = {
        previous_amount: Number(row.net_salary || 0), revised_amount: net_salary,
        previous_breakdown: { basic_pay: row.basic_pay, hra: row.hra, allowances: row.allowances, deductions: row.deductions, net_salary: row.net_salary },
        previous_status: row.status || 'Pending', previous_payment_date: row.payment_date || null,
        previous_published_at: row.published_at || row.created_at || null,
        revised_breakdown: { basic_pay, hra, allowances, deductions, net_salary },
        effective_date: effectiveDate, updated_by: user.id, updated_by_name: user.name, recorded_at: now,
      };
      row.revision_history = [...(row.revision_history || []), previous];
      Object.assign(row, {
        staff_name: staff.full_name, staff_email: staff.email, department_id: String(staff.department_id || ''),
        basic_pay, hra, allowances, deductions, net_salary,
        // Revising a published salary requires a new payment decision. Existing payment
        // records and prior payslip snapshots remain in the history above.
        status: 'Pending', payment_date: null, published_at: now, created_by: user.id, updated_at: now,
      });
      await row.save();
    } else {
      row = await Salary.create({
        ...key, staff_name: staff.full_name, staff_email: staff.email, department_id: String(staff.department_id || ''),
        basic_pay, hra, allowances, deductions, net_salary, status: 'Pending', payment_date: null,
        published_at: now, created_by: user.id, updated_at: now, created_at: now, revision_history: [], payment_entries: [],
      });
    }
    res.status(201).json({ data: clean(row) });
  } catch (error) {
    res.status(error.code === 11000 ? 409 : 400).json({ error: error.code === 11000 ? 'A salary record for this staff member and month already exists. Refresh and revise it.' : error.message });
  }
});

router.patch('/:id/payment', async (req, res) => {
  try {
    const user = req.user;
    if (!admins.includes(user.role)) return res.status(403).json({ error: 'Only administrators can record salary payments.' });
    const paymentDate = String(req.body?.payment_date || new Date().toISOString().slice(0, 10));
    if (!validDate(paymentDate)) return res.status(400).json({ error: 'Enter a valid payment date.' });
    // Atomic status guard prevents duplicate payment entries from concurrent requests.
    const candidate = await Salary.findOne({ _id: req.params.id, status: { $in: ['Pending', 'pending'] } }).select('net_salary').lean();
    if (!candidate) return res.status(409).json({ error: 'Salary is already paid or was not found.' });
    const row = await Salary.findOneAndUpdate(
      { _id: req.params.id, status: { $in: ['Pending', 'pending'] }, net_salary: candidate.net_salary },
      { $set: { status: 'Paid', payment_date: paymentDate, updated_at: new Date().toISOString() }, $push: { payment_entries: { amount: Number(candidate.net_salary || 0), payment_date: paymentDate, recorded_by: user.id } } },
      { new: true },
    );
    if (!row) return res.status(409).json({ error: 'Salary is already paid or was not found.' });
    res.json({ data: clean(row) });
  } catch (error) { res.status(400).json({ error: error.message }); }
});

export default router;
