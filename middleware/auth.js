const jwt = require('jsonwebtoken');
const User = require('../models/User');

const COOKIE_NAME = 'aura_token';

function signToken(userId) {
  const secret = process.env.JWT_SECRET || 'aura_dev_fallback_secret';
  return jwt.sign({ userId }, secret, { expiresIn: '7d' });
}

async function attachUser(req, res, next) {
  res.locals.currentUser = null;
  const token = req.cookies && req.cookies[COOKIE_NAME];
  if (!token) return next();

  try {
    const secret = process.env.JWT_SECRET || 'aura_dev_fallback_secret';
    const decoded = jwt.verify(token, secret);
    const user = await User.findById(decoded.userId).select('-passwordHash');
    if (user) {
      req.user = user;
      res.locals.currentUser = user;
    }
  } catch (err) {
    // Invalid or expired token — clear silently
    res.clearCookie(COOKIE_NAME);
  }
  next();
}

function requireAuth(req, res, next) {
  if (req.user) return next();
  if (req.originalUrl.startsWith('/api/')) {
    return res.status(401).json({ error: 'Authentication required. Log in to farm Aura.' });
  }
  return res.redirect('/login');
}

module.exports = {
  COOKIE_NAME,
  signToken,
  attachUser,
  requireAuth,
};
