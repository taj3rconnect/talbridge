# UnifiedATS — Implementation Plan

**Project:** Universal ATS Gateway for JobTalk
**Goal:** Replace direct JobDiva integration with a gateway that normalizes 90+ ATS providers behind one API. JobTalk code changes once; connectors multiply independently.

---

## Architecture Overview

```
    ┌────────────────────────────────────────────────────┐
    │                   JOBTALK                           │
    │                                                     │
    │   React Client ──► Express API                      │
    │                     │                               │
    │                     │  Single import:                │
    │                     │  atsGateway.client.ts          │
    │                     │                               │
    └─────────────────────┼───────────────────────────────┘
                          │
                          │  POST /ats/candidates/search
                          │  GET  /ats/jobs/:id
                          │  POST /ats/applications
                          │  (same API regardless of ATS)
                          │
                          ▼
    ┌─────────────────────────────────────────────────────┐
    │              ATS GATEWAY (port 8050)                 │
    │                                                      │
    │   ┌────────────────────────────────────────────┐    │
    │   │           Unified REST API                  │    │
    │   │  /candidates /jobs /applications            │    │
    │   │  /interviews /companies /users              │    │
    │   │  /offers /activities /departments            │    │
    │   │  /connections /sync /passthrough             │    │
    │   └──────────────────┬─────────────────────────┘    │
    │                      │                               │
    │   ┌──────────────────┴─────────────────────────┐    │
    │   │           Connector Router                  │    │
    │   │   tenant_id → connection → provider         │    │
    │   │   → load correct connector                  │    │
    │   └──┬──────────┬──────────┬──────────┬────────┘    │
    │      │          │          │          │              │
    │      ▼          ▼          ▼          ▼              │
    │   ┌──────┐  ┌──────┐  ┌──────┐  ┌──────────┐       │
    │   │ API  │  │ API  │  │ API  │  │ Browser  │       │
    │   │ JD   │  │ CEI  │  │ BH   │  │ Scraper  │       │
    │   └──┬───┘  └──┬───┘  └──┬───┘  └────┬─────┘       │
    └──────┼─────────┼─────────┼────────────┼─────────────┘
           │         │         │            │
           ▼         ▼         ▼            ▼
       JobDiva    Ceipal    Bullhorn    Any ATS
       REST API   REST API  REST API   Web UI
```

---

## Connector Types

```
  TYPE 1: API CONNECTOR              TYPE 2: BROWSER CONNECTOR
  (ATS has REST/SOAP API)            (No API or API access denied)

  Gateway                            Gateway
    │                                  │
    ▼                                  ▼
  ┌─────────────────┐              ┌─────────────────────────┐
  │ API Connector    │              │ Browser Connector        │
  │                  │              │                          │
  │ 1. Map params    │              │ 1. Get/create session    │
  │ 2. Call REST API │              │ 2. Navigate to page      │
  │ 3. Map response  │              │ 3. Fill forms / click    │
  │ 4. Return unified│              │ 4. Scrape DOM data       │
  └────────┬─────────┘              │ 5. Map to unified        │
           │                        │ 6. Screenshot on error   │
           ▼                        └────────┬────────────────┘
    ATS REST API                             │
                                             ▼
                                      Playwright Browser
                                             │
                                             ▼
                                       ATS Web UI


  TYPE 3: HYBRID CONNECTOR
  (Partial API + browser for gaps)

  Gateway
    │
    ├──► API calls (jobs, candidates)  ──► ATS REST API
    │
    └──► Browser calls (activities,    ──► Playwright ──► ATS Web UI
         notes, uploads)
```

---

## Data Flow: How a Request Travels

```
  JobTalk Express API
      │
      │  atsGateway.searchCandidates({ skills: ['Python'], location: 'NYC' })
      │
      ▼
  Gateway: GET /ats/candidates/search?skills=Python&location=NYC
      │
      │  1. Read X-Tenant-Id header
      │  2. Look up ats_connections WHERE tenant_id = X
      │  3. Get provider = 'ceipal', credentials (decrypted)
      │  4. Load CeipalConnector from registry
      │
      ▼
  CeipalConnector.searchCandidates(params)
      │
      │  1. Map unified params → Ceipal params:
      │     skills=Python → (no direct mapping, search after fetch)
      │     location=NYC  → state=NY (map city→state)
      │
      │  2. Call Ceipal API:
      │     GET https://api.ceipal.com/v1/getApplicantsList
      │     Authorization: Bearer {token}
      │
      │  3. Map Ceipal response → UnifiedCandidate[]:
      │     applicant_id → remote_id
      │     firstname    → first_name
      │     lastname     → last_name
      │     email        → email_addresses[0]
      │     skills       → skills
      │     ...
      │
      ▼
  Return to JobTalk:
  {
    data: UnifiedCandidate[],
    pagination: { page: 1, total: 47, has_next: true },
    meta: { provider: 'ceipal', warnings: ['skills filter applied client-side'] }
  }
```

---

## Sync Engine

```
  ┌──────────────────────────────────────────────────────┐
  │                    SYNC ENGINE                        │
  │                                                       │
  │   ┌─────────┐     ┌─────────┐     ┌─────────┐       │
  │   │  Cron   │     │ Webhook │     │ Manual  │       │
  │   │ Trigger │     │ Receiver│     │ Trigger │       │
  │   └────┬────┘     └────┬────┘     └────┬────┘       │
  │        │               │               │             │
  │        └───────────────┼───────────────┘             │
  │                        │                              │
  │                        ▼                              │
  │              ┌──────────────────┐                     │
  │              │  Sync Dispatcher │                     │
  │              │                  │                     │
  │              │  For each entity:│                     │
  │              │  - candidates    │                     │
  │              │  - jobs          │                     │
  │              │  - applications  │                     │
  │              │  - interviews    │                     │
  │              └────────┬─────────┘                     │
  │                       │                               │
  │                       ▼                               │
  │   ┌───────────────────────────────────────────┐      │
  │   │  1. Read cursor from ats_connections      │      │
  │   │  2. Call connector.list(modified_after)    │      │
  │   │  3. Diff with ats_entities cache          │      │
  │   │  4. Upsert changed records                │      │
  │   │  5. Update cursor                         │      │
  │   │  6. Emit events (candidate.updated, etc.) │      │
  │   │  7. Log sync run to ats_sync_runs         │      │
  │   └───────────────────────────────────────────┘      │
  │                                                       │
  │   POLLING FREQUENCY:                                  │
  │   ┌──────────────┬────────────────┐                   │
  │   │ API connectors│  Every 30-60m  │                  │
  │   │ Browser conn. │  Every 4-6h    │                  │
  │   │ Webhook-based │  Real-time     │                  │
  │   └──────────────┴────────────────┘                   │
  └──────────────────────────────────────────────────────┘
```

---

## Browser Pool Architecture

```
  ┌────────────────────────────────────────────────────┐
  │             BROWSER POOL MANAGER                    │
  │                                                     │
  │   Request Queue (BullMQ / Redis)                    │
  │   ┌──────┬──────┬──────┬──────┬──────┐             │
  │   │ req1 │ req2 │ req3 │ req4 │ ...  │             │
  │   └──┬───┴──┬───┴──┬───┴──────┴──────┘             │
  │      │      │      │                                │
  │      ▼      ▼      ▼                                │
  │   ┌──────────────────────────────┐                  │
  │   │     Session Manager          │                  │
  │   │                              │                  │
  │   │  session_key = tenant:provider│                 │
  │   │  Max concurrent = 5          │                  │
  │   │  Session TTL = 30min         │                  │
  │   │  Cookie persistence = Redis  │                  │
  │   └──────┬──────────┬───────────┘                  │
  │          │          │                               │
  │     ┌────▼────┐ ┌───▼─────┐                        │
  │     │ Worker  │ │ Worker  │  (Playwright containers)│
  │     │ Chrome  │ │ Chrome  │                         │
  │     │ Session │ │ Session │                         │
  │     └─────────┘ └─────────┘                         │
  │                                                     │
  │   On failure:                                       │
  │   1. Screenshot saved                               │
  │   2. Retry with backoff (1s, 5s, 30s)              │
  │   3. Re-login if session expired                    │
  │   4. Alert after 3 failures                         │
  └────────────────────────────────────────────────────┘
```

---

## Multi-Tenant Connection Model

```
  TENANT: Aptask (tenant_id=1)
  ┌────────────────────────────────────────┐
  │  Connection 1: JobDiva (API)           │
  │  credentials: {clientId, user, pass}   │
  │  status: connected                     │
  │  sync: every 30min                     │
  ├────────────────────────────────────────┤
  │  Connection 2: Ceipal (API)            │
  │  credentials: {email, pass, api_key}   │
  │  status: connected                     │
  │  sync: every 60min                     │
  └────────────────────────────────────────┘

  TENANT: ETeam (tenant_id=2)
  ┌────────────────────────────────────────┐
  │  Connection 1: Bullhorn (API)          │
  │  credentials: {oauth2 tokens}          │
  │  status: connected                     │
  │  sync: webhooks + daily poll           │
  └────────────────────────────────────────┘

  TENANT: DiverseLynx (tenant_id=3)
  ┌────────────────────────────────────────┐
  │  Connection 1: CustomATS (Browser)     │
  │  credentials: {url, user, pass, CSS}   │
  │  status: connected                     │
  │  sync: every 6h                        │
  └────────────────────────────────────────┘

  Each tenant can have MULTIPLE connections (e.g., migrating from
  one ATS to another, or using different ATS for different divisions).
```

---

## Common Data Model (10 Entities)

```
  ┌─────────────────────────────────────────────────────────┐
  │                    COMMON DATA MODEL                     │
  │                                                          │
  │  ┌───────────┐  has many  ┌────────────┐                │
  │  │  Company   │──────────►│    Job      │                │
  │  │  (Client)  │           │(Requisition)│                │
  │  └───────────┘           └──────┬──────┘                │
  │                                  │                       │
  │                           has many│                      │
  │                                  ▼                       │
  │  ┌───────────┐  applies  ┌────────────┐                 │
  │  │ Candidate  │─────────►│Application │                 │
  │  │(Applicant) │  via      │(Submittal) │                │
  │  └─────┬─────┘           └──────┬──────┘                │
  │        │                        │                        │
  │        │ has many        has many│                       │
  │        │                        │                        │
  │   ┌────▼─────┐          ┌───────▼──────┐                │
  │   │ Activity  │          │  Interview   │                │
  │   │(Note/Call)│          │              │                │
  │   └──────────┘          └──────────────┘                │
  │                                                          │
  │        ┌──────────┐     ┌────────────┐                  │
  │        │  Offer   │     │    User     │                 │
  │        │          │     │ (Recruiter) │                 │
  │        └──────────┘     └────────────┘                  │
  │                                                          │
  │        ┌──────────┐                                     │
  │        │Department│                                     │
  │        │(Division)│                                     │
  │        └──────────┘                                     │
  │                                                          │
  │  Every entity has:                                       │
  │  - id (gateway internal UUID)                            │
  │  - remote_id (ID in the source ATS)                     │
  │  - provider ('jobdiva' | 'ceipal' | ...)               │
  │  - remote_data {} (raw ATS response, for passthrough)   │
  │  - custom_fields [] (provider-specific structured data) │
  │  - created_at, modified_at (ISO 8601)                   │
  └─────────────────────────────────────────────────────────┘
```

---

## Field Mapping: How Names Translate

```
  UNIFIED FIELD          JOBDIVA FIELD          CEIPAL FIELD          BULLHORN FIELD
  ─────────────          ─────────────          ────────────          ──────────────
  candidate.first_name   FIRSTNAME              firstname             firstName
  candidate.last_name    LASTNAME               lastname              lastName
  candidate.email        EMAIL                  email                 email
  candidate.phone        HOMEPHONE              mobile_number         phone
  candidate.skills       SKILLS                 skills                primarySkills
  candidate.status       STATUS                 applicant_status      status
  candidate.source       SOURCE                 source                source

  job.title              JOBTITLE               position_title        title
  job.code               JOBID                  job_code              id
  job.status             JOBSTATUS              job_status            status
  job.company            COMPANYNAME            company               clientCorporation

  application.status     SUBMITTALSTATUS        (submission status)   status
  application.stage      CURRENTSTAGE           (derived)             jobSubmissionStatus

  Each connector has a mapper.ts that handles this translation.
  Custom field_mappings in the connection config can override defaults.
```

---

## Implementation Timeline

```
  PHASE 1: Foundation                                    WEEK 1-2
  ═══════════════════════════════════════════════════════════════
  ├─ Gateway microservice scaffold (Fastify + Postgres)
  ├─ Common data model types (TypeScript interfaces)
  ├─ Connector interface + registry
  ├─ Connection CRUD + credential encryption
  ├─ JobDiva connector (port existing code)
  ├─ Docker Compose setup (port 8050)
  └─ atsGateway.client.ts in JobTalk

  PHASE 2: Rewire JobTalk                               WEEK 2-3
  ═══════════════════════════════════════════════════════════════
  ├─ Replace jobDivaCredentials.service → atsGateway.createConnection
  ├─ Replace job.service JD calls → atsGateway.searchJobs/getJob
  ├─ Replace contact.service JD calls → atsGateway candidates
  ├─ Replace jobDivaCompany.service → atsGateway companies
  ├─ Replace jobDivaRecruiter.service → atsGateway users
  ├─ Replace atsSubmittals.service → atsGateway applications
  ├─ Move JD-specific calls to passthrough
  ├─ Update frontend: Integrations.tsx → provider picker
  └─ Update Prisma: rename jobDivaJobId → atsJobId, etc.

  PHASE 3: Ceipal Connector                             WEEK 3-4
  ═══════════════════════════════════════════════════════════════
  ├─ CeipalConnector implements AtsConnector
  ├─ Auth (1h token + refresh)
  ├─ Mapper (Ceipal fields → unified)
  ├─ Gap handlers (no batch, no resume text)
  └─ Test with sandbox environment

  PHASE 4: Sync Engine                                  WEEK 4-5
  ═══════════════════════════════════════════════════════════════
  ├─ Polling scheduler (per connection, per entity)
  ├─ Incremental sync with cursors
  ├─ Entity cache in ats_entities table
  ├─ Event emission (Redis pub/sub → JobTalk)
  ├─ Sync history + monitoring
  └─ Replace jdJobsSync cron with gateway sync

  PHASE 5: Browser Connector Framework                  WEEK 5-6
  ═══════════════════════════════════════════════════════════════
  ├─ Browser pool manager (Playwright containers)
  ├─ Session management (cookie jars, auto re-login)
  ├─ BrowserConnectorBase class
  ├─ Anti-detection (delays, fingerprint, proxy)
  ├─ Scraper recipe DSL
  ├─ First browser connector (pilot ATS)
  └─ Screenshot-on-failure debugging

  PHASE 6: Scale Connectors                             WEEK 6-12
  ═══════════════════════════════════════════════════════════════
  ├─ Bullhorn connector (OAuth2, REST)
  ├─ Greenhouse connector (REST, webhooks)
  ├─ Lever connector (REST, webhooks)
  ├─ iCIMS connector (hybrid: API + browser)
  ├─ SmartRecruiters connector
  ├─ JazzHR connector
  ├─ 5-10 browser connectors for no-API systems
  └─ Connector SDK docs for future contributors

  PHASE 7: Production Hardening                         WEEK 12-14
  ═══════════════════════════════════════════════════════════════
  ├─ Rate limiting per provider
  ├─ Circuit breaker (stop calling dead APIs)
  ├─ Prometheus metrics + Grafana dashboard
  ├─ Alerting (sync failures, auth issues)
  ├─ Load testing (100 tenants × 5 providers)
  └─ Security audit (credential encryption, PII handling)
```

---

## Tech Stack

```
  ATS Gateway Service:
  ┌────────────────────────────────────────┐
  │  Runtime:     Node.js 20 (TypeScript)  │
  │  Framework:   Fastify (faster than     │
  │               Express, schema-first)   │
  │  Database:    PostgreSQL 16            │
  │  Cache:       Redis 7                  │
  │  Queue:       BullMQ (Redis-backed)    │
  │  Browser:     Playwright (containers)  │
  │  ORM:         Drizzle (lightweight)    │
  │  Encryption:  AES-256-GCM             │
  │  Monitoring:  Prometheus + pino logger │
  │  Container:   Docker                   │
  └────────────────────────────────────────┘

  Why Fastify (not Express)?
  - Gateway is high-throughput proxy; Fastify 2-3x faster
  - Built-in JSON schema validation
  - Separate from JobTalk's Express to avoid coupling
  - Can be deployed independently, scaled separately
```

---

## Directory Structure

```
  ats-gateway/
  ├── src/
  │   ├── server.ts                     # Fastify app entry
  │   ├── config.ts                     # Env vars, constants
  │   │
  │   ├── api/                          # Unified REST endpoints
  │   │   ├── candidates.routes.ts
  │   │   ├── jobs.routes.ts
  │   │   ├── applications.routes.ts
  │   │   ├── interviews.routes.ts
  │   │   ├── companies.routes.ts
  │   │   ├── users.routes.ts
  │   │   ├── offers.routes.ts
  │   │   ├── activities.routes.ts
  │   │   ├── departments.routes.ts
  │   │   ├── connections.routes.ts
  │   │   ├── sync.routes.ts
  │   │   └── passthrough.routes.ts
  │   │
  │   ├── core/                         # Common model + interfaces
  │   │   ├── types.ts                  # All unified entity types
  │   │   ├── connector.interface.ts    # AtsConnector interface
  │   │   ├── errors.ts                 # NotSupported, AuthExpired, etc.
  │   │   └── capabilities.ts          # ConnectorCapabilities type
  │   │
  │   ├── connectors/                   # One folder per ATS
  │   │   ├── registry.ts              # Provider → connector factory
  │   │   ├── jobdiva/
  │   │   │   ├── connector.ts         # Implements AtsConnector
  │   │   │   ├── mapper.ts            # JD fields ↔ unified fields
  │   │   │   ├── auth.ts              # Token management
  │   │   │   └── types.ts             # JD-specific response types
  │   │   ├── ceipal/
  │   │   │   ├── connector.ts
  │   │   │   ├── mapper.ts
  │   │   │   ├── auth.ts
  │   │   │   └── types.ts
  │   │   ├── bullhorn/
  │   │   │   └── ...
  │   │   └── _browser/                # Browser connector helpers
  │   │       ├── pool.ts              # Session pool manager
  │   │       ├── base.ts              # BrowserConnectorBase
  │   │       ├── anti-detect.ts       # Stealth config
  │   │       └── recipe.ts            # Scraper recipe DSL
  │   │
  │   ├── sync/                        # Sync engine
  │   │   ├── engine.ts                # Core sync logic
  │   │   ├── scheduler.ts            # BullMQ cron jobs
  │   │   ├── differ.ts               # Change detection
  │   │   └── events.ts               # Event emission
  │   │
  │   ├── db/                          # Database
  │   │   ├── schema.ts               # Drizzle schema
  │   │   ├── migrations/
  │   │   └── seed.ts
  │   │
  │   └── utils/
  │       ├── encryption.ts            # AES-256 credential encryption
  │       ├── rate-limiter.ts          # Per-provider rate limiting
  │       └── circuit-breaker.ts       # Fail-fast on dead providers
  │
  ├── Dockerfile                       # API service
  ├── Dockerfile.browser               # Playwright workers
  ├── docker-compose.yml
  ├── package.json
  └── tsconfig.json
```

---

## Risk Register

```
  RISK                              IMPACT    MITIGATION
  ──────────────────────────────    ───────   ───────────────────────────────
  ATS changes their API/UI          High      Version connectors, monitor for
  without notice                              breaking changes, auto-alert on
                                              increased error rates

  Browser scraping detected         Medium    Anti-detection, rate limiting,
  and blocked by ATS                          proxy rotation, human-like delays.
                                              Fallback: request official API

  Rate limiting across many         High      Per-provider rate limiter with
  tenants hitting same ATS                    token bucket, queue excess reqs,
                                              backoff on 429s

  Credential security breach        Critical  AES-256 at rest, never log creds,
                                              rotate encryption keys, audit log

  Data model mismatch — ATS         Medium    remote_data field preserves raw
  has fields that don't map                   response. custom_fields for
                                              structured extras. passthrough API
                                              for anything not in common model

  Sync lag — stale data in          Medium    Configurable intervals, webhook
  gateway cache                               support where available, manual
                                              sync trigger, real-time fallthrough
                                              option (bypass cache, call ATS live)

  90 connectors is a lot of         High      Connector SDK + recipe DSL to
  code to maintain                            minimize boilerplate. Community
                                              contribution model. Browser recipe
                                              pattern = mostly config, not code
```

---

## Decision Log

| # | Decision | Rationale |
|---|----------|-----------|
| 1 | Separate microservice, not embedded in JobTalk | Independent scaling, independent deploys, no risk to JobTalk stability |
| 2 | Fastify over Express | Gateway is a proxy — throughput matters. Schema validation built-in |
| 3 | PostgreSQL for gateway DB | JSONB for flexible entity storage, reliable, already in stack |
| 4 | Drizzle over Prisma for gateway | Lighter weight, better raw SQL support, no generate step |
| 5 | BullMQ for job queue | Redis-backed (already have Redis), reliable, great for scheduled sync |
| 6 | Playwright over Puppeteer | Cross-browser, better API, maintained by Microsoft, already used in project |
| 7 | Entity cache in DB, not just passthrough | Enables search across providers, offline access, sync history |
| 8 | Passthrough API for provider-specific calls | 80/20 rule: common model covers 80%, passthrough handles the rest |
| 9 | Browser connectors as first-class citizens | Many ATS have no API. This is our competitive advantage over Merge/Kombo |
| 10 | One connection per provider per tenant (but multiple providers allowed) | Simple model, supports migration between ATS providers |

---

## What Changes in JobTalk

```
  REMOVED (after migration):          ADDED:
  ──────────────────────────          ──────
  jobDivaCredentials.service.ts       atsGateway.client.ts (one file)
  jobDivaCompany.service.ts
  jobDivaRecruiter.service.ts         RENAMED in Prisma:
  jobDivaSpread.service.ts            ──────────────────────
  jobDivaBilling.service.ts           jobDivaJobId     → atsRemoteJobId
  jdJobsSync.service.ts              jobDivaContactId → atsRemoteCandidateId
  atsSubmittals.service.ts           JobDivaCredentials → (deleted, lives in gateway)
  atsUser.service.ts

  jobDivaCredentials.controller.ts    UPDATED:
  jobDivaRecruiter.controller.ts      ────────
  jobDivaCompany.controller.ts        Integrations.tsx → provider picker UI
  jobDivaBilling.controller.ts        campaign wizard → uses unified candidate/job
                                      job.service.ts → calls atsGateway instead of JD
  5 route files                       contact.service.ts → calls atsGateway
  3 validation files                  report.service.ts → uses sync'd data
                                      cron.service.ts → gateway handles sync
  Total: ~15 files deleted
  Total: ~10 files modified           Total: 1 new file + ~10 modified
```

---

## Success Criteria

1. JobTalk code has **zero** direct ATS API calls — all through gateway
2. Adding a new ATS connector requires **zero** changes to JobTalk
3. API connector can be built in **< 1 week** per ATS
4. Browser connector can be built in **< 2 weeks** per ATS
5. Sync latency **< 5 minutes** for API connectors, **< 6 hours** for browser
6. **100%** of current JobDiva functionality preserved (via unified + passthrough)
7. Gateway handles **50 concurrent tenants** without degradation
