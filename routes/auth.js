const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { COOKIE_NAME, signToken } = require('../middleware/auth');

const router = express.Router();

function setAuthCookie(res, userId) {
  const token = signToken(userId);
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

router.get('/login', (req, res) => {
  if (req.user) return res.redirect('/');
  res.render('login', { title: 'Sign In — AURA', error: null });
});

router.get('/register', (req, res) => {
  if (req.user) return res.redirect('/');
  res.render('register', { title: 'Join AURA', error: null });
});

router.post('/auth/register', async (req, res) => {
  try {
    const { username, displayName, password, bio } = req.body;
    if (!username || !displayName || !password) {
      return res.status(400).render('register', {
        title: 'Join AURA',
        error: 'Username, display name, and password are required.',
      });
    }

    const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (cleanUsername.length < 2) {
      return res.status(400).render('register', {
        title: 'Join AURA',
        error: 'Username must be at least 2 alphanumeric characters.',
      });
    }

    const existing = await User.findOne({ username: cleanUsername });
    if (existing) {
      return res.status(400).render('register', {
        title: 'Join AURA',
        error: 'That @handle is already taken. Try another.',
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      username: cleanUsername,
      displayName: displayName.trim(),
      passwordHash,
      bio: (bio || '').trim() || 'Just farming Aura on AURA.',
      auraPoints: 100,
    });

    setAuthCookie(res, user._id);
    return res.redirect('/');
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).render('register', {
      title: 'Join AURA',
      error: 'Something went wrong creating your account.',
    });
  }
});

router.post('/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).render('login', {
        title: 'Sign In — AURA',
        error: 'Enter your @handle and password.',
      });
    }

    const cleanUsername = username.trim().toLowerCase().replace(/^@/, '');
    const user = await User.findOne({ username: cleanUsername });
    if (!user) {
      return res.status(401).render('login', {
        title: 'Sign In — AURA',
        error: 'No account found with that @handle.',
      });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).render('login', {
        title: 'Sign In — AURA',
        error: 'Wrong password. Don’t fold now.',
      });
    }

    setAuthCookie(res, user._id);
    return res.redirect('/');
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).render('login', {
      title: 'Sign In — AURA',
      error: 'Login failed. Try again.',
    });
  }
});

router.post('/auth/demo', async (_req, res) => {
  try {
    let demoUser = await User.findOne({ isDemo: true });
    if (!demoUser) {
      demoUser = await User.findOne({ username: 'kaizen' });
    }
    if (!demoUser) {
      const passwordHash = await bcrypt.hash('aura1234', 10);
      demoUser = await User.create({
        username: 'demo_aura',
        displayName: 'Demo Main Character ✨',
        passwordHash,
        bio: 'Testing AURA with instant Main Character privileges.',
        auraPoints: 750,
        isDemo: true,
      });
    }

    setAuthCookie(res, demoUser._id);
    return res.redirect('/');
  } catch (err) {
    console.error('Demo login error:', err);
    return res.redirect('/login');
  }
});

router.post('/auth/logout', (_req, res) => {
  res.clearCookie(COOKIE_NAME);
  return res.redirect('/login');
});

module.exports = router;
