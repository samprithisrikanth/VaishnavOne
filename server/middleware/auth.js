import jwt from 'jsonwebtoken';
import User from '../models/User.js';
export async function authenticate(req, res, next) {
  try {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ error: 'Authentication required' });
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub).lean();
    if (!user || !user.is_active) return res.status(401).json({ error: 'Account unavailable' });
    req.user = { id: String(user._id), email: user.email, name: user.full_name, role: user.role, department_id: user.department_id, academic_department_id: user.academic_department_id, canteen_outlet_id: user.canteen_outlet_id };
    next();
  } catch { res.status(401).json({ error: 'Invalid or expired session' }); }
}
export const allow = (...roles) => (req,res,next) => roles.includes(req.user?.role) ? next() : res.status(403).json({error:'You do not have permission to perform this action'});
