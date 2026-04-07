const jwt = require('jsonwebtoken');
const { User, Service, AuditLog } = require('../models');
const logger = require('../utils/logger');

// ─── JWT Auth ─────────────────────────────────────────────────────────────────
const authenticate = async (req, res, next) => {
  try {
    // Service-to-service via API key
    const serviceKey = req.headers['x-service-key'];
    if (serviceKey) {
      const service = await Service.findOne({ active: true });
      if (service && serviceKey === service.apiKey) {
        req.user = { role: 'editor', username: service.name, isService: true };
        return next();
      }
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'configvault-super-secret-jwt-key-2024!!');
    const user = await User.findById(decoded.id).select('-password');
    if (!user || !user.active) return res.status(401).json({ error: 'Invalid or expired token' });

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};

// ─── Role Check ───────────────────────────────────────────────────────────────
const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ error: `Requires role: ${roles.join(' or ')}` });
  }
  next();
};

// ─── Audit Middleware ─────────────────────────────────────────────────────────
const audit = (action, resource) => async (req, res, next) => {
  const originalJson = res.json.bind(res);
  res.json = async (body) => {
    try {
      await AuditLog.create({
        action,
        resource,
        resourceId: req.params.id || req.params.service,
        userId: req.user?._id,
        username: req.user?.username,
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        details: { method: req.method, path: req.path },
        success: res.statusCode < 400,
      });
    } catch (e) {
      logger.error('Audit log error:', e);
    }
    return originalJson(body);
  };
  next();
};

module.exports = { authenticate, requireRole, audit };
