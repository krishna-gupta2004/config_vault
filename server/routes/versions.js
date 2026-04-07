const router = require('express').Router();
const { Config, Schema } = require('../models');
const { authenticate, requireRole, audit } = require('../middleware/auth');
const { encryptSecrets } = require('../utils/encryption');
const gitService = require('../services/gitService');

// GET /api/versions/:service/:env
router.get('/:service/:env', authenticate, async (req, res, next) => {
  try {
    const { service, env } = req.params;
    const limit = parseInt(req.query.limit) || 20;
    const history = await gitService.getHistory(service, env, limit);
    res.json({ history, service, environment: env });
  } catch (err) { next(err); }
});

// GET /api/versions/:service/:env/:hash
router.get('/:service/:env/:hash', authenticate, async (req, res, next) => {
  try {
    const { service, env, hash } = req.params;
    const values = await gitService.getAtCommit(service, env, hash);
    if (!values) return res.status(404).json({ error: 'Commit not found' });
    res.json({ values, hash, service, environment: env });
  } catch (err) { next(err); }
});

// GET /api/versions/diff/:service/:env
router.get('/diff/:service/:env', authenticate, async (req, res, next) => {
  try {
    const { service, env } = req.params;
    const { hash1, hash2 } = req.query;
    if (!hash1 || !hash2) return res.status(400).json({ error: 'hash1 and hash2 required' });
    const diff = await gitService.getDiff(service, env, hash1, hash2);
    res.json({ diff, service, environment: env });
  } catch (err) { next(err); }
});

// POST /api/versions/rollback/:service/:env (admin only)
router.post('/rollback/:service/:env', authenticate, requireRole('admin'),
  audit('CONFIG_ROLLBACK', 'config'), async (req, res, next) => {
    try {
      const { service, env } = req.params;
      const { hash, reason } = req.body;
      if (!hash) return res.status(400).json({ error: 'hash is required' });

      const newHash = await gitService.rollback(service, env, hash, reason || 'Manual rollback', req.user.username);

      // Update DB config with rolled back values
      const values = await gitService.getAtCommit(service, env, newHash);
      if (values) {
        const config = await Config.findOne({ service, environment: env, status: 'published' }).populate('schema');
        if (config) {
          config.values = config.schema ? encryptSecrets(values, config.schema) : values;
          config.gitCommitHash = newHash;
          await config.save();
        }
      }

      res.json({ message: 'Rollback successful', newHash, targetHash: hash });
    } catch (err) { next(err); }
  });

// GET /api/versions/stats
router.get('/stats/repo', authenticate, async (req, res, next) => {
  try {
    const stats = await gitService.getStats();
    res.json({ stats });
  } catch (err) { next(err); }
});

module.exports = router;
