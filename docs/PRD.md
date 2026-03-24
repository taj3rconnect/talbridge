# TalBridge — Product Requirements Document

**Version:** 2.0
**Date:** 2026-03-24
**Status:** Revised — Post Expert Review (CTO + Architect + OpenAI)
**Author:** Taj (Product Owner)
**Changelog:** v2.0 incorporates feedback from FAANG CTO, Fortune 100 Senior Architect, and OpenAI GPT-4o reviews. See `docs/reviews/` for full review documents.

---

## 1. Executive Summary

**TalBridge** is a standalone, self-hosted unified ATS (Applicant Tracking System) API platform. It provides a single, normalized REST API that abstracts away the differences between 90+ ATS providers (JobDiva, Ceipal, Bullhorn, iCIMS, Greenhouse, Lever, etc.), enabling staffing companies and HR technology vendors to integrate with any ATS through one consistent interface.

Think of it as a self-hosted alternative to Merge.dev, Kombo.io, or Apideck — but purpose-built for the staffing industry, with the added advantage of browser-based connectors for ATS systems that lack APIs.

**Phase 1 Focus:** Architecture foundation, landing page, API key management, usage logging, and a single JobDiva connector.

---

## 2. Problem Statement

### The Pain
Staffing companies and HR tech vendors face a fragmented ATS landscape:

- **90+ ATS providers** exist in the US staffing market alone
- Each has its own API (or no API at all), authentication scheme, data model, rate limits, and quirks
- Building and maintaining direct integrations with even 5-10 ATS providers requires enormous engineering investment
- When an ATS changes its API, every consumer breaks independently
- Many ATS providers (especially smaller ones) have no API — only a web UI

### The Current State
Today, Aptask's JobTalk application has 40+ files of direct JobDiva integration code (11 services, 5 controllers, 6 route files, 12 frontend files, dedicated Prisma models). Adding a second ATS provider (Ceipal) would require duplicating most of this effort. Adding a third (Bullhorn) would triple it.

### The Opportunity
By extracting ATS integration into a standalone product:
1. **Aptask** uses TalBridge internally for JobTalk (replaces direct JD integration)
2. **Other staffing companies** can use TalBridge as an API product to connect to their ATS
3. **HR tech vendors** can build products that work across all ATS providers
4. **Revenue stream:** API-as-a-Service billing based on usage

---

## 3. Product Vision

> **One API. Every ATS. Zero integration headaches.**

TalBridge normalizes the chaotic world of ATS integrations into a clean, well-documented REST API. Customers connect their ATS credentials once, and TalBridge handles authentication, data normalization, field mapping, rate limiting, error handling, and sync — forever.

### What Makes TalBridge Different
1. **Browser connectors as first-class citizens** — For ATS providers with no API (or gated API access), TalBridge uses headless browser automation (Playwright) to scrape and interact with the ATS web UI. This is our competitive moat vs. Merge/Kombo who only support API-based integrations.
2. **Self-hosted** — Customers control their data. No third-party cloud dependency for sensitive candidate PII.
3. **Staffing-industry focus** — Purpose-built data model covering the staffing workflow: candidates, jobs, submittals, interviews, billing, spread data.
4. **Dual-track connectors** — Each ATS gets both an API track and a browser track. API when available, browser as fallback. Hybrid when partial API coverage exists.

---

## 4. Target Users and Personas

### Primary Persona: Staffing Company CTO / VP Engineering
- **Name archetype:** "DevLead Dave"
- **Role:** Technical leader at a staffing firm (50-500 employees)
- **Pain:** Currently locked into one ATS. Migration to a new ATS requires months of re-integration work. Or uses multiple ATS across divisions.
- **Need:** A single API that works regardless of which ATS the company uses
- **Success:** Integrate once with TalBridge, swap ATS providers without code changes

### Secondary Persona: HR Tech Product Manager
- **Name archetype:** "Platform Pat"
- **Role:** PM at an HR technology company building products that need ATS data
- **Pain:** Building integrations with each ATS one-by-one is slow and expensive
- **Need:** One integration that covers the top 20 ATS providers
- **Success:** Ship multi-ATS support in weeks instead of months

### Internal Persona: Aptask Engineering Team
- **Role:** The team building and maintaining JobTalk
- **Pain:** 40+ files of direct JobDiva code; adding Ceipal would double the effort
- **Need:** Replace direct JD integration with a gateway, add new ATS without touching JobTalk
- **Success:** Add Ceipal connector in days, not weeks. Zero JobTalk code changes.

---

## 5. Core Requirements (Phase 1 Scope)

### CR-1: Landing Page
A professional, modern landing page that communicates what TalBridge does and builds credibility.

**Must have:**
- Hero section with value proposition ("One API. Every ATS.")
- How it works section (3-step visual: Get API Key → Connect ATS → Query Data)
- Features section (Unified Data Model, API Key Auth, Full Usage Logging, Browser Connectors)
- Supported ATS section (JobDiva active, others "coming soon")
- API preview section (sample request/response code block)
- Call-to-action section
- Responsive design (mobile + desktop)
- Professional aesthetic appropriate for B2B SaaS

**Must NOT have:**
- User authentication / sign-up flow (Phase 2)
- Pricing page (Phase 2)
- Blog or content (Phase 2)

### CR-2: API Key and Token Management
An admin interface to create customers and generate API keys for them to access the TalBridge API.

**Must have:**
- Customer CRUD (name, email, company, status)
- API key generation per customer
  - Keys prefixed with `tb_live_` (production) or `tb_test_` (sandbox)
  - Full key shown only once at creation time
  - Keys stored as HMAC-SHA256 hashes using a server-side secret (`API_KEY_SECRET` env var) — never stored in plaintext
  - Key displayed as `tb_live_...xxxx` (prefix + last 4 chars) after creation
- API key revocation (soft delete — mark inactive)
- API key listing per customer (with last-used timestamp)
- Multiple keys per customer supported
- ATS connection management per customer
  - Create connection (select provider, enter credentials)
  - Test connection health
  - Delete connection
- Admin dashboard protected by HTTP Basic Auth (`ADMIN_USER`/`ADMIN_PASSWORD` env vars)
- Admin audit log tracking all admin operations (IP, action, target, timestamp)

**Must NOT have:**
- OAuth2 / JWT user authentication (Phase 2)
- Self-service sign-up (Phase 2)
- API key rotation (Phase 2)
- Billing integration (Phase 2)
- IP whitelisting for API keys (Phase 2)

### CR-3: API Usage Logging
Every API request made by a customer must be logged with comprehensive telemetry data.

**Must log:**
- Timestamp (ISO 8601)
- API key used (which customer, which key)
- HTTP method (GET, POST, PATCH, DELETE)
- Request path (e.g., `/v1/candidates/search`)
- Query parameters
- Request headers (sanitized — no auth headers)
- Request body (truncated at 10KB if larger)
- Response HTTP status code
- Response body size (bytes)
- Request body size (bytes)
- Latency (milliseconds)
- IP address of caller
- User-Agent header
- Which ATS provider was hit
- Which connection was used
- Error code and message (if error)

**Admin must be able to:**
- View usage logs with filtering (by customer, date range, endpoint, status code, provider)
- View aggregated stats (total requests, error rate, avg latency, data transferred)
- View per-customer usage breakdown
- Export or paginate through large result sets

**Data retention:** Usage logs retained for 90 days by default (configurable via `LOG_RETENTION_DAYS` env var). Automated cleanup cron deletes expired partitions.

**Reliability:** If PostgreSQL log write fails, entries are pushed to a Redis dead letter queue (`talbridge:log:dlq`) for later replay. Admin endpoint to view and replay DLQ.

### CR-4: Unified ATS API (Customer-Facing)
A versioned REST API (`/v1/`) that customers call using their API key to interact with their connected ATS.

**Entities (Common Data Model — 10 entities):**

| Entity | Description | ATS Equivalent |
|--------|-------------|----------------|
| Candidate | Job seekers / applicants | Applicant, Talent, Contact |
| Job | Open positions / requisitions | Job Order, Requisition, Opening |
| Application | Candidate applied/submitted to a job | Submittal, Submission |
| Interview | Scheduled interviews | Interview, Meeting |
| Company | Client companies | Account, Client, Company |
| User | ATS users / recruiters | Recruiter, Employee, User |
| Offer | Job offers extended | Offer, Placement |
| Activity | Notes, calls, emails, status changes | Note, Activity, Log |
| Department | Organizational divisions | Department, Division, Team |
| Document | Resumes, attachments | Resume, File, Attachment |

**Each entity supports (where the connector supports it):**
- List (paginated, filterable by `modified_after`, `created_after`, `sort_by`)
- Get by ID
- Search (by relevant fields)
- Create (if supported by ATS)
- Update (if supported by ATS)

**API Design:**
- All endpoints under `/v1/` prefix
- Authentication via `X-API-Key` header
- Standard response envelope: `{ data, pagination, meta }` for lists, `{ data, meta }` for singles
- Error envelope: `{ error: { code, message, provider_error, request_id } }`
- Passthrough endpoint (`POST /v1/passthrough`) for ATS-specific calls not in the common model — **restricted to GET requests by default**. Write operations (POST/PATCH/DELETE) require `passthrough_writes_enabled: true` in the connection config.
- Capabilities endpoint (`GET /v1/providers`) showing what each ATS supports
- `Idempotency-Key` header supported on all POST operations (Redis-based, 24h TTL) to prevent duplicate creates
- Rate limit headers returned on every response (`X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`) with generous defaults even before enforcement
- OpenAPI/Swagger documentation auto-generated from Fastify route schemas via `@fastify/swagger`

**Search Semantics:**
- Multi-value parameters (e.g., `skills=Python,AWS`) are treated as OR (match any)
- Text search (e.g., `title=Senior`) is case-insensitive contains/substring match
- Exact match available via `=exact:` prefix (e.g., `status=exact:OPEN`)
- Search results are paginated identically to list results

**Data Serving Strategy (Phase 1 — Cache-First):**
- All `/v1/` entity endpoints read from the `ats_entities` cache table **first**
- If cache is empty or stale (beyond connection's configured `freshness_window`), falls through to live ATS API call and updates cache
- `?source=cache` — force read from cache only (fast, may be stale)
- `?source=live` — force live ATS API call, bypass and refresh cache
- Default behavior: serve from cache if fresh, live call if stale or missing
- Initial cache populated on first request or via `POST /v1/sync/trigger`
- Cache freshness configurable per connection (`freshness_window` in minutes, default 60)

**Pagination:**
- TalBridge uses cursor-based pagination externally
- Each connector translates between TalBridge cursors and the ATS's native pagination internally
- Response includes `next_cursor` (opaque string) and `has_next` boolean
- `page_size` controls results per page (default 50, max 200)

**Endpoint Summary:**

| Category | Endpoints |
|----------|-----------|
| Connections | CRUD + test health |
| Candidates | list, get, search, create, update |
| Jobs | list, get, search, create, update |
| Applications | list, get, create, update |
| Interviews | list, get |
| Companies | list, get, search |
| Users | list, get |
| Offers | list, get |
| Activities | list, create |
| Departments | list |
| Documents | upload resume, get resume |
| Sync | trigger, status, history |
| Passthrough | forward raw request to ATS |
| Providers | list supported ATS with capabilities |

### CR-5: JobDiva Connector (First Connector)
The first ATS connector, implementing the API track for JobDiva.

**Authentication:**
- JobDiva uses clientId + username + password to obtain a JWT token
- Token valid for 24 hours, cached in Redis
- Auto-refresh on 401 / token expiry

**Supported Operations:**

| Operation | JobDiva API Endpoint | Unified Method |
|-----------|---------------------|----------------|
| Search jobs | quickJobSearch | searchJobs() |
| Get job detail | bi/JobDetail | getJob() |
| List open jobs | bi/OpenJobsList | listJobs() |
| Update job | jobdiva/updateJob | updateJob() |
| Search candidates | jobdiva/TalentSearch | searchCandidates() |
| Get candidate | bi/CandidateDetail | getCandidate() |
| Get resume | bi/ResumeDetail | passthrough() |
| Search companies | jobdiva/searchCompany | searchCompanies() |
| Get company | bi/CompanyDetail | getCompany() |
| List users | bi/UsersList | listUsers() |
| Get user | bi/UserDetail | getUser() |
| Create note | jobdiva/createCandidateNote | createActivity() |
| Billing records | bi/NewUpdatedBillingRecords | passthrough() |
| Spread data | jobdiva/Spread | passthrough() |
| Incremental sync | bi/NewUpdatedJobRecords | listJobs(modified_after) |

**Field Mapping (examples):**

| Unified Field | JobDiva Field |
|---------------|---------------|
| candidate.first_name | FIRSTNAME |
| candidate.last_name | LASTNAME |
| candidate.email | EMAIL |
| candidate.phone | HOMEPHONE |
| candidate.skills | SKILLS |
| job.title | JOBTITLE |
| job.code | JOBID |
| job.status | JOBSTATUS |
| job.company | COMPANYNAME |

**Capabilities Declaration:**
```
candidates: { list: true, get: true, create: false, update: false, search: true }
jobs:       { list: true, get: true, create: false, update: true, search: true }
applications: { list: true, get: true, create: false, update: false }
interviews: { list: false, get: false }
companies:  { list: true, get: true, search: true }
users:      { list: true, get: true }
offers:     { list: false, get: false }
activities: { list: false, create: true }
departments: { list: false }
documents:  { upload_resume: true, get_resume: true }
incremental_sync: true
webhooks: false
auth_type: 'bearer'
batch_get: true
```

---

### CR-6: Outbound Webhooks to Customers
TalBridge must notify customer applications when data changes, connections break, or important events occur — without requiring customers to poll.

**Must have (Phase 1):**
- Webhook URL configuration per customer (in admin dashboard + via API)
- Webhook events for connection status changes:
  - `connection.connected` — ATS connection successfully established
  - `connection.disconnected` — ATS connection lost (credentials expired, ATS down)
  - `connection.degraded` — Connection working but with errors (circuit breaker half-open)
  - `connection.error` — Persistent failure (circuit breaker open)
- Webhook delivery with retry (3 attempts, exponential backoff)
- Webhook signature verification (HMAC-SHA256 with a per-customer webhook secret)
- Webhook delivery log (viewable in admin dashboard)

**Must have (Phase 2):**
- Data change webhooks:
  - `candidate.created`, `candidate.updated`
  - `job.created`, `job.updated`, `job.closed`
  - `application.created`, `application.status_changed`
- Webhook filtering (subscribe to specific event types only)
- Webhook replay (re-send failed webhooks from admin)

**Webhook payload format:**
```json
{
  "id": "evt_abc123",
  "type": "connection.disconnected",
  "created_at": "2026-03-24T15:30:00Z",
  "data": {
    "connection_id": "conn_xyz",
    "provider": "jobdiva",
    "reason": "ATS returned 401: Credentials expired",
    "last_successful_at": "2026-03-24T12:00:00Z"
  }
}
```

**Verification header:**
```
X-TalBridge-Signature: sha256=<HMAC-SHA256(webhook_secret, raw_body)>
```

### CR-7: API Key Scoping
API keys should support permission scopes to limit what operations a key can perform.

**Must have (Phase 1):**
- Three scope levels per API key:
  - `full` — read + write + delete (default)
  - `read` — GET operations only, no creates/updates/deletes
  - `restricted` — custom list of allowed operations (e.g., only candidates.list, jobs.list)
- Scope set at key creation time, immutable after creation
- Scope violations return 403 FORBIDDEN with clear message

**Use case:** Customer gives their frontend app a `read` key so it can display data but never modify the ATS. Their backend uses a `full` key.

### CR-8: Compliance and Data Privacy (GDPR/CCPA)
TalBridge handles candidate PII (names, emails, phones, resumes). Must support basic compliance from day one.

**Must have (Phase 1):**
- **Data deletion endpoint:** `DELETE /v1/customers/:id/data` — purge all cached entity data, usage logs, and connection data for a customer. Credentials are deleted, not just deactivated.
- **Data export endpoint:** `GET /admin/customers/:id/export` — export all data associated with a customer as a JSON archive (entities, usage logs, connection metadata). No credentials included.
- **Usage log PII handling:** Request bodies in usage logs are sanitized — candidate names, emails, and phone numbers are masked in stored logs (e.g., `J*** S****`, `j***@example.com`)
- **Data processing documentation:** A section in the landing page or docs explaining what data TalBridge stores, where, and for how long

**Must have (Phase 2):**
- Data Processing Agreement (DPA) template
- Right to erasure automation (purge candidate data from cache on request)
- Consent tracking for data processing

---

## 6. Non-Functional Requirements

### NFR-1: Performance
- API response time: < 500ms for cached data, < 3s for live ATS passthrough calls
- Usage log writes must not block API responses (async/fire-and-forget)
- Support 50 concurrent customers without degradation
- Landing page: Lighthouse performance score > 90

### NFR-2: Security
- **HTTPS required for all production deployments.** TLS termination via Cloudflared tunnel for external traffic. Internal service-to-service communication must also be encrypted or on localhost only.
- API keys stored as HMAC-SHA256 hashes with server-side secret (never plaintext, never raw SHA-256)
- ATS credentials encrypted at rest with AES-256-GCM, **with a version byte prefix** (`0x01`) prepended to allow future key rotation without data migration
- ATS access tokens stored **only in Redis** (never persisted in PostgreSQL)
- Encryption key provided via environment variable (`ENCRYPTION_KEY`)
- API key HMAC secret provided via environment variable (`API_KEY_SECRET`)
- No sensitive data in logs (API keys, passwords, tokens redacted)
- Request body logging truncated at 10KB **before JSON parse** (prevents memory pressure from large payloads)
- Admin dashboard protected by HTTP Basic Auth (`ADMIN_USER`/`ADMIN_PASSWORD` env vars)
- Admin audit log captures all admin operations with IP address, action, target, and timestamp
- Passthrough endpoint restricted to GET by default (writes require explicit opt-in per connection)
- `credentials_enc` BYTEA column **never** serialized in any API response

### NFR-3: Reliability
- **Circuit breaker pattern** with defined parameters: trip after 5 consecutive failures OR 50% error rate over 60 seconds; half-open after 30 seconds; reset after 3 consecutive successes. Configurable per provider.
- Automatic token refresh on 401
- **Retry strategy:** 3 retries max, initial delay 500ms, exponential backoff with full jitter, max delay 5 seconds. Retry on 429/500/502/503 and TCP connection errors. Do NOT retry on 400/401/403/404/501.
- **Request timeouts:** Hard 15-second timeout at gateway level. Per-connector HTTP client timeout of 10 seconds (configurable per connection). Timeouts logged with connection and provider context.
- **Health endpoints:** `/healthz` (liveness — process alive) and `/readyz` (readiness — PostgreSQL + Redis reachable and queryable). Separate probes for container orchestration.
- Each connector declares its capabilities — unsupported operations return 501 NOT_SUPPORTED errors, not crashes
- **Per-provider rate limiting** via Redis sliding window counter. Each provider has a configurable max-requests-per-minute. Protects ATS from abuse across all TalBridge customers.
- **Redis failure fallback:** If Redis is unavailable, fall back to in-process Map with short TTL for token caching. Rate limiting fails-open (documented). Redis failures logged at WARN level.
- **Graceful shutdown:** Fastify configured to drain in-flight requests before terminating on SIGTERM.

### NFR-4: Scalability
- Stateless API server (horizontally scalable)
- Redis for token caching, rate limiting, idempotency keys, and dead letter queue
- PostgreSQL for persistent storage (customers, keys, logs, connections)
- **Database connection pooling:** pg Pool with min 5, max 20, idle timeout 30s. Configurable via `PG_POOL_MIN`, `PG_POOL_MAX`, `PG_POOL_IDLE_TIMEOUT` env vars.
- **Usage logs partitioned by month from day one** (`PARTITION BY RANGE (created_at)`). Server startup creates partitions for current month + 2 months ahead. Automated cleanup deletes partitions older than retention period.
- Connector architecture supports adding new ATS without modifying core code

### NFR-5: Monitoring, Observability, and Notifications

**Structured Logging:**
- Structured JSON logging (pino) with request IDs
- Request ID on every API call (returned in `X-Request-Id` response header and `meta.request_id`)
- Log levels: DEBUG, INFO, WARN, ERROR, FATAL

**Admin Monitoring Dashboard (Built-in):**
- Real-time overview: active connections, request rate, error rate, avg latency
- Per-customer usage breakdown (requests, errors, data transferred)
- Per-provider health status (healthy / degraded / down)
- Per-connection status with last successful call, error count, circuit breaker state
- Browser worker pool status (active sessions, queue depth, success/failure rates)
- Usage log DLQ depth
- System health (PostgreSQL latency, Redis latency, disk usage)

**Connection Health Monitor (Background Service):**
- Periodic health check on every active connection (configurable interval, default 5 minutes)
- Tests: authenticate + simple list call
- Tracks: consecutive failures, average latency, last success timestamp
- States: `healthy` → `degraded` (1-2 failures) → `down` (3+ failures) → auto-recovery on success
- State changes trigger webhook notifications to customer (CR-6)

**Notification System (Built-in):**
- **Admin notifications** (delivered via configured channels):
  - Connection went down / recovered
  - Circuit breaker tripped / reset
  - Browser connector blocked by ATS (screenshot attached)
  - Usage log DLQ exceeding threshold
  - API error rate spike (> 10% over 5-minute window)
  - Encryption decryption failure (critical)
- **Customer notifications** (via outbound webhooks — CR-6):
  - Their connection status changed
  - Their API key approaching rate limit
  - Their connection credentials expiring (if detectable)
- **Notification channels (Phase 1):**
  - Webhook (HTTP POST to configured URL)
  - Admin dashboard in-app notification feed
  - Structured log output (for external log aggregators)
- **Notification channels (Phase 2):**
  - Email (via SendGrid/SES)
  - Slack integration
  - PagerDuty integration

**Metrics (Phase 1 — internal, no Prometheus yet):**
- Request count, latency histogram, error rate — stored in `api_usage_logs`, aggregated by admin dashboard
- Connection health metrics — stored in PostgreSQL, surfaced in admin
- Browser pool metrics — active sessions, queue depth, success rate — stored in Redis, surfaced in admin

**Metrics (Phase 2 — Prometheus/Grafana):**
- Export Prometheus-compatible metrics via `/metrics` endpoint
- Pre-built Grafana dashboards for API performance, connection health, browser pool

### NFR-6: CORS
- Configurable CORS origins via `CORS_ORIGINS` environment variable (comma-separated list)
- Default: `*` in development, explicit origins in production
- Supports preflight OPTIONS requests
- Credentials mode configurable per deployment

### NFR-7: Backup and Disaster Recovery
- **PostgreSQL:** Automated daily backups via `pg_dump` cron (or managed backup if using RDS). Backups stored in S3. 30-day retention.
- **Redis:** AOF persistence enabled. Redis data is ephemeral (tokens, rate limit counters) — loss is recoverable by re-authentication. Browser session cookies backed up to PostgreSQL as fallback.
- **Encryption key backup:** Documented procedure to securely store ENCRYPTION_KEY backup. If lost, all encrypted credentials are unrecoverable.
- **Recovery time objective (RTO):** < 1 hour for full service restoration from backup
- **Recovery point objective (RPO):** < 24 hours for database, < 0 for Redis (ephemeral)

### NFR-8: Response Compression
- gzip compression enabled for all API responses > 1KB
- `Content-Encoding: gzip` when client sends `Accept-Encoding: gzip`
- Reduces bandwidth for large candidate/job list responses (often 100KB-500KB)

### NFR-9: Timezone and Date Normalization
- All dates in TalBridge API responses are **UTC ISO 8601** (`2026-03-24T15:30:00Z`)
- Each connector's mapper normalizes provider-specific date formats to UTC:
  - JobDiva: MM/DD/YYYY → ISO 8601 UTC
  - Bullhorn: Unix timestamps → ISO 8601 UTC
  - Ceipal: ISO 8601 (already correct)
  - Browser scraped dates: parsed with locale-aware parser, converted to UTC
- Date query parameters (`modified_after`, `created_after`) accept ISO 8601 with timezone offset (converted to UTC internally)

### NFR-10: Secrets Rotation
- **Encryption key rotation:** Version byte in BYTEA format allows gradual rotation. New writes use new key (version `0x02`). Old data decrypted with old key on read, optionally re-encrypted with new key in background.
- **API key HMAC secret rotation:** Dual-secret support during rotation. New hashes computed with new secret. Old hashes checked against old secret during transition window (configurable, default 48 hours).
- **Admin password rotation:** Change env vars and restart containers. No data migration needed.
- **Procedure documented** in ops runbook (to be created during implementation).

### NFR-11: Deployment (Docker Container Cluster)

TalBridge must support two deployment modes from day one:

**Mode 1: Docker Compose (Development / Small Scale)**
- Single `docker-compose.yml` for local dev and small deployments
- All services on one machine

**Mode 2: Docker Container Cluster (Production)**
- Everything runs in Docker containers — no bare metal, no Lambda
- New containers spin up automatically as needed for load balancing
- API containers, browser worker containers, and infrastructure containers all managed via Docker

**Architecture requirements:**
- **API server is 100% stateless** — zero in-process state, no local file storage, no sticky sessions
- **All shared state lives in PostgreSQL + Redis** — tokens, sessions, rate limit counters, browser cookies, DLQ
- **Browser pool workers are separate containers** — independently scalable, communicate via BullMQ (Redis)
- **No local filesystem dependencies** — resumes/documents go to S3, screenshots go to S3, logs go to PostgreSQL
- **Environment variables for all configuration** — database URLs, Redis URLs, S3 buckets, encryption keys
- **Health endpoints** (`/healthz`, `/readyz`) for load balancer health checks
- **Graceful shutdown** on SIGTERM for zero-downtime rolling deploys
- **Docker Swarm or Docker Compose with replicas** for container orchestration

**Load balancing:**
- Nginx or Traefik reverse proxy in a Docker container distributes traffic across API containers
- API requests are stateless — any container can handle any request
- Round-robin or least-connections routing — no session affinity needed (all state in Redis)
- Browser worker jobs distributed via BullMQ (Redis-backed queue) — automatic load distribution across worker containers
- New API or browser worker containers can be spun up at any time — they register automatically

**Container scaling:**
- `docker compose up -d --scale talbridge-api=3 --scale talbridge-browser=5` to scale
- Or use Docker Swarm: `docker service scale talbridge-api=3 talbridge-browser=5`
- Each container type has its own Dockerfile and resource limits

**Scaling topology (all Docker containers):**
```
┌──────────────────────────────────────────────────────────────────┐
│                     DOCKER HOST / SWARM CLUSTER                   │
│                                                                   │
│  ┌───────────────────────────────────────────────────────────┐   │
│  │               LOAD BALANCER CONTAINER                      │   │
│  │               (Nginx / Traefik)                            │   │
│  │               Ports: 80, 443 → routes to API containers    │   │
│  └──────────────────────────┬────────────────────────────────┘   │
│                              │                                    │
│          ┌───────────────────┼───────────────────┐               │
│          ▼                   ▼                   ▼               │
│  ┌──────────────┐   ┌──────────────┐   ┌──────────────┐        │
│  │ talbridge-api│   │ talbridge-api│   │ talbridge-api│        │
│  │  Container 1 │   │  Container 2 │   │  Container N │        │
│  │  (Fastify)   │   │  (Fastify)   │   │  (Fastify)   │        │
│  │  Stateless   │   │  Stateless   │   │  Stateless   │        │
│  └──────┬───────┘   └──────┬───────┘   └──────┬───────┘        │
│         │                   │                   │                │
│         └───────────────────┼───────────────────┘                │
│                             │                                    │
│         ┌───────────────────┼───────────────────┐                │
│         ▼                                       ▼                │
│  ┌──────────────┐                       ┌──────────────┐        │
│  │ talbridge-db │                       │talbridge-    │        │
│  │ (Postgres 16)│                       │redis (Redis 7)│       │
│  │  Container   │                       │  Container    │        │
│  │  :5439       │                       │  :6387        │        │
│  │  Volume:     │                       │  Volume:      │        │
│  │  pgdata      │                       │  redisdata    │        │
│  └──────────────┘                       └──────┬────────┘        │
│                                                 │ BullMQ         │
│         ┌───────────────────────────────────────┼──────┐         │
│         ▼                   ▼                   ▼      │         │
│  ┌──────────────┐   ┌──────────────┐   ┌──────────────┐│        │
│  │ talbridge-   │   │ talbridge-   │   │ talbridge-   ││        │
│  │ browser      │   │ browser      │   │ browser      ││        │
│  │ Container 1  │   │ Container 2  │   │ Container N  ││        │
│  │ (Playwright) │   │ (Playwright) │   │ (Playwright) ││        │
│  └──────────────┘   └──────────────┘   └──────────────┘│        │
│                                                         │        │
│  ┌──────────────┐                                               │
│  │ talbridge-web│   (can also be scaled, or served via CDN)     │
│  │  Container   │                                               │
│  │  (React/Vite)│                                               │
│  │  :3016       │                                               │
│  └──────────────┘                                               │
└──────────────────────────────────────────────────────────────────┘
```

---

## 7. Data Model Overview

### Core Tables

**customers** — Organizations using TalBridge
- id (UUID), name, email, company, is_active, metadata (JSONB), created_at, updated_at

**api_keys** — API keys issued to customers
- id (UUID), customer_id (FK), key_hash (HMAC-SHA256), key_prefix, key_hint (last 4 chars), name, is_active, last_used_at, expires_at, created_at

**ats_connections** — Customer-to-ATS-provider links
- id (UUID), customer_id (FK), provider, name, status, credentials_enc (AES-256-GCM encrypted BYTEA with version byte prefix `0x01`), sync_enabled, sync_interval, last_sync_at, sync_cursors (JSONB), field_mappings (JSONB), config (JSONB), passthrough_writes_enabled (boolean, default false), created_at, updated_at
- **No UNIQUE(customer_id, provider) constraint** — customers may have multiple connections to the same ATS provider (e.g., different JobDiva accounts for different divisions)
- Access tokens stored in Redis only (key: `ats:token:{connection_id}`, TTL matches token expiry)

**api_usage_logs** — Comprehensive request telemetry (PARTITIONED)
- id (UUID), api_key_id (FK), customer_id (FK), method, path, query_params (JSONB), request_headers (JSONB), request_body (JSONB, truncated at 10KB before parse), response_status, response_body_size, request_body_size, latency_ms, ip_address, user_agent, provider, connection_id (FK), error_code, error_message, created_at
- **Partitioned by month:** `PARTITION BY RANGE (created_at)` — 3 months created ahead at startup
- Indexed on: (customer_id, created_at DESC), (api_key_id, created_at DESC), (created_at DESC)
- **Data retention:** 90 days default, configurable. Expired partitions dropped by cleanup cron.

**admin_audit_log** — Tracks all admin operations
- id (UUID), ip_address, action (e.g., 'create_customer', 'generate_api_key', 'revoke_api_key', 'create_connection'), target_type, target_id, details (JSONB), created_at

**ats_entities** — Cached ATS data
- id (UUID), connection_id (FK), entity_type, remote_id, data (JSONB), remote_data (JSONB), synced_at
- UNIQUE(connection_id, entity_type, remote_id)

**ats_sync_runs** — Sync job history
- id (UUID), connection_id (FK), entity_type, status, records_synced, error_message, cursor_before, cursor_after, started_at, finished_at

**Database:** PostgreSQL 16 (required — no alternatives)

---

## 8. API Design Overview

### Authentication Flow
```
Customer Request                    TalBridge
     │                                  │
     │  GET /v1/candidates              │
     │  X-API-Key: tb_live_abc...xyz    │
     │ ──────────────────────────────►  │
     │                                  │
     │              ┌───────────────────┤
     │              │ 1. Hash API key   │
     │              │ 2. Lookup in DB   │
     │              │ 3. Resolve        │
     │              │    customer_id    │
     │              │ 4. Log request    │
     │              │ 5. Find active    │
     │              │    ATS connection │
     │              │ 6. Load connector │
     │              │ 7. Call ATS API   │
     │              │ 8. Map response   │
     │              │ 9. Log response   │
     │              └───────────────────┤
     │                                  │
     │  200 OK                          │
     │  { data: [...], pagination, meta}│
     │ ◄──────────────────────────────  │
```

### Response Envelope
```json
{
  "data": [ ... ],
  "pagination": {
    "page": 1,
    "page_size": 50,
    "total_count": 142,
    "has_next": true
  },
  "meta": {
    "provider": "jobdiva",
    "request_id": "req_abc123",
    "warnings": []
  }
}
```

### Error Response
```json
{
  "error": {
    "code": "PROVIDER_ERROR",
    "message": "JobDiva API returned 401: Token expired",
    "provider_error": { ... },
    "request_id": "req_abc123"
  }
}
```

### Connection Resolution
When a customer calls `/v1/jobs`:
1. API key auth resolves customer_id
2. If `connection_id` query param provided → use that connection (validate ownership)
3. If not provided → auto-select the single active connection
4. If multiple connections → return error asking for explicit `connection_id`

---

## 9. Connector Architecture (Designed for 100+ ATS)

### 9.1 Scaling Philosophy
TalBridge is designed to scale to **100+ ATS connectors within months**. This requires:
- Adding a new ATS connector must be **trivially easy** (config-driven, not code-heavy)
- Browser connectors are **first-class citizens, not fallbacks** — many ATS have no API
- Each connection specifies its **access mode**: `api`, `browser`, or `auto` (try API, fall back to browser)
- The customer experience must be **identical** regardless of whether API or browser is used behind the scenes

### 9.2 Access Mode (Per Connection)

When a customer creates a connection, they (or the admin) specify the access mode:

```
Connection Config:
{
  "provider": "jobdiva",
  "access_mode": "auto",          // 'api' | 'browser' | 'auto'
  "credentials": {
    // API credentials (if access_mode = 'api' or 'auto')
    "client_id": "12345",
    "username": "api@company.com",
    "password": "secret123",

    // Browser credentials (if access_mode = 'browser' or 'auto')
    "login_url": "https://www.jobdiva.com/",
    "browser_username": "user@company.com",
    "browser_password": "loginpass"
  }
}
```

**Access mode behavior:**
- **`api`** — Use REST API only. Fail if API credentials invalid.
- **`browser`** — Use Playwright browser automation only. Fail if login fails.
- **`auto`** (recommended) — Try API first. If API fails (401, no credentials, rate limited), automatically fall back to browser. Best of both worlds.

### 9.3 Connector Types

#### Type 1: API Connector
For ATS with REST/SOAP APIs. Fast, reliable, supports write operations.
```
Request → Connector → REST API → ATS Server
```

#### Type 2: Browser Connector (MUST-HAVE for Phase 1)
For ATS with no API or gated API access. Uses Playwright headless browser.
```
Request → Connector → Playwright → Browser → ATS Web UI
```

**Browser connector resilience — multiple fallback methods:**

```
PRIMARY:   Playwright Chromium headless
    │
    │ If blocked/detected:
    ▼
FALLBACK 1: Playwright Firefox headless (different fingerprint)
    │
    │ If blocked:
    ▼
FALLBACK 2: Playwright with stealth plugin + random User-Agent
    │
    │ If blocked:
    ▼
FALLBACK 3: Playwright with proxy rotation (residential proxies)
    │
    │ If blocked:
    ▼
FALLBACK 4: Playwright with human-like delays + mouse movement
    │
    │ If all fail:
    ▼
ALERT:     Connection marked as 'degraded', admin notified
```

**Browser pool architecture:**
- Shared pool of Playwright browser instances (managed by BullMQ + Redis)
- Session persistence: cookies cached in Redis per connection (TTL matches session duration)
- Auto re-login on session expiry
- Screenshot-on-failure for debugging (stored locally, viewable in admin)
- Max concurrent browser sessions configurable per server
- Anti-detection: randomized delays, viewport variation, cookie management

#### Type 3: Hybrid Connector
API for supported operations, browser for the rest. Each method declares its source.
```
listJobs()    → API (fast, full coverage)
getJob()      → API
createNote()  → Browser (API doesn't support notes)
listUsers()   → Browser (not in API)
```

### 9.4 Connector Interface Contract

Every connector (API, browser, or hybrid) implements the same interface. The customer never knows which is used.

```typescript
interface AtsConnector {
  provider: string;
  displayName: string;
  connectorType: 'api' | 'browser' | 'hybrid';
  capabilities: ConnectorCapabilities;

  // Auth
  authenticate(creds): Promise<AuthResult>;
  testConnection(connection): Promise<HealthCheck>;

  // Standard CRUD (per entity)
  listCandidates(params): Promise<PaginatedResult<Candidate>>;
  getCandidate(remoteId): Promise<Candidate>;
  searchCandidates(query): Promise<PaginatedResult<Candidate>>;
  // ... (all 10 entities)

  // Escape hatch
  passthrough(req): Promise<RawResponse>;
}
```

### 9.5 Connector Registry (Plugin Architecture)

```typescript
// Adding a new ATS = register in one place
REGISTRY['jobdiva'] = {
  api: JobDivaApiConnector,
  browser: JobDivaBrowserConnector,
};
REGISTRY['ceipal'] = {
  api: CeipalApiConnector,
  browser: CeipalBrowserConnector,
};
REGISTRY['icims'] = {
  browser: ICIMSBrowserConnector,  // No API available
};
// ... 100+ providers
```

**Adding a new ATS connector requires:**
1. Create a folder: `connectors/{provider}/`
2. Implement `connector.ts` (API, browser, or both)
3. Implement `mapper.ts` (field mapping — mostly declarative config)
4. Register in `registry.ts`
5. **Zero changes** to core API routes, admin dashboard, or middleware

### 9.6 Declarative Field Mapping (Scaling to 100 Connectors)

To avoid maintaining 100 hand-coded mapper files, field mappings are **declarative JSON configs** with code overrides only for complex transformations:

```json
// connectors/jobdiva/mapping.json
{
  "candidate": {
    "remote_id": "CANDIDATEID",
    "first_name": "FIRSTNAME",
    "last_name": "LASTNAME",
    "email_addresses": {
      "source": "EMAIL",
      "transform": "single_email_to_array"
    },
    "phone_numbers": {
      "sources": ["HOMEPHONE", "CELLPHONE", "WORKPHONE"],
      "transform": "multi_phone_to_array",
      "types": ["home", "mobile", "work"]
    },
    "skills": {
      "source": "SKILLS",
      "transform": "comma_split"
    }
  },
  "job": {
    "remote_id": "JOBID",
    "title": "JOBTITLE",
    "description": "JOBDESCRIPTION",
    "status": { "source": "JOBSTATUS", "transform": "map_job_status" }
  }
}
```

A **generic mapper engine** processes these configs. Custom transformations are registered as named functions. This means:
- Most new connectors are **90% configuration, 10% code**
- Field mappings can eventually be edited in the admin UI (Phase 5)
- Mapping changes don't require code deployments

### 9.7 Browser Connector Base Class

All browser connectors extend a shared base class that handles:
- Login flow (fill form, submit, verify success)
- Session management (cookies in Redis, auto re-login)
- Anti-detection (delays, viewport, user-agent rotation)
- Table scraping (extract rows from data tables)
- Form filling (fill + submit forms for create operations)
- Pagination (click next page, scrape, repeat)
- Screenshot-on-failure
- Retry with fallback chain (Chromium → Firefox → stealth → proxy)

```typescript
class BrowserConnectorBase {
  login(creds): Promise<void>;
  ensureSession(): Promise<Page>;
  extractTable(page, selectors): Promise<Record<string, string>[]>;
  humanLikeType(page, selector, text): Promise<void>;
  screenshotOnError(page, error): Promise<string>;
  withFallbackChain(action): Promise<any>;  // Tries all fallback methods
}
```

A new browser connector only needs to provide:
1. CSS selectors for the ATS UI (login form, data tables, detail pages)
2. Navigation URLs for each entity
3. Field mapping config

### 9.8 Connector Scaling Timeline

| Timeline | ATS Count | Strategy |
|----------|-----------|----------|
| Week 1 | 1 | JobDiva (API + browser) |
| Week 2-3 | 5 | Ceipal, Bullhorn, iCIMS, Greenhouse (mix of API + browser) |
| Month 2-3 | 20 | Top 20 US staffing ATS, mostly browser connectors |
| Month 4-6 | 50 | Mid-tier ATS, using declarative mapping + browser base class |
| Month 6-12 | 100+ | Long tail, community-contributed connectors, recipe DSL |

---

## 10. Technology Stack

| Layer | Technology | Rationale |
|-------|-----------|-----------|
| Frontend | React 18 + Vite + Tailwind CSS | Fast dev, modern DX, matches team's existing stack |
| Backend | Fastify 5 + TypeScript | High throughput (2-3x Express), built-in schema validation, ideal for API gateway |
| Database | PostgreSQL 16 | Required. JSONB for flexible entity storage, reliable, ACID compliant |
| Cache | Redis 7 | Token caching, rate limiting, session storage |
| ORM/Query | Raw pg (node-postgres) | Simple, no code generation step, full SQL control |
| Migrations | node-pg-migrate | SQL-based migrations in version control, no ORM dependency |
| Encryption | AES-256-GCM + HMAC-SHA256 | AES for credentials at rest, HMAC for API key hashing |
| API Docs | @fastify/swagger + Swagger UI | Auto-generated OpenAPI spec from route schemas |
| Logging | Pino | Structured JSON logging, fast, Fastify-native |
| Containerization | Docker + Docker Compose | Consistent deployment, matches team workflow |
| Browser Automation | Playwright (Phase 1) | Cross-browser, maintained by Microsoft. First-class browser connectors with fallback chain. |
| Browser Pool | BullMQ (Redis-backed) | Job queue for browser automation requests, session management |

---

## 11. Success Metrics

### Phase 1 Launch Criteria
- [ ] Landing page loads in < 2s, Lighthouse score > 90
- [ ] Can create customer, generate API key, and make authenticated API call end-to-end
- [ ] JobDiva API connector successfully returns candidates, jobs, companies, users
- [ ] JobDiva browser connector works as fallback (login, scrape candidates/jobs)
- [ ] Access mode `auto` correctly falls back from API to browser
- [ ] Browser fallback chain (Chromium → Firefox → stealth) works
- [ ] Mock connector returns synthetic data for `tb_test_` keys
- [ ] Every API call is logged with full telemetry
- [ ] Usage dashboard shows request counts, error rates, latency
- [ ] Admin can create/revoke API keys and see usage per customer
- [ ] Admin can configure access_mode (api/browser/auto) per connection
- [ ] `docker compose up -d --build` brings up all services from scratch
- [ ] OpenAPI/Swagger docs accessible at `/docs`

### Phase 1 Success Metrics (30 days post-launch)
- Internal Aptask team successfully uses TalBridge to replace direct JobDiva calls in JobTalk
- Zero data loss during JobDiva API calls vs. direct integration
- API response overhead (TalBridge layer) < 200ms on average
- 99.5% uptime for the API service

### Future Success Metrics (Phase 2+)
- 3+ ATS connectors live (JobDiva, Ceipal, Bullhorn)
- 5+ external customers using the API
- < 1 week to add a new API connector
- Revenue from API usage billing

---

## 12. Constraints and Assumptions

### Constraints
1. **PostgreSQL only** — No other database options will be considered
2. **Docker Compose deployment** — All services must run via `docker compose up -d --build`
3. **No user authentication in Phase 1** — Admin dashboard is open (internal network only)
4. **JobDiva connector only in Phase 1** — No Ceipal, Bullhorn, or browser connectors
5. **Self-hosted** — No cloud SaaS deployment in Phase 1
6. **Port assignments:** FE=3016, BE=8016, PG=5439, Redis=6387 (pending user confirmation)

### Assumptions
1. Aptask has valid JobDiva API credentials (clientId, username, password) for testing
2. JobDiva API documentation matches current behavior (v2 endpoints)
3. Admin dashboard HTTP Basic Auth is sufficient for Phase 1 (OAuth2 in Phase 2)
4. Usage log partitioning by month handles expected Phase 1 volume
5. A single Redis instance is sufficient for token caching, rate limiting, idempotency, and DLQ
6. Cloudflared tunnel provides TLS termination for external traffic

---

## 13. Risks

| Risk | Impact | Likelihood | Mitigation |
|------|--------|------------|------------|
| JobDiva changes API without notice | HIGH | Medium | Version connector, monitor error rates, raw response caching |
| Usage log table grows too fast | Medium | High | Index on created_at, plan monthly partitioning for Phase 2 |
| Admin dashboard exposed publicly | Critical | Low | Phase 1: internal network only. Phase 2: add authentication |
| Credential encryption key leaked | Critical | Low | Env var, not in code. Key rotation support planned |
| Connector interface too rigid for future ATS | Medium | Medium | Passthrough API as escape hatch, flexible JSONB fields |
| Performance overhead of logging every request | Low | Medium | Async/fire-and-forget log writes, don't block response |

---

## 14. Out of Scope (Explicitly NOT Phase 1)

- User authentication / authorization (OAuth2, JWT, RBAC) — admin uses HTTP Basic Auth only
- Self-service sign-up and onboarding
- Billing and usage-based pricing
- Multiple ATS connectors beyond JobDiva (Ceipal, Bullhorn, iCIMS = Phase 2)
- Sync engine with polling/webhooks (Phase 3)
- Per-customer rate limiting (per-provider rate limiting IS in scope)
- Multi-region deployment
- CI/CD pipeline
- Prometheus/Grafana (Phase 2) — built-in monitoring dashboard and notification system ARE in scope
- SDK generation (TypeScript, Python clients)
- IP whitelisting for API keys
- Cache-first entity serving (pass-through only in Phase 1)

---

## 15. Resolved Questions (From Expert Review)

| # | Question | Resolution |
|---|----------|-----------|
| 1 | Multiple connections per provider? | **YES.** No UNIQUE constraint. Staffing companies need multiple accounts per ATS. |
| 2 | API versioning method? | **URL prefix (`/v1/`) only.** Header-based versioning is unnecessarily complex. (CTO: "You are not Netflix.") |
| 3 | Rate limiting in Phase 1? | **Per-provider rate limiting YES.** Per-customer deferred to Phase 2. |
| 4 | Data retention period? | **90 days default**, configurable via `LOG_RETENTION_DAYS` env var. |
| 5 | Passthrough restrictions? | **GET-only by default.** Writes require explicit `passthrough_writes_enabled` flag per connection. |
| 6 | Webhooks in Phase 1? | **NO.** Deferred to Phase 2 sync engine. |
| 7 | Test key behavior? | **Mock connector.** `tb_test_` keys hit a mock connector returning realistic synthetic data. Mock connector implemented before JobDiva connector. |
| 8 | Multi-tenancy model? | **Independent customers.** Organizations with multiple users deferred to Phase 2 auth. |

### Remaining Open Questions (Resolved by Product Owner)

| # | Question | Resolution |
|---|----------|-----------|
| 1 | Resume/document storage | **Configurable.** Support saving to AWS S3 buckets. Connection or system-level config for S3 bucket, region, and credentials. Proxy on-demand with optional S3 caching. |
| 2 | Connector versioning | **Internal decision** — version within a single connector using config flags. |
| 3 | JobDiva N+1 latency | **Deferred.** Document the limitation. List returns minimal fields; clients call get-by-ID for full detail. |
| 4 | Should customers be able to self-manage their own connections? | **Yes.** The `/v1/connections` endpoints are customer-facing. |
| 5 | Browser connector maintenance process? | **Yes, required.** Establish CSS selector monitoring and automated regression tests for browser connectors. |
| 6 | Pilot projects before rollout? | **No.** Move fast. Aptask is the pilot. |

---

## 16. Phased Roadmap (High Level)

### Phase 1: Foundation + JobDiva (Current — Week 1-2)
- Landing page
- API key management + admin dashboard (with HTTP Basic Auth)
- Usage logging (partitioned, with DLQ)
- Mock connector (for `tb_test_` keys)
- JobDiva API connector
- JobDiva browser connector + browser pool (Playwright)
- Access mode support: api / browser / auto
- Browser fallback chain (Chromium → Firefox → stealth)
- Core unified API with OpenAPI docs
- Per-provider rate limiting

### Phase 2: Rapid Connector Expansion (Week 2-4)
- Ceipal connector (API + browser)
- Bullhorn connector (API + browser)
- iCIMS browser connector
- Greenhouse connector (API)
- Declarative field mapping engine (JSON config + generic mapper)
- Browser connector base class refinement
- Connection health monitoring dashboard
- **Target: 5 ATS live**

### Phase 3: Scale to 20+ (Month 2-3)
- 15 more connectors using declarative mapping + browser base class
- Sync engine (polling + webhooks where supported)
- Anti-detection improvements (proxy rotation, residential IPs)
- Browser recipe DSL for rapid connector creation
- **Target: 20 ATS live**

### Phase 4: Production Hardening (Month 3-4)
- User authentication (OAuth2)
- Self-service onboarding
- Per-customer rate limiting
- Usage-based billing
- SDK generation (TypeScript, Python)
- CI/CD pipeline

### Phase 5: Scale to 100+ (Month 4-12)
- 80 more connectors (long tail ATS)
- Community-contributed connectors
- Custom field mapping UI in admin dashboard
- Multi-region deployment
- Enterprise features (SSO, audit logs)
- Managed/hosted offering (alongside self-hosted)
- **Target: 100+ ATS live**

---

## 17. Billing and Pricing Model (Future Phases)

Billing and pricing are **out of scope for Phase 1** but the architecture and usage logging are designed to support the following models when the time comes:

### Pricing Tiers (Planned)

| Tier | Target | Pricing Model | Includes |
|------|--------|---------------|----------|
| **Free / Developer** | Individual devs, evaluation | Free, 1,000 API calls/month | 1 connection, 1 ATS provider, community support |
| **Startup** | Small staffing firms (1-50 employees) | $99-299/month | 5 connections, 5 ATS providers, 50K API calls/month, email support |
| **Business** | Mid-size staffing (50-500 employees) | $499-999/month | 25 connections, all ATS providers, 500K API calls/month, priority support |
| **Enterprise** | Large staffing / HR tech vendors | Custom pricing | Unlimited connections, unlimited ATS, unlimited calls, SLA, dedicated support, SSO |

### Billing Dimensions (What the Usage Logs Already Track)
The `api_usage_logs` table already captures everything needed for billing:
- **API calls per month** — primary billing dimension
- **Data transferred** (request + response body sizes) — secondary dimension
- **Active connections** — per connection pricing option
- **ATS providers used** — per provider pricing option
- **Browser connector usage** — premium pricing for browser-based access (more resource-intensive)

### Implementation Requirements (Phase 4)
- Billing tables: `plans`, `subscriptions`, `invoices`, `invoice_line_items`
- Stripe integration for payment processing
- Usage metering aggregation (hourly rollups from `api_usage_logs`)
- Overage handling and alerts
- Self-service plan management in customer dashboard
- Invoice generation and email delivery

### Competitive Pricing Analysis

| Provider | Model | Typical Cost |
|----------|-------|-------------|
| Merge.dev | Per connection/month | $500-2,000/month for 10 connections |
| Kombo.io | Per employee/month | ~$1/employee/month |
| Apideck | Per connection/month | $150-1,000/month |
| **TalBridge** | Usage-based (API calls) | More predictable, scales with actual usage |

**Key insight:** Usage-based pricing is more attractive to customers who are evaluating or have variable usage. It lowers the barrier to entry vs. per-connection pricing where you pay even for idle connections.

---

## Appendix A: Competitive Landscape

| Feature | TalBridge | Merge.dev | Kombo.io | Apideck |
|---------|-----------|-----------|----------|---------|
| ATS Focus | Yes (staffing) | HR broadly | HR broadly | Multi-category |
| Self-hosted | Yes | No (cloud) | No (cloud) | No (cloud) |
| Browser connectors | Yes (Phase 1) | No | No | No |
| Pricing | Usage-based | Per connection | Per connection | Per connection |
| Staffing-specific entities | Yes (billing, spread) | No | No | No |
| Custom field mapping | Yes | Limited | Limited | Yes |
| Passthrough API | Yes | Yes | No | Yes |
| Open source | Planned | No | No | No |

---

## Appendix B: Unified Entity Field Reference

### Candidate (Key Fields)
```
id, remote_id, provider, first_name, last_name, email_addresses[],
phone_numbers[], current_title, current_company, skills[], tags[],
address{}, resume_urls[], attachments[], status, source,
application_ids[], created_at, modified_at, remote_data{}, custom_fields[]
```

### Job (Key Fields)
```
id, remote_id, provider, title, code, description, public_description,
status, type, salary_min, salary_max, salary_currency, pay_frequency,
locations[], remote, company_id, department_id, hiring_manager_id,
recruiter_ids[], skills[], experience_min, experience_max, education,
positions, start_date, end_date, closing_date, created_at, modified_at,
remote_data{}, custom_fields[]
```

### Application (Key Fields)
```
id, remote_id, provider, candidate_id, job_id, status, applied_at,
rejected_at, source, credited_to_id, current_stage, reject_reason,
created_at, modified_at, remote_data{}, custom_fields[]
```

See `universal-ats-architecture.md` sections 1.2-1.11 for complete field definitions of all 10 entities.

---

## Appendix C: Full System Architecture

### C.1 High-Level Architecture Diagram

```
                            INTERNET
                               │
                    ┌──────────┴──────────┐
                    │   CUSTOMER APPS     │
                    │                     │
                    │  curl / SDK / App   │
                    │  X-API-Key: tb_...  │
                    └──────────┬──────────┘
                               │
                               │ HTTPS (port 8016)
                               │
┌──────────────────────────────┴──────────────────────────────────┐
│                       TAL BRIDGE PLATFORM                        │
│                                                                  │
│  ┌─────────────────────┐    ┌──────────────────────────────┐    │
│  │   LANDING PAGE       │    │      ADMIN DASHBOARD          │   │
│  │   (React + Vite)     │    │      (React + Vite)           │   │
│  │   Port 3016          │    │      Port 3016                │   │
│  │                      │    │                               │   │
│  │  - Hero              │    │  - Customer Management        │   │
│  │  - Features          │    │  - API Key Management         │   │
│  │  - How It Works      │    │  - Connection Management      │   │
│  │  - API Preview       │    │  - Usage Log Viewer           │   │
│  │  - CTA               │    │  - Dashboard Stats            │   │
│  └─────────────────────┘    └──────────┬────────────────────┘   │
│                                         │                        │
│                                         │ HTTP /api proxy        │
│                                         ▼                        │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │                 TAL BRIDGE API SERVER                      │   │
│  │                 (Fastify 5 + TypeScript)                   │   │
│  │                 Port 8016                                  │   │
│  │                                                           │   │
│  │  ┌─────────────────────────────────────────────────────┐  │   │
│  │  │                    MIDDLEWARE LAYER                   │  │   │
│  │  │                                                      │  │   │
│  │  │  ┌──────────────┐  ┌──────────────┐  ┌───────────┐  │  │   │
│  │  │  │  API Key Auth │  │ Usage Logger │  │ Error     │  │  │   │
│  │  │  │              │  │              │  │ Handler   │  │  │   │
│  │  │  │ X-API-Key →  │  │ Log every   │  │           │  │  │   │
│  │  │  │ SHA-256 →    │  │ request +   │  │ Standard  │  │  │   │
│  │  │  │ DB lookup →  │  │ response    │  │ error     │  │  │   │
│  │  │  │ customer_id  │  │ async write │  │ envelope  │  │  │   │
│  │  │  └──────────────┘  └──────────────┘  └───────────┘  │  │   │
│  │  └─────────────────────────────────────────────────────┘  │   │
│  │                                                           │   │
│  │  ┌───────────────────────┐  ┌──────────────────────────┐  │   │
│  │  │   ADMIN ROUTES         │  │   CUSTOMER API (/v1/)     │  │   │
│  │  │   /admin/*             │  │                           │  │   │
│  │  │                        │  │  /v1/providers            │  │   │
│  │  │  POST   /customers     │  │  /v1/connections          │  │   │
│  │  │  POST   /api-keys      │  │  /v1/candidates           │  │   │
│  │  │  GET    /connections   │  │  /v1/jobs                 │  │   │
│  │  │  GET    /usage         │  │  /v1/applications         │  │   │
│  │  │  GET    /dashboard     │  │  /v1/companies            │  │   │
│  │  │                        │  │  /v1/users                │  │   │
│  │  │  (No auth - Phase 1)   │  │  /v1/activities           │  │   │
│  │  │                        │  │  /v1/passthrough          │  │   │
│  │  └───────────────────────┘  │  ...                       │  │   │
│  │                              └──────────┬────────────────┘  │   │
│  │                                         │                    │   │
│  │  ┌──────────────────────────────────────┴─────────────────┐ │   │
│  │  │              CONNECTOR ROUTER                           │ │   │
│  │  │                                                         │ │   │
│  │  │  customer_id → connection → provider → load connector   │ │   │
│  │  │                                                         │ │   │
│  │  │  ┌──────────────────────────────────────────────────┐   │ │   │
│  │  │  │              CONNECTOR REGISTRY                   │   │ │   │
│  │  │  │                                                   │   │ │   │
│  │  │  │  'jobdiva'  → JobDivaConnector (Phase 1)         │   │ │   │
│  │  │  │  'ceipal'   → CeipalConnector  (Phase 2)         │   │ │   │
│  │  │  │  'bullhorn' → BullhornConnector (Phase 2)        │   │ │   │
│  │  │  │  'icims'    → iCIMSConnector    (Phase 3)        │   │ │   │
│  │  │  │   ...       → ...               (Phase 5)        │   │ │   │
│  │  │  └──────────────────────────────────────────────────┘   │ │   │
│  │  └─────────────────────────────────────────────────────────┘ │   │
│  └──────────────────────────────────────────────────────────────┘   │
│                    │                         │                       │
│          ┌────────┴────────┐       ┌────────┴────────┐             │
│          ▼                 ▼       ▼                  ▼             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐     │
│  │ PostgreSQL 16 │  │   Redis 7    │  │   External ATS APIs   │    │
│  │ Port 5439     │  │   Port 6387  │  │                       │    │
│  │               │  │              │  │  ┌─────────────────┐  │    │
│  │ - customers   │  │ - Token      │  │  │    JobDiva      │  │    │
│  │ - api_keys    │  │   cache      │  │  │    REST API v2  │  │    │
│  │ - connections │  │ - Rate       │  │  │                 │  │    │
│  │ - usage_logs  │  │   limiting   │  │  │  authenticate   │  │    │
│  │ - ats_entities│  │ - Session    │  │  │  bi/JobDetail   │  │    │
│  │ - sync_runs   │  │   store      │  │  │  TalentSearch   │  │    │
│  │ - migrations  │  │              │  │  │  ...            │  │    │
│  └──────────────┘  └──────────────┘  │  └─────────────────┘  │    │
│                                       │  ┌─────────────────┐  │    │
│                                       │  │  Ceipal (Ph 2)  │  │    │
│                                       │  └─────────────────┘  │    │
│                                       │  ┌─────────────────┐  │    │
│                                       │  │  Bullhorn (Ph 2)│  │    │
│                                       │  └─────────────────┘  │    │
│                                       └───────────────────────┘    │
└────────────────────────────────────────────────────────────────────┘
```

### C.2 Request Lifecycle (Detailed Data Flow)

```
Customer App
    │
    │  GET /v1/candidates/search?skills=Python&location=NYC
    │  X-API-Key: tb_live_a3Kx9mPqR7wZ2nB5vL8cY1dF4gH6jT0e
    │
    ▼
┌─── FASTIFY SERVER (port 8016) ──────────────────────────────────┐
│                                                                  │
│  STEP 1: API Key Authentication (middleware)                     │
│  ├── Extract X-API-Key header                                    │
│  ├── SHA-256 hash the key                                        │
│  ├── SELECT * FROM api_keys WHERE key_hash = $1 AND is_active    │
│  ├── If not found → 401 { error: "Invalid API key" }            │
│  ├── Resolve customer_id from api_keys.customer_id               │
│  ├── Attach { customerId, apiKeyId } to request context          │
│  └── UPDATE api_keys SET last_used_at = NOW() (fire-and-forget)  │
│                                                                  │
│  STEP 2: Usage Logger Start (onRequest hook)                     │
│  ├── Record request start timestamp                              │
│  ├── Capture request body size                                   │
│  └── Store in request context for later                          │
│                                                                  │
│  STEP 3: Route Handler (/v1/candidates/search)                   │
│  ├── Parse query params: skills=Python, location=NYC             │
│  ├── Resolve connection:                                         │
│  │   ├── If connection_id in query → validate ownership          │
│  │   └── Else → SELECT * FROM ats_connections                    │
│  │       WHERE customer_id = $1 AND status = 'connected'         │
│  ├── Load connector from registry: REGISTRY['jobdiva']           │
│  ├── Decrypt credentials: AES-256-GCM(connection.credentials_enc)│
│  └── Call connector.searchCandidates(params)                     │
│                                                                  │
│  STEP 4: JobDiva Connector                                       │
│  ├── Check Redis for cached token: ats:token:{connection_id}     │
│  ├── If no token → authenticate(clientId, user, pass) → cache    │
│  ├── Map unified params → JD params:                             │
│  │   skills=Python → keyWords=Python                             │
│  │   location=NYC  → state=NY                                    │
│  ├── Call JobDiva: POST /jobdiva/TalentSearch                    │
│  │   Authorization: Bearer {jd_token}                            │
│  ├── Receive JD response: [{ CANDIDATEID, FIRSTNAME, ... }]     │
│  ├── Map each result → UnifiedCandidate:                         │
│  │   FIRSTNAME      → first_name                                 │
│  │   LASTNAME       → last_name                                  │
│  │   EMAIL          → email_addresses[0].value                   │
│  │   SKILLS         → skills (split by comma)                    │
│  │   CANDIDATEID    → remote_id                                  │
│  └── Return { data: UnifiedCandidate[], pagination, meta }       │
│                                                                  │
│  STEP 5: Response                                                │
│  ├── Wrap in standard envelope:                                  │
│  │   { data: [...], pagination: {...}, meta: { provider, ... } } │
│  ├── Set response headers: X-Request-Id, X-Provider              │
│  └── Send 200 OK                                                 │
│                                                                  │
│  STEP 6: Usage Logger End (onResponse hook)                      │
│  ├── Compute latency_ms = now - startTime                        │
│  ├── Capture response status + body size                         │
│  └── INSERT INTO api_usage_logs (...) (fire-and-forget)          │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

### C.3 Connector Architecture (Internal)

```
┌──────────────────────────────────────────────────────────────┐
│                    CONNECTOR INTERFACE                         │
│                                                               │
│  Every connector implements this contract:                    │
│                                                               │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ interface AtsConnector {                                  │ │
│  │   provider: string                  // 'jobdiva'         │ │
│  │   displayName: string               // 'JobDiva'         │ │
│  │   connectorType: 'api'|'browser'    // 'api'             │ │
│  │   capabilities: ConnectorCapabilities                     │ │
│  │                                                           │ │
│  │   // Auth                                                 │ │
│  │   authenticate(creds): AuthResult                         │ │
│  │   refreshAuth(connection): AuthResult                     │ │
│  │   testConnection(connection): HealthCheck                 │ │
│  │                                                           │ │
│  │   // Entities (each returns unified types)                │ │
│  │   listCandidates(params): PaginatedResult<Candidate>      │ │
│  │   getCandidate(remoteId): Candidate                       │ │
│  │   searchCandidates(query): PaginatedResult<Candidate>     │ │
│  │   listJobs(params): PaginatedResult<Job>                  │ │
│  │   getJob(remoteId): Job                                   │ │
│  │   searchJobs(query): PaginatedResult<Job>                 │ │
│  │   // ... (all 10 entities)                                │ │
│  │                                                           │ │
│  │   // Escape hatch                                         │ │
│  │   passthrough(req): RawResponse                           │ │
│  │ }                                                         │ │
│  └─────────────────────────────────────────────────────────┘ │
│                           │                                   │
│              ┌────────────┼────────────┐                     │
│              ▼            ▼            ▼                      │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐         │
│  │ JobDiva      │ │ Ceipal       │ │ Bullhorn     │         │
│  │ Connector    │ │ Connector    │ │ Connector    │         │
│  │              │ │              │ │              │         │
│  │ auth.ts      │ │ auth.ts      │ │ auth.ts      │         │
│  │ mapper.ts    │ │ mapper.ts    │ │ mapper.ts    │         │
│  │ types.ts     │ │ types.ts     │ │ types.ts     │         │
│  │ connector.ts │ │ connector.ts │ │ connector.ts │         │
│  └──────┬───────┘ └──────┬───────┘ └──────┬───────┘         │
│         │                │                │                   │
│         ▼                ▼                ▼                   │
│    JD REST API     Ceipal REST      Bullhorn REST            │
│    v2              v1               + OAuth2                 │
└──────────────────────────────────────────────────────────────┘
```

### C.4 Docker Compose Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                   docker-compose.yml                           │
│                                                               │
│  ┌──────────────┐   ┌──────────────┐   ┌─────────────────┐  │
│  │ talbridge-web │   │ talbridge-api│   │ talbridge-       │  │
│  │ (React/Vite)  │   │ (Fastify)    │   │ browser          │  │
│  │ :3016         │──►│ :8016        │──►│ (Playwright)     │  │
│  │               │   │              │   │                  │  │
│  │ Landing Page  │   │ Admin Routes │   │ Browser pool     │  │
│  │ Admin UI      │   │ /v1/* Routes │   │ BullMQ workers   │  │
│  └──────────────┘   └──────┬───────┘   │ Chromium+Firefox │  │
│                             │           └─────────────────┘  │
│                    ┌────────┼────────┐                        │
│                    ▼                 ▼                         │
│           ┌──────────────┐  ┌──────────────┐                 │
│           │ talbridge-db │  │ talbridge-   │                 │
│           │ (Postgres 16)│  │ redis        │                 │
│           │ :5439        │  │ (Redis 7)    │                 │
│           │              │  │ :6387        │                 │
│           │ Volume:      │  │              │                 │
│           │ pgdata       │  │ Volume:      │                 │
│           └──────────────┘  │ redisdata    │                 │
│                              └──────────────┘                 │
└──────────────────────────────────────────────────────────────┘
```

### C.5 Security Architecture

```
┌────────────────────────────────────────────────────────────┐
│                  SECURITY LAYERS                            │
│                                                             │
│  LAYER 1: API Key Authentication                            │
│  ┌────────────────────────────────────────────────────────┐ │
│  │ Customer sends: X-API-Key: tb_live_a3Kx...            │ │
│  │                                                        │ │
│  │ Server does:                                           │ │
│  │   hash = SHA-256(key)                                  │ │
│  │   SELECT FROM api_keys WHERE key_hash = hash           │ │
│  │   AND is_active = true AND (expires_at IS NULL          │ │
│  │   OR expires_at > NOW())                               │ │
│  │                                                        │ │
│  │ Key is NEVER stored in plaintext. Only hash + hint.    │ │
│  └────────────────────────────────────────────────────────┘ │
│                                                             │
│  LAYER 2: Credential Encryption at Rest                     │
│  ┌────────────────────────────────────────────────────────┐ │
│  │ ATS credentials (JobDiva clientId/user/pass):          │ │
│  │                                                        │ │
│  │   plaintext = JSON.stringify({ clientId, user, pass }) │ │
│  │   iv = crypto.randomBytes(16)                          │ │
│  │   cipher = AES-256-GCM(ENCRYPTION_KEY, iv)             │ │
│  │   encrypted = cipher.update(plaintext) + cipher.final()│ │
│  │   authTag = cipher.getAuthTag()                        │ │
│  │   stored = iv + authTag + encrypted  (as BYTEA)        │ │
│  │                                                        │ │
│  │ ENCRYPTION_KEY from env var. Never in code or DB.      │ │
│  └────────────────────────────────────────────────────────┘ │
│                                                             │
│  LAYER 3: Request Sanitization                              │
│  ┌────────────────────────────────────────────────────────┐ │
│  │ Usage logs NEVER store:                                │ │
│  │   - X-API-Key header                                   │ │
│  │   - Authorization headers                              │ │
│  │   - Decrypted credentials                              │ │
│  │   - Cookie headers                                     │ │
│  │                                                        │ │
│  │ Request bodies truncated at 10KB in logs.              │ │
│  └────────────────────────────────────────────────────────┘ │
│                                                             │
│  LAYER 4: Network Isolation (Phase 1)                       │
│  ┌────────────────────────────────────────────────────────┐ │
│  │ Admin dashboard (/admin/*) accessible on private       │ │
│  │ network only. No public internet exposure.             │ │
│  │                                                        │ │
│  │ Phase 2: Add OAuth2/JWT authentication to admin.       │ │
│  └────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────┘
```

---

## Appendix D: API Glossary and Reference Dictionary

### D.1 Authentication

All customer-facing API calls require the `X-API-Key` header.

```bash
# Every request must include this header
curl -H "X-API-Key: tb_live_a3Kx9mPqR7wZ2nB5vL8cY1dF4gH6jT0e" \
     https://api.talbridge.io/v1/candidates
```

Admin endpoints (`/admin/*`) require no authentication in Phase 1.

---

### D.2 Providers

**List all supported ATS providers and their capabilities.**

```bash
GET /v1/providers
```

Response:
```json
{
  "data": [
    {
      "provider": "jobdiva",
      "display_name": "JobDiva",
      "connector_type": "api",
      "status": "available",
      "auth_type": "bearer",
      "credential_fields": [
        { "key": "client_id", "label": "Client ID", "type": "string", "required": true },
        { "key": "username", "label": "API Username", "type": "string", "required": true },
        { "key": "password", "label": "API Password", "type": "password", "required": true }
      ],
      "capabilities": {
        "candidates": { "list": true, "get": true, "create": false, "update": false, "search": true },
        "jobs": { "list": true, "get": true, "create": false, "update": true, "search": true },
        "applications": { "list": true, "get": true, "create": false, "update": false },
        "companies": { "list": true, "get": true, "search": true },
        "users": { "list": true, "get": true },
        "activities": { "list": false, "create": true },
        "documents": { "upload_resume": true, "get_resume": true }
      }
    }
  ]
}
```

---

### D.3 Connections

**Create a connection to an ATS provider.**

```bash
POST /v1/connections
X-API-Key: tb_live_...
Content-Type: application/json

{
  "provider": "jobdiva",
  "name": "Main JobDiva Account",
  "credentials": {
    "client_id": "12345",
    "username": "api@company.com",
    "password": "secret123"
  }
}
```

Response:
```json
{
  "data": {
    "id": "conn_8f3a2b1c-4d5e-6f7a-8b9c-0d1e2f3a4b5c",
    "provider": "jobdiva",
    "name": "Main JobDiva Account",
    "status": "connected",
    "created_at": "2026-03-24T10:00:00Z"
  }
}
```

**Test a connection.**

```bash
POST /v1/connections/{connection_id}/test
X-API-Key: tb_live_...
```

Response:
```json
{
  "data": {
    "healthy": true,
    "latency_ms": 234,
    "provider": "jobdiva",
    "message": "Successfully authenticated with JobDiva API"
  }
}
```

**List connections.**

```bash
GET /v1/connections
X-API-Key: tb_live_...
```

**Delete a connection.**

```bash
DELETE /v1/connections/{connection_id}
X-API-Key: tb_live_...
```

---

### D.4 Candidates

**List candidates (paginated).**

```bash
GET /v1/candidates?page=1&page_size=20&modified_after=2026-01-01T00:00:00Z
X-API-Key: tb_live_...
```

Response:
```json
{
  "data": [
    {
      "id": "cand_abc123",
      "remote_id": "98765",
      "provider": "jobdiva",
      "first_name": "Jane",
      "last_name": "Smith",
      "email_addresses": [
        { "value": "jane@example.com", "type": "work" }
      ],
      "phone_numbers": [
        { "value": "+1-555-0100", "type": "mobile" }
      ],
      "current_title": "Senior Python Developer",
      "current_company": "TechCorp",
      "skills": ["Python", "Django", "PostgreSQL", "AWS"],
      "address": {
        "city": "New York",
        "state": "NY",
        "country": "US",
        "postal_code": "10001"
      },
      "status": "ACTIVE",
      "source": "LinkedIn",
      "resume_urls": ["https://..."],
      "created_at": "2025-06-15T08:30:00Z",
      "modified_at": "2026-03-20T14:22:00Z",
      "remote_data": { "CANDIDATEID": 98765, "FIRSTNAME": "Jane", "..." : "..." }
    }
  ],
  "pagination": {
    "page": 1,
    "page_size": 20,
    "total_count": 1542,
    "has_next": true
  },
  "meta": {
    "provider": "jobdiva",
    "request_id": "req_f7e8d9c0",
    "warnings": []
  }
}
```

**Get a single candidate.**

```bash
GET /v1/candidates/{remote_id}
X-API-Key: tb_live_...
```

**Search candidates.**

```bash
GET /v1/candidates/search?skills=Python,AWS&location=NYC&title=Senior
X-API-Key: tb_live_...
```

---

### D.5 Jobs

**List jobs (paginated).**

```bash
GET /v1/jobs?status=OPEN&page=1&page_size=50
X-API-Key: tb_live_...
```

Response:
```json
{
  "data": [
    {
      "id": "job_def456",
      "remote_id": "JD-2024-001",
      "provider": "jobdiva",
      "title": "Senior Full Stack Developer",
      "code": "JD-2024-001",
      "description": "We are looking for a Senior Full Stack Developer...",
      "status": "OPEN",
      "type": "CONTRACT",
      "salary_min": 80,
      "salary_max": 95,
      "salary_currency": "USD",
      "pay_frequency": "HOURLY",
      "locations": [
        { "city": "Austin", "state": "TX", "country": "US" }
      ],
      "remote": false,
      "company_id": "comp_789",
      "skills": ["React", "Node.js", "TypeScript", "PostgreSQL"],
      "experience_min": 5,
      "positions": 2,
      "start_date": "2026-04-15",
      "created_at": "2026-03-01T09:00:00Z",
      "modified_at": "2026-03-22T11:30:00Z",
      "remote_data": { "JOBID": 12345, "JOBTITLE": "Senior Full Stack Developer", "..." : "..." }
    }
  ],
  "pagination": { "page": 1, "page_size": 50, "total_count": 87, "has_next": true },
  "meta": { "provider": "jobdiva", "request_id": "req_a1b2c3d4", "warnings": [] }
}
```

**Get a single job.**

```bash
GET /v1/jobs/{remote_id}
X-API-Key: tb_live_...
```

**Search jobs.**

```bash
GET /v1/jobs/search?keyword=Python&status=OPEN&location=NYC
X-API-Key: tb_live_...
```

**Update a job (if supported by provider).**

```bash
PATCH /v1/jobs/{remote_id}
X-API-Key: tb_live_...
Content-Type: application/json

{
  "status": "CLOSED",
  "closing_date": "2026-03-24"
}
```

---

### D.6 Applications (Submittals)

**List applications.**

```bash
GET /v1/applications?job_id=JD-2024-001&status=INTERVIEW
X-API-Key: tb_live_...
```

Response:
```json
{
  "data": [
    {
      "id": "app_ghi789",
      "remote_id": "SUB-55001",
      "provider": "jobdiva",
      "candidate_id": "98765",
      "job_id": "JD-2024-001",
      "status": "INTERVIEW",
      "current_stage": "Phone Screen",
      "applied_at": "2026-03-10T14:00:00Z",
      "source": "Recruiter Sourced",
      "credited_to_id": "REC-100",
      "created_at": "2026-03-10T14:00:00Z",
      "modified_at": "2026-03-21T09:15:00Z"
    }
  ],
  "pagination": { "page": 1, "page_size": 50, "total_count": 12, "has_next": false },
  "meta": { "provider": "jobdiva", "request_id": "req_e5f6g7h8" }
}
```

**Get a single application.**

```bash
GET /v1/applications/{remote_id}
X-API-Key: tb_live_...
```

---

### D.7 Companies

**List companies.**

```bash
GET /v1/companies?page=1&page_size=25
X-API-Key: tb_live_...
```

**Search companies.**

```bash
GET /v1/companies/search?name=Acme&industry=Technology
X-API-Key: tb_live_...
```

Response:
```json
{
  "data": [
    {
      "id": "comp_jkl012",
      "remote_id": "COMP-500",
      "provider": "jobdiva",
      "name": "Acme Technologies Inc.",
      "industry": "Information Technology",
      "website": "https://acme.example.com",
      "phone": "+1-555-0200",
      "address": {
        "street": "100 Main St",
        "city": "San Francisco",
        "state": "CA",
        "country": "US",
        "postal_code": "94105"
      },
      "status": "Active",
      "created_at": "2024-01-15T10:00:00Z",
      "modified_at": "2026-03-18T16:45:00Z"
    }
  ],
  "pagination": { "page": 1, "page_size": 25, "total_count": 3, "has_next": false },
  "meta": { "provider": "jobdiva", "request_id": "req_i9j0k1l2" }
}
```

**Get a single company.**

```bash
GET /v1/companies/{remote_id}
X-API-Key: tb_live_...
```

---

### D.8 Users (Recruiters)

**List ATS users.**

```bash
GET /v1/users
X-API-Key: tb_live_...
```

Response:
```json
{
  "data": [
    {
      "id": "user_mno345",
      "remote_id": "REC-100",
      "provider": "jobdiva",
      "first_name": "John",
      "last_name": "Recruiter",
      "email": "john@staffingco.com",
      "role": "Senior Recruiter",
      "is_active": true,
      "phone": "+1-555-0300",
      "created_at": "2023-06-01T09:00:00Z",
      "modified_at": "2026-03-22T08:00:00Z"
    }
  ],
  "pagination": { "page": 1, "page_size": 50, "total_count": 15, "has_next": false },
  "meta": { "provider": "jobdiva", "request_id": "req_m3n4o5p6" }
}
```

**Get a single user.**

```bash
GET /v1/users/{remote_id}
X-API-Key: tb_live_...
```

---

### D.9 Activities (Notes / Calls / Emails)

**Create an activity (note).**

```bash
POST /v1/activities
X-API-Key: tb_live_...
Content-Type: application/json

{
  "type": "NOTE",
  "subject": "Initial phone screen completed",
  "body": "Candidate has 7 years of Python experience. Strong communication skills. Moving to next round.",
  "candidate_id": "98765",
  "job_id": "JD-2024-001"
}
```

Response:
```json
{
  "data": {
    "id": "act_pqr678",
    "remote_id": "NOTE-88001",
    "provider": "jobdiva",
    "type": "NOTE",
    "subject": "Initial phone screen completed",
    "body": "Candidate has 7 years of Python experience...",
    "candidate_id": "98765",
    "job_id": "JD-2024-001",
    "user_id": null,
    "performed_at": "2026-03-24T15:30:00Z"
  },
  "meta": { "provider": "jobdiva", "request_id": "req_q7r8s9t0" }
}
```

**List activities.**

```bash
GET /v1/activities?candidate_id=98765
X-API-Key: tb_live_...
```

---

### D.10 Interviews

**List interviews.**

```bash
GET /v1/interviews?application_id=SUB-55001
X-API-Key: tb_live_...
```

Response:
```json
{
  "data": [
    {
      "id": "int_stu901",
      "remote_id": "INT-7700",
      "provider": "jobdiva",
      "application_id": "SUB-55001",
      "job_id": "JD-2024-001",
      "candidate_id": "98765",
      "status": "SCHEDULED",
      "type": "VIDEO",
      "start_at": "2026-03-26T10:00:00Z",
      "end_at": "2026-03-26T11:00:00Z",
      "location": "https://zoom.us/j/123456",
      "interviewers": [
        { "name": "Sarah Manager", "email": "sarah@acme.com" }
      ]
    }
  ],
  "pagination": { "page": 1, "page_size": 50, "total_count": 1, "has_next": false },
  "meta": { "provider": "jobdiva", "request_id": "req_u1v2w3x4" }
}
```

**Get a single interview.**

```bash
GET /v1/interviews/{remote_id}
X-API-Key: tb_live_...
```

---

### D.11 Offers

**List offers.**

```bash
GET /v1/offers?status=PENDING
X-API-Key: tb_live_...
```

Response:
```json
{
  "data": [
    {
      "id": "off_vwx234",
      "remote_id": "OFF-3300",
      "provider": "jobdiva",
      "application_id": "SUB-55001",
      "candidate_id": "98765",
      "job_id": "JD-2024-001",
      "status": "PENDING",
      "start_date": "2026-04-15",
      "salary": 90,
      "currency": "USD",
      "created_at": "2026-03-23T16:00:00Z",
      "modified_at": "2026-03-23T16:00:00Z"
    }
  ],
  "pagination": { "page": 1, "page_size": 50, "total_count": 1, "has_next": false },
  "meta": { "provider": "jobdiva", "request_id": "req_y5z6a7b8" }
}
```

---

### D.12 Departments

**List departments.**

```bash
GET /v1/departments
X-API-Key: tb_live_...
```

Response:
```json
{
  "data": [
    {
      "id": "dept_yza567",
      "remote_id": "DEPT-10",
      "provider": "jobdiva",
      "name": "Engineering",
      "parent_id": null
    },
    {
      "id": "dept_bcd890",
      "remote_id": "DEPT-11",
      "provider": "jobdiva",
      "name": "Frontend Team",
      "parent_id": "DEPT-10"
    }
  ],
  "meta": { "provider": "jobdiva", "request_id": "req_c9d0e1f2" }
}
```

---

### D.13 Documents (Resumes)

**Upload a resume.**

```bash
POST /v1/candidates/{remote_id}/resume
X-API-Key: tb_live_...
Content-Type: multipart/form-data

file: @resume.pdf
```

**Get resume URL.**

```bash
GET /v1/candidates/{remote_id}/resume
X-API-Key: tb_live_...
```

Response:
```json
{
  "data": {
    "url": "https://cdn.talbridge.io/resumes/...",
    "filename": "jane_smith_resume.pdf",
    "content_type": "application/pdf",
    "size_bytes": 245760
  }
}
```

---

### D.14 Passthrough (Raw ATS API Access)

For ATS-specific operations not in the common data model.

```bash
POST /v1/passthrough
X-API-Key: tb_live_...
Content-Type: application/json

{
  "method": "GET",
  "path": "/bi/NewUpdatedBillingRecords",
  "params": {
    "fromDate": "03/01/2026",
    "toDate": "03/24/2026"
  }
}
```

Response:
```json
{
  "data": {
    "status": 200,
    "headers": { "content-type": "application/json" },
    "body": [ ... raw ATS response ... ]
  },
  "meta": {
    "provider": "jobdiva",
    "request_id": "req_g3h4i5j6",
    "warnings": ["This is a passthrough response — data is not normalized"]
  }
}
```

---

### D.15 Sync

**Trigger a manual sync.**

```bash
POST /v1/sync/trigger
X-API-Key: tb_live_...
Content-Type: application/json

{
  "connection_id": "conn_8f3a2b1c...",
  "entity_types": ["candidates", "jobs"]
}
```

**Get sync status.**

```bash
GET /v1/sync/status?connection_id=conn_8f3a2b1c...
X-API-Key: tb_live_...
```

**Get sync history.**

```bash
GET /v1/sync/history?connection_id=conn_8f3a2b1c...&limit=10
X-API-Key: tb_live_...
```

---

### D.16 Common Query Parameters (All List Endpoints)

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `page` | integer | 1 | Page number (1-based) |
| `page_size` | integer | 50 | Results per page (max 200) |
| `modified_after` | ISO 8601 | — | Only records modified after this timestamp |
| `modified_before` | ISO 8601 | — | Only records modified before this timestamp |
| `created_after` | ISO 8601 | — | Only records created after this timestamp |
| `sort_by` | string | `modified_at` | Field to sort by |
| `sort_order` | `asc` or `desc` | `desc` | Sort direction |
| `include_remote_data` | boolean | false | Include raw ATS response in `remote_data` field |
| `fields` | string | — | Comma-separated list of fields to return (sparse fieldsets) |
| `connection_id` | UUID | — | Which ATS connection to use (required if customer has multiple) |

---

### D.17 Error Codes

| Code | HTTP Status | Description |
|------|------------|-------------|
| `INVALID_API_KEY` | 401 | API key is missing, invalid, revoked, or expired |
| `FORBIDDEN` | 403 | API key does not have access to this resource |
| `NOT_FOUND` | 404 | Resource not found |
| `VALIDATION_ERROR` | 400 | Request parameters failed validation |
| `PROVIDER_ERROR` | 502 | The underlying ATS API returned a non-retryable error (4xx from ATS) |
| `AUTH_EXPIRED` | 502 | ATS authentication token expired and automatic refresh failed |
| `RATE_LIMITED` | 429 | Too many requests — per-provider rate limit exceeded. Retry after `Retry-After` header. |
| `NOT_SUPPORTED` | 501 | This operation is not supported by the connected ATS provider |
| `NO_CONNECTION` | 400 | No active ATS connection found for this customer |
| `MULTIPLE_CONNECTIONS` | 400 | Multiple connections found; specify `connection_id` query parameter |
| `CONNECTION_FAILED` | 504 | Could not connect to ATS (network error, timeout after 10s) |
| `CONNECTION_TIMEOUT` | 504 | ATS API call timed out (exceeded 10s connector timeout) |
| `CIRCUIT_OPEN` | 503 | Circuit breaker is open for this ATS provider. Retry after `Retry-After` header. |
| `PASSTHROUGH_WRITE_DENIED` | 403 | Passthrough write operations not enabled for this connection |
| `IDEMPOTENCY_CONFLICT` | 409 | Idempotency-Key already used with different request parameters |
| `INTERNAL_ERROR` | 500 | Unexpected server error |

**HTTP Status Code Semantics:**
- **400:** Client error — bad request parameters, missing required fields, multiple connections without specifying which
- **401:** Authentication error — TalBridge API key issue (not ATS auth)
- **403:** Authorization error — valid key but not permitted (passthrough writes denied, etc.)
- **404:** Resource not found in ATS or TalBridge
- **409:** Conflict — idempotency key reuse with different payload
- **429:** Rate limited — customer or provider rate limit exceeded
- **500:** TalBridge internal error (bug)
- **501:** ATS does not support this operation (based on capabilities)
- **502:** ATS returned an error (TalBridge is the gateway, ATS is the upstream)
- **503:** Service temporarily unavailable (circuit breaker open)
- **504:** ATS request timed out (gateway timeout)

Error response format:
```json
{
  "error": {
    "code": "PROVIDER_ERROR",
    "message": "JobDiva API returned 401: Token expired",
    "provider_error": {
      "status": 401,
      "body": "Token has expired. Please re-authenticate."
    },
    "request_id": "req_abc123"
  }
}
```

---

### D.18 Admin API Reference

**Create a customer.**

```bash
POST /admin/customers
Content-Type: application/json

{
  "name": "Acme Staffing",
  "email": "admin@acmestaffing.com",
  "company": "Acme Staffing Inc."
}
```

**Generate an API key.**

```bash
POST /admin/customers/{customer_id}/api-keys
Content-Type: application/json

{
  "name": "Production Key",
  "prefix": "tb_live_"
}
```

Response (full key shown ONLY here, ONCE):
```json
{
  "data": {
    "id": "key_xyz789",
    "key": "tb_live_a3Kx9mPqR7wZ2nB5vL8cY1dF4gH6jT0e",
    "name": "Production Key",
    "key_hint": "tb_live_...T0e",
    "created_at": "2026-03-24T10:00:00Z"
  },
  "meta": {
    "warning": "Save this key now. It will not be shown again."
  }
}
```

**Revoke an API key.**

```bash
DELETE /admin/api-keys/{key_id}
```

**Query usage logs.**

```bash
GET /admin/usage?customer_id=cust_abc&from=2026-03-01&to=2026-03-24&path=/v1/candidates&status=200&page=1&page_size=100
```

**Get dashboard stats.**

```bash
GET /admin/dashboard
```

Response:
```json
{
  "data": {
    "total_customers": 12,
    "active_api_keys": 18,
    "total_connections": 14,
    "requests_today": 4521,
    "requests_this_month": 87432,
    "error_rate_today": 0.023,
    "avg_latency_ms": 342,
    "data_transferred_mb": 156.7,
    "top_endpoints": [
      { "path": "/v1/candidates/search", "count": 2341 },
      { "path": "/v1/jobs", "count": 1876 },
      { "path": "/v1/candidates", "count": 987 }
    ],
    "top_customers": [
      { "name": "Acme Staffing", "requests": 3210 },
      { "name": "TechRecruit", "requests": 1842 }
    ]
  }
}
```

---

*End of PRD v1.0 — Awaiting CTO, Senior Architect, and OpenAI reviews*
