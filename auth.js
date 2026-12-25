const crypto = require('node:crypto');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
}

function checkPassword(password, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

// Session disimpan di memori: setelah server restart, user cukup login ulang.
const sessions = new Map();
const MAX_AGE = 2 * 60 * 60 * 1000;

function sessionMiddleware(req, res, next) {
  const match = /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '');
  let session = match && sessions.get(match[1]);
  if (session && session.expires < Date.now()) session = null;
  if (session) session.expires = Date.now() + MAX_AGE;
  req.session = session || null;
  next();
}

function startSession(req, res, user = null) {
  if (req.session) sessions.delete(req.session.id);
  for (const [key, s] of sessions) if (s.expires < Date.now()) sessions.delete(key);
  const id = crypto.randomBytes(32).toString('hex');
  req.session = { id, user, csrf: crypto.randomBytes(16).toString('hex'), flash: null, expires: Date.now() + MAX_AGE };
  sessions.set(id, req.session);
  res.setHeader('Set-Cookie', `sid=${id}; HttpOnly; SameSite=Lax; Path=/`);
}

module.exports = { hashPassword, checkPassword, sessionMiddleware, startSession };
