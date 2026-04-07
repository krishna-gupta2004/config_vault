const router = require('express').Router();
const { v4: uuidv4 } = require('uuid');
const { Service } = require('../models');
const { authenticate, requireRole } = require('../middleware/auth');

// GET /api/services
router.get('/', authenticate, async (req, res, next) => {
  try {
    const services = await Service.find().sort('-createdAt');
    res.json({ services });
  } catch (err) { next(err); }
});

// POST /api/services (admin only)
router.post('/', authenticate, requireRole('admin'), async (req, res, next) => {
  try {
    const { name, description } = req.body;
    if (!name) return res.status(400).json({ error: 'name is required' });
    const apiKey = uuidv4();
    const service = await Service.create({ name, description, apiKey });
    res.status(201).json({ service, apiKey }); // only time apiKey is returned plain
  } catch (err) { next(err); }
});

// DELETE /api/services/:id
router.delete('/:id', authenticate, requireRole('admin'), async (req, res, next) => {
  try {
    await Service.findByIdAndUpdate(req.params.id, { active: false });
    res.json({ message: 'Service deactivated' });
  } catch (err) { next(err); }
});

module.exports = router;
