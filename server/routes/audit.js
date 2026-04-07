const router = require('express').Router();
const { AuditLog } = require('../models');
const { authenticate, requireRole } = require('../middleware/auth');

// GET /api/audit
router.get('/', authenticate, requireRole('admin', 'editor'), async (req, res, next) => {
  try {
    const { action, username, limit = 50, page = 1 } = req.query;
    const filter = {};
    if (action) filter.action = action;
    if (username) filter.username = username;

    const logs = await AuditLog.find(filter)
      .sort('-createdAt')
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await AuditLog.countDocuments(filter);
    res.json({ logs, total, page: parseInt(page) });
  } catch (err) { next(err); }
});

// GET /api/audit/stats
router.get('/stats', authenticate, requireRole('admin', 'editor'), async (req, res, next) => {
  try {
    const [total, successful, failed, byAction] = await Promise.all([
      AuditLog.countDocuments(),
      AuditLog.countDocuments({ success: true }),
      AuditLog.countDocuments({ success: false }),
      AuditLog.aggregate([{ $group: { _id: '$action', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    ]);
    res.json({ stats: { total, successful, failed, byAction } });
  } catch (err) { next(err); }
});

module.exports = router;
