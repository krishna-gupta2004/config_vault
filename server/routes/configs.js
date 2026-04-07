const router = require('express').Router();
const { Config, Schema } = require('../models');
const { authenticate, requireRole, audit } = require('../middleware/auth');
const { encryptSecrets, decryptSecrets } = require('../utils/encryption');
const { validate } = require('../validators/schemaValidator');
const gitService = require('../services/gitService');

// GET /api/configs
router.get('/', authenticate, async (req, res, next) => {
  try {
    const { service, environment, status } = req.query;
    const filter = {};
    if (service) filter.service = service;
    if (environment) filter.environment = environment;
    if (status) filter.status = status;

    const configs = await Config.find(filter)
      .populate('schema', 'name version')
      .populate('createdBy', 'username')
      .sort('-updatedAt');

    res.json({ configs, total: configs.length });
  } catch (err) {
    next(err);
  }
});

// GET /api/configs/distribute/:service/:env (service pull endpoint)
router.get('/distribute/:service/:env', authenticate, async (req, res, next) => {
  try {
    const { service, env } = req.params;
    const config = await Config.findOne({
      service,
      environment: env,
      status: 'published',
    }).populate('schema');

    if (!config) return res.status(404).json({ error: 'No published config found' });

    const decrypted = decryptSecrets(config.values, config.schema, req.user?.role || 'editor');
    res.json({ config: decrypted, service, environment: env, version: config.version });
  } catch (err) {
    next(err);
  }
});

// GET /api/configs/:id
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const config = await Config.findById(req.params.id).populate('schema').populate('createdBy', 'username');
    if (!config) return res.status(404).json({ error: 'Config not found' });

    const values = decryptSecrets(config.values, config.schema, req.user.role);
    res.json({ config: { ...config.toObject(), values } });
  } catch (err) {
    next(err);
  }
});

// POST /api/configs
router.post('/', authenticate, requireRole('admin', 'editor'), audit('CONFIG_CREATED', 'config'), async (req, res, next) => {
  try {
    const { service, environment, schemaId, values, description } = req.body;
    if (!service || !environment || !values)
      return res.status(400).json({ error: 'service, environment, and values are required' });

    let schema = null;
    if (schemaId) {
      schema = await Schema.findById(schemaId);
      if (!schema) return res.status(404).json({ error: 'Schema not found' });
      const result = validate(values, schema.jsonSchema);
      if (!result.valid) return res.status(422).json({ error: 'Validation failed', errors: result.errors });
    }

    const encryptedValues = schema ? encryptSecrets(values, schema) : values;
    const lastConfig = await Config.findOne({ service, environment }).sort('-version');
    const version = lastConfig ? lastConfig.version + 1 : 1;

    const config = await Config.create({
      service, environment, values: encryptedValues,
      schema: schemaId, description, version,
      createdBy: req.user._id,
    });

    const hash = await gitService.commitConfig(service, environment, values,
      `feat: create config v${version}`, req.user.username);
    config.gitCommitHash = hash;
    await config.save();

    res.status(201).json({ config });
  } catch (err) {
    next(err);
  }
});

// PUT /api/configs/:id
router.put('/:id', authenticate, requireRole('admin', 'editor'), audit('CONFIG_UPDATED', 'config'), async (req, res, next) => {
  try {
    const config = await Config.findById(req.params.id).populate('schema');
    if (!config) return res.status(404).json({ error: 'Config not found' });

    const { values, description } = req.body;
    if (config.schema && values) {
      const result = validate(values, config.schema.jsonSchema);
      if (!result.valid) return res.status(422).json({ error: 'Validation failed', errors: result.errors });
    }

    if (values) {
      config.values = config.schema ? encryptSecrets(values, config.schema) : values;
    }
    if (description) config.description = description;
    config.updatedBy = req.user._id;
    await config.save();

    const hash = await gitService.commitConfig(config.service, config.environment, values || config.values,
      `fix: update config v${config.version}`, req.user.username);
    config.gitCommitHash = hash;
    await config.save();

    res.json({ config });
  } catch (err) {
    next(err);
  }
});

// POST /api/configs/:id/publish (admin only)
router.post('/:id/publish', authenticate, requireRole('admin'), audit('CONFIG_PUBLISHED', 'config'), async (req, res, next) => {
  try {
    const config = await Config.findById(req.params.id);
    if (!config) return res.status(404).json({ error: 'Config not found' });

    // Archive current published
    await Config.updateMany(
      { service: config.service, environment: config.environment, status: 'published', _id: { $ne: config._id } },
      { status: 'archived' }
    );

    config.status = 'published';
    await config.save();

    await gitService.commitConfig(config.service, config.environment, config.values,
      `release: publish config v${config.version}`, req.user.username);

    res.json({ config, message: 'Config published successfully' });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/configs/:id (archive)
router.delete('/:id', authenticate, requireRole('admin'), async (req, res, next) => {
  try {
    const config = await Config.findByIdAndUpdate(req.params.id, { status: 'archived' }, { new: true });
    if (!config) return res.status(404).json({ error: 'Config not found' });
    res.json({ message: 'Config archived', config });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
