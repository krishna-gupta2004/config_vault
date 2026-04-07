const router = require('express').Router();
const { Schema } = require('../models');
const { authenticate, requireRole } = require('../middleware/auth');
const { validate, TEMPLATES } = require('../validators/schemaValidator');

// GET /api/schemas
router.get('/', authenticate, async (req, res, next) => {
  try {
    const schemas = await Schema.find({ active: true }).populate('createdBy', 'username').sort('-createdAt');
    res.json({ schemas });
  } catch (err) { next(err); }
});

// GET /api/schemas/templates
router.get('/templates', authenticate, (req, res) => {
  res.json({ templates: Object.entries(TEMPLATES).map(([key, t]) => ({ key, ...t })) });
});

// GET /api/schemas/templates/:key
router.get('/templates/:key', authenticate, (req, res) => {
  const template = TEMPLATES[req.params.key];
  if (!template) return res.status(404).json({ error: 'Template not found' });
  res.json({ template });
});

// GET /api/schemas/:id
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const schema = await Schema.findById(req.params.id).populate('createdBy', 'username');
    if (!schema) return res.status(404).json({ error: 'Schema not found' });
    res.json({ schema });
  } catch (err) { next(err); }
});

// POST /api/schemas
router.post('/', authenticate, requireRole('admin', 'editor'), async (req, res, next) => {
  try {
    const { name, version, description, jsonSchema } = req.body;
    if (!name || !jsonSchema) return res.status(400).json({ error: 'name and jsonSchema are required' });
    const schema = await Schema.create({ name, version, description, jsonSchema, createdBy: req.user._id });
    res.status(201).json({ schema });
  } catch (err) { next(err); }
});

// PUT /api/schemas/:id
router.put('/:id', authenticate, requireRole('admin', 'editor'), async (req, res, next) => {
  try {
    const schema = await Schema.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!schema) return res.status(404).json({ error: 'Schema not found' });
    res.json({ schema });
  } catch (err) { next(err); }
});

// POST /api/schemas/validate (dry run)
router.post('/validate', authenticate, async (req, res, next) => {
  try {
    const { config, schemaId, jsonSchema } = req.body;
    let schema = jsonSchema;
    if (schemaId) {
      const found = await Schema.findById(schemaId);
      if (!found) return res.status(404).json({ error: 'Schema not found' });
      schema = found.jsonSchema;
    }
    if (!schema || !config) return res.status(400).json({ error: 'config and schema/schemaId required' });
    const result = validate(config, schema);
    res.json(result);
  } catch (err) { next(err); }
});

// DELETE /api/schemas/:id
router.delete('/:id', authenticate, requireRole('admin'), async (req, res, next) => {
  try {
    await Schema.findByIdAndUpdate(req.params.id, { active: false });
    res.json({ message: 'Schema deactivated' });
  } catch (err) { next(err); }
});

module.exports = router;
