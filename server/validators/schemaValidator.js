const Ajv = require('ajv');
const addFormats = require('ajv-formats');

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);

// Built-in schema templates
const TEMPLATES = {
  database: {
    name: 'Database Config',
    description: 'Standard database connection schema',
    jsonSchema: {
      type: 'object',
      required: ['host', 'port', 'database'],
      properties: {
        host: { type: 'string', format: 'hostname', description: 'DB host' },
        port: { type: 'integer', minimum: 1, maximum: 65535, description: 'DB port' },
        database: { type: 'string', minLength: 1 },
        username: { type: 'string' },
        password: { type: 'string', 'x-secret': true },
        ssl: { type: 'boolean', default: false },
        poolSize: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
      },
      additionalProperties: false,
    },
  },
  api: {
    name: 'API Service Config',
    description: 'External API integration schema',
    jsonSchema: {
      type: 'object',
      required: ['baseUrl'],
      properties: {
        baseUrl: { type: 'string', format: 'uri' },
        apiKey: { type: 'string', 'x-secret': true },
        timeout: { type: 'integer', minimum: 100, maximum: 60000, default: 5000 },
        retries: { type: 'integer', minimum: 0, maximum: 10, default: 3 },
        rateLimit: { type: 'integer', minimum: 1 },
      },
    },
  },
  feature_flags: {
    name: 'Feature Flags Config',
    description: 'Boolean feature toggles',
    jsonSchema: {
      type: 'object',
      properties: {
        enableNewUI: { type: 'boolean', default: false },
        enableBetaFeatures: { type: 'boolean', default: false },
        maintenanceMode: { type: 'boolean', default: false },
        maxUploadSizeMB: { type: 'integer', minimum: 1, maximum: 100 },
      },
    },
  },
  cache: {
    name: 'Cache Config',
    description: 'Redis/cache configuration schema',
    jsonSchema: {
      type: 'object',
      required: ['host', 'port'],
      properties: {
        host: { type: 'string' },
        port: { type: 'integer', minimum: 1, maximum: 65535 },
        password: { type: 'string', 'x-secret': true },
        ttl: { type: 'integer', minimum: 0 },
        maxMemoryMB: { type: 'integer', minimum: 1 },
        db: { type: 'integer', minimum: 0, maximum: 15, default: 0 },
      },
    },
  },
};

const validate = (config, jsonSchema) => {
  const validateFn = ajv.compile(jsonSchema);
  const valid = validateFn(config);
  if (!valid) {
    const errors = validateFn.errors.map(e => ({
      field: e.instancePath || e.params?.missingProperty || 'root',
      message: e.message,
      params: e.params,
    }));
    return { valid: false, errors };
  }
  return { valid: true, errors: [] };
};

module.exports = { validate, TEMPLATES };
