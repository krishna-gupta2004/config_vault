require('dotenv').config();
const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');
const { User, Schema, Config, Service, AuditLog } = require('../server/models');
const gitService = require('../server/services/gitService');
const { encrypt } = require('../server/utils/encryption');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/configvault';

async function seed() {
  console.log('🌱 Seeding ConfigVault...\n');

  await mongoose.connect(MONGO_URI);
  await gitService.initRepo();

  // Clear existing
  await Promise.all([
    User.deleteMany({}),
    Schema.deleteMany({}),
    Config.deleteMany({}),
    Service.deleteMany({}),
    AuditLog.deleteMany({}),
  ]);
  console.log('✅ Cleared existing data');

  // ─── Users ───────────────────────────────────────────────────────────────────
  const [admin, editor, viewer] = await Promise.all([
    User.create({ username: 'admin', password: 'Admin@123456', role: 'admin', email: 'admin@configvault.dev' }),
    User.create({ username: 'editor', password: 'Editor@123456', role: 'editor', email: 'editor@configvault.dev' }),
    User.create({ username: 'viewer', password: 'Viewer@123456', role: 'viewer', email: 'viewer@configvault.dev' }),
  ]);
  console.log('✅ Created users: admin, editor, viewer');

  // ─── Schemas ─────────────────────────────────────────────────────────────────
  const dbSchema = await Schema.create({
    name: 'Database Config',
    version: '1.0.0',
    description: 'Standard database connection configuration',
    createdBy: admin._id,
    jsonSchema: {
      type: 'object',
      required: ['host', 'port', 'database'],
      properties: {
        host: { type: 'string', description: 'Database host' },
        port: { type: 'integer', minimum: 1, maximum: 65535 },
        database: { type: 'string', minLength: 1 },
        username: { type: 'string' },
        password: { type: 'string', 'x-secret': true },
        ssl: { type: 'boolean', default: false },
        poolSize: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
      },
      additionalProperties: false,
    },
  });

  const apiSchema = await Schema.create({
    name: 'API Service Config',
    version: '1.0.0',
    description: 'External API service configuration',
    createdBy: admin._id,
    jsonSchema: {
      type: 'object',
      required: ['baseUrl'],
      properties: {
        baseUrl: { type: 'string' },
        apiKey: { type: 'string', 'x-secret': true },
        timeout: { type: 'integer', minimum: 100, maximum: 60000, default: 5000 },
        retries: { type: 'integer', minimum: 0, maximum: 10, default: 3 },
      },
    },
  });

  const featureSchema = await Schema.create({
    name: 'Feature Flags',
    version: '1.0.0',
    description: 'Feature toggle configuration',
    createdBy: admin._id,
    jsonSchema: {
      type: 'object',
      properties: {
        enableNewUI: { type: 'boolean', default: false },
        enableBetaFeatures: { type: 'boolean', default: false },
        maintenanceMode: { type: 'boolean', default: false },
        maxUploadSizeMB: { type: 'integer', minimum: 1 },
      },
    },
  });
  console.log('✅ Created schemas: Database Config, API Service Config, Feature Flags');

  // ─── Services ─────────────────────────────────────────────────────────────────
  const services = await Promise.all([
    Service.create({ name: 'auth-service', description: 'Authentication microservice', apiKey: uuidv4() }),
    Service.create({ name: 'payment-service', description: 'Payment processing service', apiKey: uuidv4() }),
    Service.create({ name: 'frontend-app', description: 'Main frontend application', apiKey: uuidv4() }),
  ]);
  console.log('✅ Created services: auth-service, payment-service, frontend-app');

  // ─── Configs ─────────────────────────────────────────────────────────────────
  const configData = [
    {
      service: 'auth-service', environment: 'production', schema: dbSchema._id,
      description: 'Auth service production DB',
      values: { host: 'db.prod.internal', port: 5432, database: 'auth_prod', username: 'auth_user', password: encrypt('super-secret-prod-pass'), ssl: true, poolSize: 20 },
      status: 'published',
    },
    {
      service: 'auth-service', environment: 'staging', schema: dbSchema._id,
      description: 'Auth service staging DB',
      values: { host: 'db.staging.internal', port: 5432, database: 'auth_staging', username: 'auth_user', password: encrypt('staging-pass-123'), ssl: false, poolSize: 5 },
      status: 'published',
    },
    {
      service: 'auth-service', environment: 'development', schema: dbSchema._id,
      description: 'Auth service local DB',
      values: { host: 'localhost', port: 5432, database: 'auth_dev', username: 'postgres', password: encrypt('dev-password'), ssl: false, poolSize: 3 },
      status: 'draft',
    },
    {
      service: 'payment-service', environment: 'production', schema: apiSchema._id,
      description: 'Stripe payment gateway config',
      values: { baseUrl: 'https://api.stripe.com', apiKey: encrypt('sk_live_xxxxxxxxxxxxx'), timeout: 10000, retries: 3 },
      status: 'published',
    },
    {
      service: 'payment-service', environment: 'staging', schema: apiSchema._id,
      description: 'Stripe test mode config',
      values: { baseUrl: 'https://api.stripe.com', apiKey: encrypt('sk_test_xxxxxxxxxxxxx'), timeout: 5000, retries: 2 },
      status: 'published',
    },
    {
      service: 'frontend-app', environment: 'production', schema: featureSchema._id,
      description: 'Frontend feature flags production',
      values: { enableNewUI: true, enableBetaFeatures: false, maintenanceMode: false, maxUploadSizeMB: 10 },
      status: 'published',
    },
    {
      service: 'frontend-app', environment: 'staging', schema: featureSchema._id,
      description: 'Frontend feature flags staging',
      values: { enableNewUI: true, enableBetaFeatures: true, maintenanceMode: false, maxUploadSizeMB: 50 },
      status: 'published',
    },
  ];

  for (const data of configData) {
    const config = await Config.create({ ...data, version: 1, createdBy: admin._id });
    const hash = await gitService.commitConfig(data.service, data.environment, data.values,
      `seed: initial ${data.service}/${data.environment} config`, 'seed-script');
    config.gitCommitHash = hash;
    await config.save();
  }
  console.log('✅ Created 7 configs across 3 services and environments');

  // ─── Audit Logs ───────────────────────────────────────────────────────────────
  await AuditLog.insertMany([
    { action: 'CONFIG_PUBLISHED', resource: 'config', username: 'admin', ip: '127.0.0.1', success: true, details: { service: 'auth-service', environment: 'production' } },
    { action: 'USER_LOGIN', resource: 'auth', username: 'editor', ip: '192.168.1.10', success: true },
    { action: 'CONFIG_CREATED', resource: 'config', username: 'editor', ip: '192.168.1.10', success: true, details: { service: 'frontend-app' } },
    { action: 'CONFIG_ROLLBACK', resource: 'config', username: 'admin', ip: '127.0.0.1', success: true, details: { service: 'payment-service', reason: 'Bad deploy' } },
    { action: 'USER_LOGIN', resource: 'auth', username: 'viewer', ip: '10.0.0.5', success: false, details: { reason: 'Invalid password' } },
  ]);
  console.log('✅ Created audit log entries\n');

  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('🎉 Seed complete! Demo credentials:');
  console.log('   admin  / Admin@123456   (full access)');
  console.log('   editor / Editor@123456  (create/edit)');
  console.log('   viewer / Viewer@123456  (read-only)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  await mongoose.disconnect();
  process.exit(0);
}

seed().catch((err) => {
  console.error('❌ Seed failed:', err);
  process.exit(1);
});
