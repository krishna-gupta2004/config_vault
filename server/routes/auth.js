const router = require('express').Router();
const jwt = require('jsonwebtoken');
const { User } = require('../models');
const { authenticate, requireRole } = require('../middleware/auth');

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET || 'configvault-super-secret-jwt-key-2024!!', {
    expiresIn: process.env.JWT_EXPIRES_IN || '24h',
  });

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { username, password } = req.body;
    if (!username || !password)
      return res.status(400).json({ error: 'Username and password required' });

    const user = await User.findOne({ username: username.trim(), active: true });
    if (!user || !(await user.comparePassword(password)))
      return res.status(401).json({ error: 'Invalid credentials' });

    const token = signToken(user._id);
    res.json({ token, user: user.toSafeObject() });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/register (admin only)
router.post('/register', authenticate, requireRole('admin'), async (req, res, next) => {
  try {
    const { username, password, role, email } = req.body;
    const user = await User.create({ username, password, role, email });
    res.status(201).json({ user: user.toSafeObject() });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me
router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

// GET /api/auth/users (admin only)
router.get('/users', authenticate, requireRole('admin'), async (req, res, next) => {
  try {
    const users = await User.find().select('-password').sort('-createdAt');
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
