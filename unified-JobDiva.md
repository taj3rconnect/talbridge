# Migration Plan: JobDiva Direct → Unified ATS Gateway

**Goal:** Replace all direct JobDiva API calls in JobTalk with a Unified ATS Gateway,
making JobDiva the first connector. Nothing breaks during migration — old and new
run side by side, switched per tenant via feature flag.

---

## Current State: What Touches JobDiva

### Backend Files (40 files)

```
SERVICES (11 files)
├── jobDivaCredentials.service.ts    ← Auth + token management
├── jobDivaRecruiter.service.ts      ← Recruiter sync
├── jobDivaCompany.service.ts        ← Company search + sync
├── jobDivaBilling.service.ts        ← Billing records
├── jobDivaSpread.service.ts         ← Revenue spread data
├── job.service.ts                   ← 15+ JD API calls (HEAVIEST FILE)
├── contact.service.ts               ← Candidate lookup by JD ID
├── jdJobsSync.service.ts            ← Job sync cron (14-day chunks)
├── atsSubmittals.service.ts         ← Submittal/interview/hire sync
├── atsUser.service.ts               ← ATS user sync
└── cron.service.ts                  ← Triggers sync jobs

CONTROLLERS (5 files)
├── jobDivaCredentials.controller.ts
├── jobDivaRecruiter.controller.ts
├── jobDivaCompany.controller.ts
├── jobDivaBilling.controller.ts
└── job.controller.ts                ← 8 JD-specific handlers

ROUTES (6 files)
├── jobDivaCredentials.route.ts      → /jobdiva-credentials (CRUD)
├── jobDivaRecruiter.route.ts        → /jobdiva-recruiter
├── jobDivaCompany.route.ts          → /jobdiva-company/*
├── jobDivaBilling.route.ts          → /jobdiva-billing/*
├── job.route.ts                     → /jobs/jobDiva/* (11 endpoints)
└── index.ts                         → Registers all above

VALIDATIONS (3 files)
├── jobDivaCredentials.validation.ts
├── jobDivaCompany.validation.ts
└── job.validation.ts                ← fetchCandidatesWithSkills schema

CONFIG (1 file)
└── roles.ts                         → getJobDivaIntegrations, manageJobDivaIntegrations

UTILS (1 file)
└── helper.ts                        → jonDivaAPIUrl, jonDivaAPIUrlV1 constants
```

### Frontend Files (12 files)

```
SERVICES (3 files)
├── jobDiva.service.ts               → Credentials CRUD + manual sync
├── jobDivaRecruiter.service.ts      → Recruiter list/create
└── jobDivaCompany.service.ts        → Company search/sync

COMPONENTS (5 files)
├── settings/Integrations.tsx         → JD connect/disconnect UI
├── settings/AddUserFromJobDiva.tsx   → Auto-sync user toggle
├── settings/AtsJobTypeSelection.tsx  → JD job type mapping
├── campaign-wizard/jobDivaCampaigns.tsx     → JD campaign picker
└── express-campaign-wizard/jobDivaCampaigns.tsx → Express variant

PAGES (4 files)
├── SettingsPage.tsx                  → Integrations tab
├── AtsRecruiterPage.tsx             → JD recruiter sync UI
├── SubmittalTable.tsx               → jobDivaId field in table
└── talentos/TGPTPageInner.tsx       → JD embed endpoint
```

### Database (Prisma)

```
MODEL: JobDivaCredentials
  id        Int      @id @default(autoincrement())
  clientId  String
  username  String
  password  String   (encrypted)
  tenantId  Int?     @unique
  tenant    Tenant?  @relation

FIELDS on other models:
  Contact.jobDivaContactId   String?
  Job.jobDivaJobId           Int?
  Recruiter.atsRecruiterId   Int?
  Tenant.jobDivaCredentials  Relation
```

### Redis Keys

```
  jobDivaToken           → Cached JWT (TTL: 86400s / 24h)
```

### RBAC Permissions

```
  getJobDivaIntegrations      → ADMIN
  manageJobDivaIntegrations   → ADMIN
```

---

## Migration Strategy: Parallel Running with Feature Flag

```
  PHASE 1-3: Both paths exist simultaneously
  ─────────────────────────────────────────

  Request arrives at JobTalk API
         │
         ▼
  ┌──────────────────┐
  │ Check tenant flag │
  │ use_unified_ats?  │
  └────┬─────────┬───┘
       │         │
    false       true
       │         │
       ▼         ▼
  ┌─────────┐ ┌──────────────┐
  │ LEGACY  │ │   UNIFIED    │
  │ Direct  │ │   Gateway    │
  │ JD call │ │   Client     │
  └────┬────┘ └──────┬───────┘
       │              │
       ▼              ▼
    JobDiva      ATS Gateway
    API v2       (port 8050)
                      │
                      ▼
                 JD Connector
                      │
                      ▼
                  JobDiva
                  API v2

  PHASE 4: Legacy path removed
  ─────────────────────────────
  All tenants on unified. Legacy code deleted.
```

---

## Phase 0: Gateway Scaffold (No JobTalk Changes)

**Duration:** 3 days
**Risk to existing app: ZERO** — This is a standalone new service.

### 0.1 Create gateway project

```
jobtalk-app-mono/
└── ats-gateway/                     ← NEW directory
    ├── src/
    │   ├── server.ts                # Fastify on port 8050
    │   ├── config.ts                # Env vars
    │   ├── core/
    │   │   ├── types.ts             # 10 unified entity interfaces
    │   │   ├── connector.interface.ts
    │   │   ├── errors.ts
    │   │   └── capabilities.ts
    │   ├── api/
    │   │   ├── candidates.routes.ts
    │   │   ├── jobs.routes.ts
    │   │   ├── applications.routes.ts
    │   │   ├── companies.routes.ts
    │   │   ├── users.routes.ts
    │   │   ├── activities.routes.ts
    │   │   ├── connections.routes.ts
    │   │   └── passthrough.routes.ts
    │   ├── connectors/
    │   │   ├── registry.ts
    │   │   └── jobdiva/             # First connector
    │   │       ├── connector.ts
    │   │       ├── mapper.ts
    │   │       ├── auth.ts
    │   │       └── types.ts
    │   ├── db/
    │   │   ├── schema.ts            # Drizzle + Postgres
    │   │   └── migrations/
    │   └── utils/
    │       ├── encryption.ts
    │       └── rate-limiter.ts
    ├── Dockerfile
    ├── docker-compose.yml           # Gateway + its own PG + Redis
    ├── package.json
    └── tsconfig.json
```

### 0.2 Docker Compose

```yaml
# ats-gateway/docker-compose.yml
services:
  ats-gateway:
    build: .
    ports:
      - "8050:8050"
    environment:
      DATABASE_URL: postgres://ats:secret@gateway-db:5432/ats_gateway
      REDIS_URL: redis://gateway-redis:6379
      ENCRYPTION_KEY: ${ATS_ENCRYPTION_KEY}
    depends_on: [gateway-db, gateway-redis]

  gateway-db:
    image: postgres:16-alpine
    ports: ["5440:5432"]
    environment:
      POSTGRES_DB: ats_gateway
      POSTGRES_USER: ats
      POSTGRES_PASSWORD: secret
    volumes: [gateway-pgdata:/var/lib/postgresql/data]

  gateway-redis:
    image: redis:7-alpine
    ports: ["6390:6379"]

volumes:
  gateway-pgdata:
```

### 0.3 Deliverables

- [ ] Gateway boots and responds to `GET /health`
- [ ] Connection CRUD endpoints work (`POST /ats/connections`)
- [ ] DB tables created: `ats_connections`, `ats_entities`, `ats_sync_runs`
- [ ] Encryption works for credentials at rest

---

## Phase 1: JobDiva Connector (No JobTalk Changes Yet)

**Duration:** 5 days
**Risk to existing app: ZERO** — Gateway runs independently.

### 1.1 Port auth logic

**Source:** `app_api/src/services/jobDivaCredentials.service.ts`
**Target:** `ats-gateway/src/connectors/jobdiva/auth.ts`

```
What to port:
  - jobDivaLoginToken() → authenticate() in connector
  - Token caching in Redis (keep 24h TTL)
  - Auto-refresh on 401

What changes:
  - Credentials come from ats_connections table (encrypted), not JobDivaCredentials model
  - Redis key changes: jobDivaToken → ats:token:{connection_id}
```

### 1.2 Port API calls to mapper

**Source → Target mapping for each API call:**

```
JOB ENDPOINTS
  Source: job.service.ts
  Target: ats-gateway/src/connectors/jobdiva/connector.ts

  quickJobSearch         → searchJobs()
  bi/JobDetail           → getJob()
  bi/JobsDetail          → getJob() × N  (loop, no batch in unified)
  jobdiva/SearchJob      → listJobs({ status: 'OPEN' })
  jobdiva/updateJob      → updateJob()  (capability: jobs.update = true)
  jobdiva/JobAgentSearch → searchJobs()  (different params)
  bi/NewUpdatedJobRecords→ listJobs({ modified_after })
  bi/OpenJobsList        → listJobs({ status: 'OPEN' })

CANDIDATE ENDPOINTS
  Source: job.service.ts, contact.service.ts
  Target: connector.ts

  bi/CandidatesDetail       → getCandidate() × N
  bi/CandidateDetail        → getCandidate()
  quickCandidateProfileSearch→ searchCandidates()
  jobdiva/TalentSearch      → searchCandidates()  (skills + location)
  jobdiva/JobAgentSearch    → searchCandidates()  (job-context search)
  bi/CandidateResumesDetail → getCandidate() (resume_urls in response)
  bi/ResumeDetail           → passthrough (resume text, JD-specific)

ACTIVITY ENDPOINTS
  Source: job.service.ts
  Target: connector.ts

  jobdiva/createCandidateNote → createActivity({ type: 'NOTE' })
  bi/ActionTypeList           → passthrough (JD-specific metadata)

COMPANY ENDPOINTS
  Source: jobDivaCompany.service.ts
  Target: connector.ts

  jobdiva/searchCompany → searchCompanies()
  bi/CompanyDetail      → getCompany()

USER ENDPOINTS
  Source: jobDivaRecruiter.service.ts
  Target: connector.ts

  bi/UsersList → listUsers()
  bi/UserDetail→ getUser()

BILLING / SPREAD (JD-SPECIFIC — passthrough only)
  Source: jobDivaBilling.service.ts, jobDivaSpread.service.ts
  Target: passthrough

  bi/NewUpdatedBillingRecords → passthrough()
  jobdiva/Spread              → passthrough()
```

### 1.3 Build mapper.ts

**Source:** `app_api/src/utils/helper.ts` (state/country mapping functions)
**Target:** `ats-gateway/src/connectors/jobdiva/mapper.ts`

```typescript
// mapper.ts — translate JD responses to unified types

function mapJobDivaCandidate(jd: JDCandidateResponse): UnifiedCandidate {
  return {
    remote_id: String(jd.CANDIDATEID),
    provider: 'jobdiva',
    first_name: jd.FIRSTNAME,
    last_name: jd.LASTNAME,
    email_addresses: [{ value: jd.EMAIL, type: 'work' }],
    phone_numbers: [
      jd.HOMEPHONE && { value: jd.HOMEPHONE, type: 'home' },
      jd.WORKPHONE && { value: jd.WORKPHONE, type: 'work' },
      jd.CELLPHONE && { value: jd.CELLPHONE, type: 'mobile' },
    ].filter(Boolean),
    current_title: jd.TITLE || null,
    skills: jd.SKILLS ? jd.SKILLS.split(',').map(s => s.trim()) : [],
    address: {
      city: jd.CITY,
      state: jd.STATE,
      country: jd.COUNTRY,
      postal_code: jd.ZIPCODE,
    },
    status: 'ACTIVE',
    remote_data: jd,   // Preserve full JD response
    // ...
  };
}

function mapJobDivaJob(jd: JDJobResponse): UnifiedJob {
  return {
    remote_id: String(jd.JOBID),
    provider: 'jobdiva',
    title: jd.JOBTITLE,
    code: String(jd.JOBID),
    description: jd.JOBDESCRIPTION,
    status: mapJobStatus(jd.JOBSTATUS),  // 'Open'→'OPEN', etc.
    type: mapJobType(jd.POSITIONTYPE),
    salary_min: jd.PAYRATE_FROM,
    salary_max: jd.PAYRATE_TO,
    // ...
    remote_data: jd,
  };
}
```

### 1.4 Deliverables

- [ ] `GET /ats/jobs?connection_id=X` returns unified jobs from JobDiva
- [ ] `GET /ats/candidates?connection_id=X` returns unified candidates
- [ ] `GET /ats/companies?connection_id=X` returns unified companies
- [ ] `GET /ats/users?connection_id=X` returns unified users
- [ ] `POST /ats/activities` creates note in JobDiva
- [ ] `POST /ats/passthrough` forwards raw request to JobDiva
- [ ] All responses match unified schema
- [ ] Token refresh works (force expire, verify auto-refresh)

---

## Phase 2: Gateway Client in JobTalk (Parallel Path)

**Duration:** 3 days
**Risk: LOW** — Adding new code alongside old. Feature flag controls routing.

### 2.1 Create gateway client

**New file:** `app_api/src/services/atsGateway.client.ts`

```typescript
// Single file — all ATS calls go through here
import axios from 'axios';
import { getNamespace } from 'cls-hooked';

const gateway = axios.create({
  baseURL: process.env.ATS_GATEWAY_URL || 'http://localhost:8050',
  timeout: 30000,
});

// Auto-inject tenant ID (same CLS namespace as prisma-tenancy)
gateway.interceptors.request.use((config) => {
  const ns = getNamespace('prisma-tenancy');
  const tenantId = ns?.get('tenantId');
  if (tenantId) config.headers['X-Tenant-Id'] = tenantId;
  return config;
});

export const atsGateway = {
  // Connection management
  createConnection: (data) => gateway.post('/ats/connections', data),
  getConnections: () => gateway.get('/ats/connections'),
  testConnection: (id) => gateway.post(`/ats/connections/${id}/test`),
  deleteConnection: (id) => gateway.delete(`/ats/connections/${id}`),

  // Candidates
  searchCandidates: (params) => gateway.get('/ats/candidates/search', { params }),
  getCandidate: (id) => gateway.get(`/ats/candidates/${id}`),

  // Jobs
  listJobs: (params) => gateway.get('/ats/jobs', { params }),
  getJob: (id) => gateway.get(`/ats/jobs/${id}`),
  searchJobs: (params) => gateway.get('/ats/jobs/search', { params }),
  updateJob: (id, data) => gateway.patch(`/ats/jobs/${id}`, data),

  // Applications
  listApplications: (params) => gateway.get('/ats/applications', { params }),

  // Companies
  searchCompanies: (params) => gateway.get('/ats/companies/search', { params }),
  getCompany: (id) => gateway.get(`/ats/companies/${id}`),

  // Users
  listUsers: (params) => gateway.get('/ats/users', { params }),
  getUser: (id) => gateway.get(`/ats/users/${id}`),

  // Activities
  createActivity: (data) => gateway.post('/ats/activities', data),

  // Passthrough (JD-specific stuff)
  passthrough: (req) => gateway.post('/ats/passthrough', req),
};
```

### 2.2 Add feature flag

**Modify:** `app_api/prisma/schema.prisma`

```prisma
model Tenant {
  // ... existing fields
  useUnifiedAts  Boolean  @default(false)   // ← ADD THIS
}
```

**New helper:** `app_api/src/utils/ats-routing.ts`

```typescript
export async function useUnifiedAts(tenantId: number): Promise<boolean> {
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  return tenant?.useUnifiedAts ?? false;
}
```

### 2.3 Deliverables

- [ ] `atsGateway.client.ts` created, can call gateway
- [ ] `useUnifiedAts` flag added to Tenant model
- [ ] `yarn db:push` applies schema change
- [ ] No existing behavior changed (flag defaults to false)

---

## Phase 3: Rewire Services Behind Flag (The Big One)

**Duration:** 7 days
**Risk: MEDIUM** — Modifying existing files. Flag ensures rollback safety.

### 3.1 Service-by-service rewiring

Each service gets an if/else: flag on → gateway, flag off → legacy.

#### 3.1.1 Credentials Management

**File:** `app_api/src/services/jobDivaCredentials.service.ts`

```
BEFORE:
  createJobDivaCredentials() → INSERT INTO JobDivaCredentials
  jobDivaLoginToken()        → Call JD /v2/login, cache in Redis

AFTER (when useUnifiedAts=true):
  createJobDivaCredentials() → atsGateway.createConnection({
                                 provider: 'jobdiva',
                                 credentials: { clientId, username, password }
                               })
  jobDivaLoginToken()        → NOT CALLED (gateway handles auth)

AFTER (when useUnifiedAts=false):
  No change — legacy path unchanged
```

#### 3.1.2 Job Service (Heaviest — 15+ JD calls)

**File:** `app_api/src/services/job.service.ts`

Replace each function that calls JD API:

```
FUNCTION                         LEGACY (flag=false)              UNIFIED (flag=true)
──────────────────────          ─────────────────────            ──────────────────────
getJobByJobDivaId()             GET quickJobSearch               atsGateway.searchJobs({ code: id })
getJobDetailsFromJobDiva()      GET bi/JobDetail                 atsGateway.getJob(id)
generateSkillsAndTitles()       GET quickJobSearch → LLM         atsGateway.getJob(id) → LLM
fetchCandidatesWithSkills()     POST TalentSearch                atsGateway.searchCandidates(params)
updateNote()                    POST createCandidateNote         atsGateway.createActivity({ type:'NOTE' })
getATSActions()                 GET ActionTypeList               atsGateway.passthrough(...)
```

**Implementation pattern:**

```typescript
// In job.service.ts — example for one function

const getJobDetailsFromJobDiva = async (jobDivaId: string, tenantId: number) => {
  if (await useUnifiedAts(tenantId)) {
    // NEW PATH: Through gateway
    const { data } = await atsGateway.getJob(jobDivaId);
    return {
      // Map unified response back to shape JobTalk expects
      JOBID: data.data.remote_id,
      JOBTITLE: data.data.title,
      JOBDESCRIPTION: data.data.description,
      CITY: data.data.locations?.[0]?.city,
      STATE: data.data.locations?.[0]?.state,
      // ... existing field names so callers don't break
    };
  }

  // LEGACY PATH: Direct JD call (unchanged)
  const token = await jobDivaCredentialsService.jobDivaLoginToken(tenantId);
  const { data } = await axios.get(`${jonDivaAPIUrl}/bi/JobDetail`, {
    headers: { Authorization: `Bearer ${token}` },
    params: { jobId: jobDivaId },
  });
  return data;
};
```

#### 3.1.3 Contact Service

**File:** `app_api/src/services/contact.service.ts`

```
getContactByJobDivaId()  →  atsGateway.getCandidate(remoteId)
                             Map response to Contact shape
```

#### 3.1.4 Company Service

**File:** `app_api/src/services/jobDivaCompany.service.ts`

```
searchCompanies()  →  atsGateway.searchCompanies(params)
syncCompanies()    →  atsGateway.listCompanies() + upsert to Client table
getCompanyDetail() →  atsGateway.getCompany(id)
```

#### 3.1.5 Recruiter Service

**File:** `app_api/src/services/jobDivaRecruiter.service.ts`

```
syncRecruiters()        →  atsGateway.listUsers() + upsert
jobDivaRecruiterList()  →  atsGateway.listUsers(params)
```

#### 3.1.6 Billing & Spread (JD-specific, passthrough only)

**Files:** `jobDivaBilling.service.ts`, `jobDivaSpread.service.ts`

```
getNewUpdatedBillingRecords()  →  atsGateway.passthrough({
                                     method: 'GET',
                                     path: '/bi/NewUpdatedBillingRecords',
                                     params: { fromDate, toDate }
                                   })

getSpreadData()                →  atsGateway.passthrough({
                                     method: 'GET',
                                     path: '/jobdiva/Spread',
                                     params: { fromDate, toDate }
                                   })
```

#### 3.1.7 Sync Services

**Files:** `jdJobsSync.service.ts`, `atsSubmittals.service.ts`, `atsUser.service.ts`

```
When useUnifiedAts=true:
  - Gateway sync engine handles all polling
  - JobTalk cron.service.ts skips JD sync calls
  - Data available via atsGateway.listJobs({ modified_after })
  - Submittals via atsGateway.listApplications({ modified_after })
```

### 3.2 Route updates

**File:** `app_api/src/routes/v1/index.ts`

```typescript
// Keep ALL existing routes working (legacy path)
// Add NEW unified routes alongside

// EXISTING (keep):
router.use('/jobdiva-credentials', jobDivaCredentialsRoute);
router.use('/jobdiva-company', jobDivaCompanyRoute);
router.use('/jobdiva-billing', jobDivaBillingRoute);
router.use('/jobdiva-recruiter', jobDivaRecruiterRoute);

// NEW (add):
router.use('/ats', atsRoute);  // Proxies to gateway OR handles unified
```

**New file:** `app_api/src/routes/v1/ats.route.ts`

```
POST   /ats/connections          → Create ATS connection
GET    /ats/connections          → List connections
DELETE /ats/connections/:id      → Remove connection
POST   /ats/connections/:id/test → Test health
GET    /ats/providers            → List supported ATS
```

### 3.3 Frontend updates

**File:** `app_client/src/components/settings/Integrations.tsx`

```
When tenant.useUnifiedAts:
  - Show provider picker (dropdown: JobDiva, Ceipal, Bullhorn, ...)
  - Credential form adapts to provider's required fields
  - Connection test uses /ats/connections/:id/test
  - Sync buttons call /ats/sync/trigger

When !tenant.useUnifiedAts:
  - Show existing JobDiva-specific UI (no change)
```

### 3.4 Deliverables

- [ ] Every JD API call in job.service.ts has unified branch
- [ ] contact.service.ts unified branch works
- [ ] Company search/sync works through gateway
- [ ] Recruiter sync works through gateway
- [ ] Billing/spread passthrough works
- [ ] Feature flag toggles between paths
- [ ] Existing tests still pass with flag=false
- [ ] New integration tests pass with flag=true
- [ ] Frontend settings page shows provider picker when flag=true

---

## Phase 4: Database Migration

**Duration:** 2 days
**Risk: LOW** — Additive changes only. Old columns kept.

### 4.1 Schema changes

```prisma
model Tenant {
  // KEEP existing:
  jobDivaCredentials  JobDivaCredentials[]

  // ADD:
  useUnifiedAts       Boolean  @default(false)
  atsConnectionId     String?  // UUID of gateway connection
}

model Contact {
  // KEEP (don't rename yet):
  jobDivaContactId    String?

  // ADD alongside:
  atsRemoteId         String?  // Unified remote ID
  atsProvider         String?  // 'jobdiva', 'ceipal', etc.
}

model Job {
  // KEEP (don't rename yet):
  jobDivaJobId        Int?

  // ADD alongside:
  atsRemoteJobId      String?
  atsProvider         String?
}
```

**Why keep old columns:** Until all tenants migrate, legacy code needs them.
After Phase 5 (cleanup), they get removed.

### 4.2 Data migration script

```typescript
// scripts/migrate-jd-to-unified.ts
// Run per tenant when switching their flag to true

async function migrateToUnified(tenantId: number) {
  // 1. Create gateway connection from JobDivaCredentials
  const jdCreds = await prisma.jobDivaCredentials.findUnique({
    where: { tenantId }
  });
  const connection = await atsGateway.createConnection({
    provider: 'jobdiva',
    credentials: {
      clientId: jdCreds.clientId,
      username: jdCreds.username,
      password: decrypt(jdCreds.password),
    }
  });

  // 2. Update tenant
  await prisma.tenant.update({
    where: { id: tenantId },
    data: {
      useUnifiedAts: true,
      atsConnectionId: connection.id,
    }
  });

  // 3. Copy reference IDs
  await prisma.$executeRaw`
    UPDATE "Contact"
    SET "atsRemoteId" = "jobDivaContactId",
        "atsProvider" = 'jobdiva'
    WHERE "tenantId" = ${tenantId}
      AND "jobDivaContactId" IS NOT NULL
  `;

  await prisma.$executeRaw`
    UPDATE "Job"
    SET "atsRemoteJobId" = CAST("jobDivaJobId" AS TEXT),
        "atsProvider" = 'jobdiva'
    WHERE "tenantId" = ${tenantId}
      AND "jobDivaJobId" IS NOT NULL
  `;

  // 4. Trigger initial gateway sync
  await atsGateway.triggerSync(connection.id);
}
```

---

## Phase 5: Tenant-by-Tenant Rollout

**Duration:** 2 weeks (overlap with Phase 4)

```
ROLLOUT ORDER:

Week 1:
  1. Demo tenant (tenant_id=6)        ← Test internally first
     - Run migration script
     - Flip flag: useUnifiedAts=true
     - Test all workflows: campaigns, job search, candidate fetch
     - Monitor for 48h

  2. Aptask (tenant_id=1)             ← Primary tenant
     - Same process
     - Monitor for 72h

Week 2:
  3. ETeam (tenant_id=2)
  4. DiverseLynx (tenant_id=3)
  5. LTTS (tenant_id=4)
  6. Sunrise (tenant_id=5)

ROLLBACK:
  If issues on any tenant:
    UPDATE "Tenant" SET "useUnifiedAts" = false WHERE id = X;
  Instant rollback, legacy path takes over immediately.
```

---

## Phase 6: Cleanup (Remove Legacy Code)

**Duration:** 2 days
**Prerequisite:** All tenants on unified for 2+ weeks, no rollbacks.

### Delete these files:

```
BACKEND:
  rm app_api/src/services/jobDivaCredentials.service.ts
  rm app_api/src/services/jobDivaRecruiter.service.ts
  rm app_api/src/services/jobDivaCompany.service.ts
  rm app_api/src/services/jobDivaBilling.service.ts
  rm app_api/src/services/jobDivaSpread.service.ts
  rm app_api/src/services/jdJobsSync.service.ts
  rm app_api/src/controllers/jobDivaCredentials.controller.ts
  rm app_api/src/controllers/jobDivaRecruiter.controller.ts
  rm app_api/src/controllers/jobDivaCompany.controller.ts
  rm app_api/src/controllers/jobDivaBilling.controller.ts
  rm app_api/src/routes/v1/jobDivaCredentials.route.ts
  rm app_api/src/routes/v1/jobDivaRecruiter.route.ts
  rm app_api/src/routes/v1/jobDivaCompany.route.ts
  rm app_api/src/routes/v1/jobDivaBilling.route.ts
  rm app_api/src/validations/jobDivaCredentials.validation.ts
  rm app_api/src/validations/jobDivaCompany.validation.ts

FRONTEND:
  rm app_client/src/services/jobDiva.service.ts
  rm app_client/src/services/jobDivaRecruiter.service.ts
  rm app_client/src/services/jobDivaCompany.service.ts
```

### Modify these files:

```
app_api/src/services/job.service.ts
  - Remove legacy branch from every function
  - Remove import of jobDivaCredentialsService
  - Remove import of jonDivaAPIUrl

app_api/src/services/contact.service.ts
  - Remove legacy branch

app_api/src/services/cron.service.ts
  - Remove JD sync triggers (gateway handles sync)

app_api/src/routes/v1/index.ts
  - Remove 4 jobDiva route registrations

app_api/src/routes/v1/job.route.ts
  - Remove /jobs/jobDiva/* endpoints
  - Replace with /jobs/ats/* endpoints pointing to gateway

app_api/src/config/roles.ts
  - Replace getJobDivaIntegrations → getAtsIntegrations
  - Replace manageJobDivaIntegrations → manageAtsIntegrations

app_api/src/utils/helper.ts
  - Remove jonDivaAPIUrl, jonDivaAPIUrlV1 constants

app_api/prisma/schema.prisma
  - DROP model JobDivaCredentials
  - Rename Contact.jobDivaContactId → atsRemoteId (migration)
  - Rename Job.jobDivaJobId → atsRemoteJobId (migration)
  - Remove Tenant.jobDivaCredentials relation
  - Remove Tenant.useUnifiedAts (no longer needed)

app_client/src/components/settings/Integrations.tsx
  - Remove legacy JobDiva-specific UI
  - Keep only unified provider picker
```

### Database migration:

```sql
-- After all tenants confirmed on unified
ALTER TABLE "Contact" DROP COLUMN "jobDivaContactId";
ALTER TABLE "Job" DROP COLUMN "jobDivaJobId";
DROP TABLE "JobDivaCredentials";
ALTER TABLE "Tenant" DROP COLUMN "useUnifiedAts";
```

---

## Timeline Summary

```
PHASE   WHAT                          DURATION   RISK     JOBTALK CHANGES
─────   ────                          ────────   ────     ───────────────
  0     Gateway scaffold              3 days     ZERO     None
  1     JobDiva connector             5 days     ZERO     None
  2     Gateway client + flag         3 days     LOW      1 new file + 1 schema field
  3     Rewire services               7 days     MEDIUM   Modify ~10 files (dual path)
  4     DB migration                  2 days     LOW      Additive columns only
  5     Tenant rollout                2 weeks    LOW      Flag flips only
  6     Cleanup                       2 days     LOW      Delete ~18 files
                                      ─────────
                                      ~5 weeks total
```

---

## Verification Checklist (Per Tenant, Before Flipping Flag)

```
JOB WORKFLOWS:
  [ ] Search jobs by keyword returns results
  [ ] Job detail page loads (title, description, location, skills)
  [ ] Generate skills + titles from job works
  [ ] Job list in campaign wizard populates

CANDIDATE WORKFLOWS:
  [ ] Talent search returns candidates
  [ ] Candidate detail loads (name, email, phone, skills)
  [ ] Candidate note creation works
  [ ] Campaign wizard candidate picker works

COMPANY WORKFLOWS:
  [ ] Company search returns results
  [ ] Company sync creates/updates Client records

RECRUITER WORKFLOWS:
  [ ] Recruiter list loads
  [ ] Recruiter sync creates users in DB

SYNC WORKFLOWS:
  [ ] Job sync pulls new/updated jobs
  [ ] Submittal sync works
  [ ] ATS user sync works

BILLING (PASSTHROUGH):
  [ ] Billing records fetch works
  [ ] Spread data fetch works

INTEGRATIONS UI:
  [ ] Connect credentials works
  [ ] Test connection shows green
  [ ] Disconnect removes connection
  [ ] Sync buttons trigger sync

EDGE CASES:
  [ ] Token expiry + auto-refresh works
  [ ] Rate limit (429) handled gracefully
  [ ] Network timeout doesn't crash
  [ ] Invalid credentials show clear error
  [ ] Missing optional fields don't throw
```

---

## Rollback Plan

```
IF gateway is down:
  → Tenant flag is checked client-side in JobTalk
  → Set useUnifiedAts=false on affected tenant
  → Legacy code takes over immediately
  → No restart needed (flag checked per-request)

IF gateway returns wrong data:
  → Compare remote_data (raw JD response) with legacy path
  → Fix mapper.ts in gateway
  → Redeploy gateway only (no JobTalk deploy)

IF migration script corrupts data:
  → atsRemoteId and atsProvider are NEW columns
  → Old columns (jobDivaContactId, jobDivaJobId) untouched
  → Reset: UPDATE Contact SET atsRemoteId=NULL, atsProvider=NULL WHERE tenantId=X
  → Flip flag back to false

Nuclear rollback:
  → docker compose -f ats-gateway/docker-compose.yml down
  → UPDATE Tenant SET useUnifiedAts=false;
  → App works exactly as before, zero downtime
```
