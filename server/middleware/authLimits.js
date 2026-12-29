import { createHash } from 'node:crypto';

// Local limits for a single API instance. Expire old entries even on a quiet server.
const attempts = new Map();
const windowMs = 15 * 60 * 1000;
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of attempts) if (entry.expires <= now) attempts.delete(key);
}, 60_000).unref();

export function limitAttempts(action, maximum, identify = req => req.ip) {
  return (req, res, next) => {
    const key = createHash('sha256').update(`${action}:${identify(req)}`).digest('hex');
    const now = Date.now();
    let entry = attempts.get(key);
    if (!entry || entry.expires <= now) {
      if (attempts.size >= 20000) attempts.delete(attempts.keys().next().value);
      entry = { count: 0, expires: now + windowMs };
      attempts.set(key, entry);
    }
    if (++entry.count > maximum) {
      res.set('Retry-After', String(Math.ceil((entry.expires - now) / 1000)));
      return res.status(429).json({ error: 'Too many attempts. Please try again later.' });
    }
    if (action === 'login') res.once('finish', () => {
      if (res.statusCode === 200 && attempts.get(key) === entry) attempts.delete(key);
    });
    next();
  };
}

export const loginEmail = req => typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
export const validEmail = email => email.length <= 254 && /^[^\s@<>,;:"\\()[\]]+@[^\s@<>,;:"\\()[\]]+\.[^\s@<>,;:"\\()[\]]+$/.test(email);
export const validNewPassword = value => typeof value === 'string' && value.length >= 8 && Buffer.byteLength(value) <= 72;
export const passwordGuidance = 'Use at least 8 characters and no more than 72 UTF-8 bytes.';
