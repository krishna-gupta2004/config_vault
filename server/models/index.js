const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// ─── User ───────────────────────────────────────────────────────────────────
const UserSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true, trim: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['admin', 'editor', 'viewer'], default: 'viewer' },
  email: { type: String, trim: true },
  active: { type: Boolean, default: true },
}, { timestamps: true });

UserSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

UserSchema.methods.comparePassword = function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

UserSchema.methods.toSafeObject = function () {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

// ─── Schema ──────────────────────────────────────────────────────────────────
const SchemaDefinitionSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  version: { type: String, default: '1.0.0' },
  description: String,
  jsonSchema: { type: mongoose.Schema.Types.Mixed, required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  active: { type: Boolean, default: true },
}, { timestamps: true });

// ─── Config ──────────────────────────────────────────────────────────────────
const ConfigSchema = new mongoose.Schema({
  service: { type: String, required: true, trim: true },
  environment: { type: String, required: true, enum: ['development', 'staging', 'production'], default: 'development' },
  version: { type: Number, default: 1 },
  values: { type: mongoose.Schema.Types.Mixed, required: true },
  schema: { type: mongoose.Schema.Types.ObjectId, ref: 'Schema' },
  description: String,
  status: { type: String, enum: ['draft', 'published', 'archived'], default: 'draft' },
  gitCommitHash: String,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

ConfigSchema.index({ service: 1, environment: 1, status: 1 });

// ─── Service ──────────────────────────────────────────────────────────────────
const ServiceSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  description: String,
  apiKey: { type: String, required: true },
  active: { type: Boolean, default: true },
  lastSeen: Date,
}, { timestamps: true });

// ─── AuditLog ────────────────────────────────────────────────────────────────
const AuditLogSchema = new mongoose.Schema({
  action: { type: String, required: true },
  resource: String,
  resourceId: String,
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  username: String,
  ip: String,
  userAgent: String,
  details: mongoose.Schema.Types.Mixed,
  success: { type: Boolean, default: true },
}, { timestamps: true });

const User = mongoose.model('User', UserSchema);
const Schema = mongoose.model('Schema', SchemaDefinitionSchema);
const Config = mongoose.model('Config', ConfigSchema);
const Service = mongoose.model('Service', ServiceSchema);
const AuditLog = mongoose.model('AuditLog', AuditLogSchema);

module.exports = { User, Schema, Config, Service, AuditLog };
