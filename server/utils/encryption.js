const CryptoJS = require('crypto-js');

const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'configvault-enc-key-32chars!!!!!';
const ENC_PREFIX = 'enc:';

const encrypt = (value) => {
  if (typeof value !== 'string') value = JSON.stringify(value);
  const encrypted = CryptoJS.AES.encrypt(value, ENCRYPTION_KEY).toString();
  return `${ENC_PREFIX}${encrypted}`;
};

const decrypt = (value) => {
  if (!value || !value.startsWith(ENC_PREFIX)) return value;
  const encrypted = value.slice(ENC_PREFIX.length);
  const bytes = CryptoJS.AES.decrypt(encrypted, ENCRYPTION_KEY);
  return bytes.toString(CryptoJS.enc.Utf8);
};

const isEncrypted = (value) => typeof value === 'string' && value.startsWith(ENC_PREFIX);

const mask = (value) => '••••••••';

const encryptSecrets = (values, schema) => {
  if (!schema || !schema.jsonSchema || !schema.jsonSchema.properties) return values;
  const result = { ...values };
  const props = schema.jsonSchema.properties;
  for (const [key, def] of Object.entries(props)) {
    if (def['x-secret'] && result[key] && !isEncrypted(result[key])) {
      result[key] = encrypt(String(result[key]));
    }
  }
  return result;
};

const decryptSecrets = (values, schema, role) => {
  if (!schema || !schema.jsonSchema || !schema.jsonSchema.properties) return values;
  const result = { ...values };
  const props = schema.jsonSchema.properties;
  for (const [key, def] of Object.entries(props)) {
    if (def['x-secret'] && result[key]) {
      if (role === 'viewer') {
        result[key] = mask(result[key]);
      } else if (isEncrypted(result[key])) {
        result[key] = decrypt(result[key]);
      }
    }
  }
  return result;
};

module.exports = { encrypt, decrypt, isEncrypted, mask, encryptSecrets, decryptSecrets };
