# ⬡ ConfigVault — Centralized Configuration Management System

A production-grade system that centralizes, validates, versions, and secures configuration for all your microservices.

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    CONFIGVAULT SYSTEM                       │
│                                                             │
│  ┌────────────┐    ┌─────────────────────────────────────┐ │
│  │ Dashboard  │    │     Express.js API Server           │ │
│  │ (Browser)  │───▶│  /api/configs   /api/schemas        │ │
│  └────────────┘    │  /api/versions  /api/audit          │ │
│                    └──────────────┬──────────────────────┘ │
│  ┌────────────┐                   │                         │
│  │Microservice│                   ▼                         │
│  │(pull config│    ┌─────────────────────────────────────┐ │
│  │on startup) │───▶│          MongoDB                    │ │
│  └────────────┘    │  configs/schemas/audit/users        │ │
│                    └──────────────┬──────────────────────┘ │
│                                   │                         │
│                    ┌──────────────▼──────────────────────┐ │
│                    │        Git Repository                │ │
│                    │  config-store/                       │ │
│                    │    production/auth-service.json      │ │
│                    │    staging/payment-service.json      │ │
│                    └─────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

---

## ✨ Core Features

### 1. 🌐 Centralized Server
- Single Express.js API distributes configs to ALL microservices
- Services pull config via `GET /api/configs/distribute/:service/:env`
- JWT auth for humans, `X-Service-Key` header for service-to-service

### 2. ✅ Schema-Based Validation (AJV)
- AJV v8 with `ajv-formats` for rich format validation
- Built-in templates: `database`, `api`, `feature_flags`, `cache`
- Custom keyword: `x-secret` (marks fields for auto-encryption)
- Real-time validation with field-level error reporting

### 3. 🔀 Version Control & Rollback (Git)
- Every config change committed to a local Git repository
- Full commit history per service+environment
- One-click rollback to any previous commit
- Git diff between any two versions

### 4. 🔐 Secure Configuration
- AES-256 encryption for all `x-secret` fields
- Encrypted values stored with `enc:` prefix
- Viewers see `••••••••`; admins/editors see decrypted values
- Role-based access: `admin` > `editor` > `viewer`
- Full audit log for every action

---

## 🚀 Quick Start

### 1. Install
```bash
npm install
```

### 2. Configure
```bash
cp .env.example .env
# Edit .env — set your MONGO_URI, JWT_SECRET, ENCRYPTION_KEY
```

### 3. Seed Database
```bash
npm run seed
```

### 4. Start
```bash
npm run dev      # development (nodemon)
npm start        # production
```

### 5. Open Dashboard
Navigate to **http://localhost:3000**

---

## 🔑 Demo Credentials

| Username | Password       | Role   | Permissions              |
|----------|---------------|--------|--------------------------|
| admin    | Admin@123456  | admin  | Full access + rollback   |
| editor   | Editor@123456 | editor | Create & edit configs    |
| viewer   | Viewer@123456 | viewer | Read-only, masked secrets|

---

## 📁 Project Structure

```
configvault/
├── server/
│   ├── index.js                  # Express entry point
│   ├── models/index.js           # User, Config, Schema, Service, AuditLog
│   ├── routes/
│   │   ├── auth.js               # Login, register, /me
│   │   ├── configs.js            # CRUD + distribute + publish
│   │   ├── schemas.js            # Schema CRUD + validate
│   │   ├── versions.js           # Git history, diff, rollback
│   │   ├── services.js           # Service registration
│   │   └── audit.js              # Audit log queries
│   ├── middleware/
│   │   ├── auth.js               # JWT, RBAC, audit middleware
│   │   └── errorHandler.js       # Global error handler
│   ├── validators/
│   │   └── schemaValidator.js    # AJV setup + templates
│   ├── services/
│   │   └── gitService.js         # Git ops via simple-git
│   └── utils/
│       ├── database.js           # MongoDB connection
│       ├── encryption.js         # AES-256
│       └── logger.js             # Winston logger
├── client/
│   └── index.html                # Single-file dashboard UI
├── scripts/
│   └── seed.js                   # Database + git seeder
├── config-store/                 # Git repo (auto-created)
├── logs/                         # App logs
├── .env.example
└── package.json
```

---

## 📡 Key API Endpoints

```
POST   /api/auth/login                          # Login
GET    /api/configs                             # List configs
POST   /api/configs                             # Create config
GET    /api/configs/distribute/:service/:env    # Service pull endpoint
POST   /api/configs/:id/publish                 # Publish config
GET    /api/schemas                             # List schemas
POST   /api/schemas/validate                    # Dry-run validation
GET    /api/versions/:service/:env              # Git history
POST   /api/versions/rollback/:service/:env     # Rollback
GET    /api/audit                               # Audit log
```

---

## 🔌 Service Integration

```javascript
// Microservice startup — pull config
const res = await fetch(
  'http://configvault:3000/api/configs/distribute/auth-service/production',
  { headers: { 'X-Service-Key': process.env.SERVICE_API_KEY } }
);
const { config } = await res.json();
// config.host, config.port, config.password (auto-decrypted)
```

---

## 🛡️ Security Model

| Role   | View | Create | Edit | Publish | Rollback | Audit |
|--------|------|--------|------|---------|----------|-------|
| admin  | ✅   | ✅     | ✅   | ✅      | ✅       | ✅    |
| editor | ✅   | ✅     | ✅   | ❌      | ❌       | ✅    |
| viewer | ✅*  | ❌     | ❌   | ❌      | ❌       | ❌    |

*Secrets masked as `••••••••`

---

## 📝 License
MIT
