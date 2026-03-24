# Universal ATS Gateway — Architecture

A self-hosted unified ATS API layer (like Merge/Kombo/Apideck) that sits between
JobTalk and 90+ ATS providers. JobTalk speaks one API. The gateway translates.

```
┌──────────────────────────────────────────────────────────────────────┐
│                          JOBTALK APP                                 │
│                                                                      │
│  app_client (React)  ──►  app_api (Express)                         │
│                           │                                          │
│                           ▼                                          │
│                    ┌──────────────┐                                   │
│                    │ ATS Gateway  │  ◄── Single internal API          │
│                    │   Client     │      POST /ats/jobs/search        │
│                    └──────┬───────┘      GET  /ats/candidates/:id     │
│                           │              etc.                         │
└───────────────────────────┼──────────────────────────────────────────┘
                            │ HTTP (internal)
                            ▼
┌──────────────────────────────────────────────────────────────────────┐
│                     ATS GATEWAY SERVICE                              │
│                     (standalone microservice)                        │
│                                                                      │
│  ┌─────────────┐  ┌─────────────┐  ┌──────────────┐                │
│  │  Unified     │  │  Connector  │  │  Sync        │                │
│  │  REST API    │──│  Router     │──│  Engine      │                │
│  │              │  │             │  │              │                │
│  │  /jobs       │  │ tenantId →  │  │  polling     │                │
│  │  /candidates │  │ which ATS?  │  │  webhooks    │                │
│  │  /submittals │  │ which creds?│  │  cursors     │                │
│  │  /interviews │  │             │  │              │                │
│  │  /companies  │  │             │  │              │                │
│  │  /users      │  │             │  │              │                │
│  │  /activities │  │             │  │              │                │
│  │  /passthru   │  │             │  │              │                │
│  └─────────────┘  └──────┬──────┘  └──────────────┘                │
│                          │                                           │
│            ┌─────────────┼─────────────┐                            │
│            ▼             ▼             ▼                             │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐                │
│  │  API         │ │  API         │ │  Browser     │                │
│  │  Connector   │ │  Connector   │ │  Connector   │                │
│  │  (JobDiva)   │ │  (Ceipal)    │ │  (Scraper)   │                │
│  │              │ │              │ │              │                │
│  │  Translates  │ │  Translates  │ │  Playwright  │                │
│  │  Unified ↔   │ │  Unified ↔   │ │  headless    │                │
│  │  JD API v2   │ │  Ceipal v1   │ │  browser     │                │
│  └──────────────┘ └──────────────┘ └──────────────┘                │
│            ▲             ▲             ▲                             │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐                │
│  │  Bullhorn    │ │  Lever       │ │  iCIMS       │                │
│  │  Connector   │ │  Connector   │ │  Browser     │                │
│  │              │ │              │ │  Connector   │                │
│  └──────────────┘ └──────────────┘ └──────────────┘                │
│        ...             ...             ...                          │
│                   (90+ connectors)                                  │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 1. Common Data Model

Every ATS uses different names for the same concepts. The gateway normalizes to
these 10 core entities. This is the **only** schema JobTalk ever sees.

### 1.1 Entities

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│  Company     │────►│    Job       │────►│ Application  │
│  (Client)    │     │  (Requisition)    │  (Submittal) │
└─────────────┘     └──────┬──────┘     └──────┬───────┘
                           │                    │
                    ┌──────┴──────┐      ┌──────┴───────┐
                    │  JobPosting │      │  Candidate    │
                    │  (Public)   │      │  (Applicant)  │
                    └─────────────┘      └──────┬───────┘
                                                │
                                    ┌───────────┼───────────┐
                                    ▼           ▼           ▼
                              ┌──────────┐ ┌──────────┐ ┌──────────┐
                              │Interview │ │  Offer   │ │ Activity │
                              └──────────┘ └──────────┘ └──────────┘

                    ┌─────────────┐     ┌─────────────┐
                    │    User      │     │  Department  │
                    │ (Recruiter)  │     │ (Division)   │
                    └─────────────┘     └─────────────┘
```

### 1.2 Candidate (Unified)

```typescript
interface UnifiedCandidate {
  id: string;                        // Gateway internal ID
  remote_id: string;                 // ID in the source ATS
  provider: string;                  // 'jobdiva' | 'ceipal' | 'bullhorn' | ...

  // Core fields — normalized across all ATS
  first_name: string;
  last_name: string;
  email_addresses: EmailAddress[];   // { value, type: 'personal'|'work' }
  phone_numbers: PhoneNumber[];      // { value, type: 'mobile'|'home'|'work' }
  current_title: string | null;
  current_company: string | null;
  skills: string[];
  tags: string[];

  // Location
  address: Address | null;           // { street, city, state, country, postal_code }

  // Documents
  resume_urls: string[];
  attachments: Attachment[];         // { filename, url, type: 'resume'|'cover_letter'|'other' }

  // Status
  status: CandidateStatus;          // ACTIVE | INACTIVE | ARCHIVED
  source: string | null;            // Where they came from

  // Relationships
  application_ids: string[];         // Links to UnifiedApplication

  // Timestamps
  created_at: string;                // ISO 8601
  modified_at: string;

  // Provider-specific data (everything we couldn't normalize)
  remote_data: Record<string, any>;  // Raw response from ATS
  custom_fields: CustomField[];      // { key, value, type }
}
```

### 1.3 Job (Unified)

```typescript
interface UnifiedJob {
  id: string;
  remote_id: string;
  provider: string;

  // Core
  title: string;
  code: string | null;               // Req ID / job code
  description: string | null;        // Internal description
  public_description: string | null; // Public job posting
  status: JobStatus;                 // OPEN | CLOSED | DRAFT | ON_HOLD | CANCELLED
  type: JobType;                     // FULL_TIME | PART_TIME | CONTRACT | TEMP | INTERN

  // Compensation
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;    // ISO 4217
  pay_frequency: string | null;      // HOURLY | DAILY | WEEKLY | MONTHLY | ANNUALLY

  // Location
  locations: Address[];
  remote: boolean;

  // Relationships
  company_id: string | null;
  department_id: string | null;
  hiring_manager_id: string | null;
  recruiter_ids: string[];

  // Requirements
  skills: string[];
  experience_min: number | null;     // Years
  experience_max: number | null;
  education: string | null;
  work_authorization: string | null;
  clearance_type: string | null;

  // Dates
  start_date: string | null;
  end_date: string | null;
  closing_date: string | null;
  created_at: string;
  modified_at: string;

  // Counts
  positions: number;                 // Number of openings

  remote_data: Record<string, any>;
  custom_fields: CustomField[];
}
```

### 1.4 Application (Unified)

```typescript
interface UnifiedApplication {
  id: string;
  remote_id: string;
  provider: string;

  candidate_id: string;
  job_id: string;
  status: ApplicationStatus;         // SUBMITTED | SCREENING | INTERVIEW | OFFER | HIRED
                                     // | REJECTED | WITHDRAWN
  applied_at: string;
  rejected_at: string | null;
  source: string | null;
  credited_to_id: string | null;     // Recruiter who sourced

  current_stage: string | null;      // Free text — varies by ATS
  reject_reason: string | null;

  created_at: string;
  modified_at: string;
  remote_data: Record<string, any>;
  custom_fields: CustomField[];
}
```

### 1.5 Interview (Unified)

```typescript
interface UnifiedInterview {
  id: string;
  remote_id: string;
  provider: string;

  application_id: string;
  job_id: string | null;
  candidate_id: string | null;

  status: InterviewStatus;           // SCHEDULED | COMPLETED | CANCELLED | NO_SHOW
  type: string | null;               // PHONE | VIDEO | ONSITE | PANEL

  start_at: string | null;
  end_at: string | null;
  location: string | null;

  interviewers: InterviewParticipant[];  // { user_id, name, email }

  feedback: string | null;
  rating: number | null;

  created_at: string;
  modified_at: string;
  remote_data: Record<string, any>;
}
```

### 1.6 Company (Unified)

```typescript
interface UnifiedCompany {
  id: string;
  remote_id: string;
  provider: string;

  name: string;
  industry: string | null;
  website: string | null;
  phone: string | null;
  address: Address | null;

  status: string | null;             // Provider-specific
  category: string | null;

  created_at: string;
  modified_at: string;
  remote_data: Record<string, any>;
  custom_fields: CustomField[];
}
```

### 1.7 User (Unified)

```typescript
interface UnifiedUser {
  id: string;
  remote_id: string;
  provider: string;

  first_name: string;
  last_name: string;
  email: string;
  role: string | null;               // Recruiter, Manager, Admin, etc.
  is_active: boolean;

  department_id: string | null;
  avatar_url: string | null;
  phone: string | null;

  created_at: string;
  modified_at: string;
  remote_data: Record<string, any>;
}
```

### 1.8 Activity (Unified)

```typescript
interface UnifiedActivity {
  id: string;
  remote_id: string;
  provider: string;

  type: ActivityType;                // NOTE | EMAIL | CALL | MEETING | STATUS_CHANGE | OTHER
  subject: string | null;
  body: string | null;

  candidate_id: string | null;
  job_id: string | null;
  user_id: string | null;           // Who performed the activity

  performed_at: string;
  remote_data: Record<string, any>;
}
```

### 1.9 Offer (Unified)

```typescript
interface UnifiedOffer {
  id: string;
  remote_id: string;
  provider: string;

  application_id: string;
  candidate_id: string | null;
  job_id: string | null;

  status: OfferStatus;              // DRAFT | PENDING | ACCEPTED | DECLINED | EXPIRED
  start_date: string | null;
  salary: number | null;
  currency: string | null;

  created_at: string;
  modified_at: string;
  remote_data: Record<string, any>;
}
```

### 1.10 Department (Unified)

```typescript
interface UnifiedDepartment {
  id: string;
  remote_id: string;
  provider: string;

  name: string;
  parent_id: string | null;

  remote_data: Record<string, any>;
}
```

### 1.11 Shared Types

```typescript
interface EmailAddress { value: string; type: 'personal' | 'work' | 'other'; }
interface PhoneNumber  { value: string; type: 'mobile' | 'home' | 'work' | 'other'; }
interface Address      { street?: string; city?: string; state?: string; country?: string; postal_code?: string; }
interface Attachment   { id: string; filename: string; url: string; type: 'resume' | 'cover_letter' | 'other'; }
interface CustomField  { key: string; value: any; type: 'string' | 'number' | 'boolean' | 'date' | 'list'; }

type CandidateStatus    = 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
type JobStatus          = 'OPEN' | 'CLOSED' | 'DRAFT' | 'ON_HOLD' | 'CANCELLED';
type JobType            = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'TEMP' | 'INTERN' | 'OTHER';
type ApplicationStatus  = 'SUBMITTED' | 'SCREENING' | 'INTERVIEW' | 'OFFER' | 'HIRED' | 'REJECTED' | 'WITHDRAWN';
type InterviewStatus    = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
type ActivityType       = 'NOTE' | 'EMAIL' | 'CALL' | 'MEETING' | 'STATUS_CHANGE' | 'OTHER';
type OfferStatus        = 'DRAFT' | 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED';
```

---

## 2. Unified REST API (What JobTalk Calls)

### 2.1 Endpoint Map

All endpoints accept `X-Tenant-Id` header for multi-tenancy routing.

```
AUTH & CONFIG
  POST   /ats/connections                  Create ATS connection for tenant
  GET    /ats/connections                  List tenant's ATS connections
  GET    /ats/connections/:id              Get connection details
  PATCH  /ats/connections/:id              Update connection (creds, config)
  DELETE /ats/connections/:id              Remove connection
  POST   /ats/connections/:id/test         Test connection health
  GET    /ats/providers                    List supported ATS providers + metadata

CANDIDATES
  GET    /ats/candidates                   List candidates (paginated, filtered)
  GET    /ats/candidates/:id               Get single candidate
  POST   /ats/candidates                   Create candidate in ATS
  PATCH  /ats/candidates/:id               Update candidate
  GET    /ats/candidates/search            Search by name/email/phone/skills

JOBS
  GET    /ats/jobs                         List jobs (paginated, filtered)
  GET    /ats/jobs/:id                     Get single job
  POST   /ats/jobs                         Create job in ATS (if supported)
  PATCH  /ats/jobs/:id                     Update job in ATS (if supported)
  GET    /ats/jobs/search                  Search jobs by keyword/status/location

APPLICATIONS (SUBMITTALS)
  GET    /ats/applications                 List applications
  GET    /ats/applications/:id             Get single application
  POST   /ats/applications                 Create application (submit candidate to job)
  PATCH  /ats/applications/:id             Update application status

INTERVIEWS
  GET    /ats/interviews                   List interviews
  GET    /ats/interviews/:id               Get single interview

COMPANIES
  GET    /ats/companies                    List companies/clients
  GET    /ats/companies/:id                Get single company
  GET    /ats/companies/search             Search companies

USERS
  GET    /ats/users                        List ATS users/recruiters
  GET    /ats/users/:id                    Get single user

OFFERS
  GET    /ats/offers                       List offers
  GET    /ats/offers/:id                   Get single offer

ACTIVITIES
  GET    /ats/activities                   List activities for candidate/job
  POST   /ats/activities                   Create activity (note, log call, etc.)

DEPARTMENTS
  GET    /ats/departments                  List departments/divisions

DOCUMENTS
  POST   /ats/candidates/:id/resume        Upload resume
  GET    /ats/candidates/:id/resume         Get resume content/URL
  POST   /ats/candidates/:id/attachments   Upload attachment

SYNC
  POST   /ats/sync/trigger                 Force sync for a connection
  GET    /ats/sync/status                  Get sync status/cursor
  GET    /ats/sync/history                 Get sync run history

PASSTHROUGH (for ATS-specific calls not in common model)
  POST   /ats/passthrough                  Forward raw request to underlying ATS
         body: { method, path, headers, body }
         Returns raw ATS response

WEBHOOKS (incoming from ATS providers)
  POST   /ats/webhooks/:provider           Receive webhook events
```

### 2.2 Common Query Parameters

All list endpoints support:

| Param | Type | Description |
|-------|------|-------------|
| `page` | int | Page number (1-based) |
| `page_size` | int | Results per page (default 50, max 200) |
| `modified_after` | ISO 8601 | Incremental sync filter |
| `modified_before` | ISO 8601 | Date range filter |
| `created_after` | ISO 8601 | Filter by creation date |
| `sort_by` | string | Field to sort by |
| `sort_order` | 'asc' \| 'desc' | Sort direction |
| `include_remote_data` | boolean | Include raw ATS response in `remote_data` |
| `fields` | string | Comma-separated fields to return (sparse fieldsets) |

### 2.3 Response Envelope

```typescript
// List response
{
  data: UnifiedEntity[];
  pagination: {
    page: number;
    page_size: number;
    total_count: number;
    has_next: boolean;
    next_cursor: string | null;     // For cursor-based pagination
  };
  meta: {
    provider: string;
    request_id: string;
    warnings: string[];             // e.g. "field X not supported by this provider"
  };
}

// Single response
{
  data: UnifiedEntity;
  meta: {
    provider: string;
    request_id: string;
    warnings: string[];
  };
}

// Error response
{
  error: {
    code: string;                   // PROVIDER_ERROR | AUTH_EXPIRED | RATE_LIMITED
                                    // | NOT_SUPPORTED | VALIDATION_ERROR
    message: string;
    provider_error: any | null;     // Raw error from ATS if applicable
    request_id: string;
  };
}
```

---

## 3. Connector Architecture

### 3.1 Connector Interface

Every ATS connector implements this interface. This is the **only contract**
a connector developer needs to fulfill.

```typescript
interface AtsConnector {
  // Metadata
  readonly provider: string;         // 'jobdiva' | 'ceipal' | 'bullhorn' | ...
  readonly displayName: string;
  readonly connectorType: 'api' | 'browser' | 'hybrid';
  readonly capabilities: ConnectorCapabilities;

  // Auth
  authenticate(credentials: ProviderCredentials): Promise<AuthResult>;
  refreshAuth(connection: AtsConnection): Promise<AuthResult>;
  testConnection(connection: AtsConnection): Promise<HealthCheck>;

  // CRUD — each returns unified types, or throws NotSupportedError
  listCandidates(params: ListParams): Promise<PaginatedResult<UnifiedCandidate>>;
  getCandidate(remoteId: string): Promise<UnifiedCandidate>;
  createCandidate?(data: CreateCandidateInput): Promise<UnifiedCandidate>;
  updateCandidate?(remoteId: string, data: Partial<CreateCandidateInput>): Promise<UnifiedCandidate>;
  searchCandidates?(query: CandidateSearchQuery): Promise<PaginatedResult<UnifiedCandidate>>;

  listJobs(params: ListParams): Promise<PaginatedResult<UnifiedJob>>;
  getJob(remoteId: string): Promise<UnifiedJob>;
  createJob?(data: CreateJobInput): Promise<UnifiedJob>;
  updateJob?(remoteId: string, data: Partial<CreateJobInput>): Promise<UnifiedJob>;
  searchJobs?(query: JobSearchQuery): Promise<PaginatedResult<UnifiedJob>>;

  listApplications(params: ListParams): Promise<PaginatedResult<UnifiedApplication>>;
  getApplication(remoteId: string): Promise<UnifiedApplication>;
  createApplication?(data: CreateApplicationInput): Promise<UnifiedApplication>;
  updateApplication?(remoteId: string, data: Partial<CreateApplicationInput>): Promise<UnifiedApplication>;

  listInterviews?(params: ListParams): Promise<PaginatedResult<UnifiedInterview>>;
  getInterview?(remoteId: string): Promise<UnifiedInterview>;

  listCompanies?(params: ListParams): Promise<PaginatedResult<UnifiedCompany>>;
  getCompany?(remoteId: string): Promise<UnifiedCompany>;
  searchCompanies?(query: CompanySearchQuery): Promise<PaginatedResult<UnifiedCompany>>;

  listUsers?(params: ListParams): Promise<PaginatedResult<UnifiedUser>>;
  getUser?(remoteId: string): Promise<UnifiedUser>;

  listOffers?(params: ListParams): Promise<PaginatedResult<UnifiedOffer>>;
  getOffer?(remoteId: string): Promise<UnifiedOffer>;

  listActivities?(params: ListParams): Promise<PaginatedResult<UnifiedActivity>>;
  createActivity?(data: CreateActivityInput): Promise<UnifiedActivity>;

  listDepartments?(): Promise<UnifiedDepartment[]>;

  // Documents
  uploadResume?(candidateRemoteId: string, file: Buffer, filename: string): Promise<Attachment>;
  getResume?(candidateRemoteId: string): Promise<ResumeContent>;

  // Passthrough — forward raw request to provider API
  passthrough(request: PassthroughRequest): Promise<PassthroughResponse>;

  // Sync
  getIncrementalChanges?(entity: EntityType, cursor: string | null): Promise<SyncResult>;
  handleWebhook?(payload: any, headers: Record<string, string>): Promise<WebhookEvent[]>;
}

interface ConnectorCapabilities {
  // Which operations each entity supports
  candidates: { list: boolean; get: boolean; create: boolean; update: boolean; search: boolean; };
  jobs:       { list: boolean; get: boolean; create: boolean; update: boolean; search: boolean; };
  applications: { list: boolean; get: boolean; create: boolean; update: boolean; };
  interviews: { list: boolean; get: boolean; };
  companies:  { list: boolean; get: boolean; search: boolean; };
  users:      { list: boolean; get: boolean; };
  offers:     { list: boolean; get: boolean; };
  activities: { list: boolean; create: boolean; };
  departments: { list: boolean; };
  documents:  { upload_resume: boolean; get_resume: boolean; };

  // Sync capabilities
  incremental_sync: boolean;
  webhooks: boolean;

  // Auth type
  auth_type: 'api_key' | 'oauth2' | 'basic' | 'bearer' | 'browser_session';

  // Rate limits
  rate_limit: { requests_per_minute: number; burst: number; } | null;

  // Batch support
  batch_get: boolean;                // Can fetch multiple records in one call
}
```

### 3.2 Three Connector Types

#### Type 1: API Connector (standard)

For ATS systems with a proper REST/SOAP API (JobDiva, Ceipal, Bullhorn, Lever,
Greenhouse, Workday, etc.).

```
JobTalk → Gateway → API Connector → ATS REST API
                    ┌─────────────────────────────┐
                    │  1. Receive unified request   │
                    │  2. Map to provider params    │
                    │  3. Call provider API          │
                    │  4. Map response → unified    │
                    │  5. Return unified entity      │
                    └─────────────────────────────┘
```

#### Type 2: Browser Connector (agentic scraping)

For ATS systems with no API, locked-down API, or when API access is denied.
Uses headless Playwright to automate the ATS web UI.

```
JobTalk → Gateway → Browser Connector → Playwright → ATS Web UI
                    ┌─────────────────────────────────────────────┐
                    │  1. Receive unified request                   │
                    │  2. Launch/reuse browser session              │
                    │  3. Navigate to correct ATS page              │
                    │  4. Fill forms / click buttons / read DOM     │
                    │  5. Extract data from page                    │
                    │  6. Map scraped data → unified entity         │
                    │  7. Return unified entity                     │
                    │                                               │
                    │  Session management:                          │
                    │  - Cookie jar per tenant per provider         │
                    │  - Auto re-login on session expiry            │
                    │  - Screenshot on failure for debugging        │
                    │  - Retry with backoff on transient failures   │
                    │  - Queue to limit concurrent browser sessions │
                    └─────────────────────────────────────────────┘
```

Browser connector infrastructure:

```typescript
interface BrowserConnectorBase {
  // Session management
  login(credentials: BrowserCredentials): Promise<BrowserSession>;
  isSessionAlive(session: BrowserSession): Promise<boolean>;

  // Navigation helpers
  navigateTo(page: Page, url: string): Promise<void>;
  waitForSelector(page: Page, selector: string, timeout?: number): Promise<void>;

  // Data extraction
  extractTable(page: Page, tableSelector: string): Promise<Record<string, string>[]>;
  extractForm(page: Page, formSelector: string): Promise<Record<string, string>>;

  // Anti-detection
  randomDelay(min: number, max: number): Promise<void>;
  humanLikeType(page: Page, selector: string, text: string): Promise<void>;

  // Error handling
  screenshotOnError(page: Page, error: Error): Promise<string>;  // Returns screenshot path
}

interface BrowserCredentials {
  login_url: string;
  username: string;
  password: string;
  mfa_secret?: string;              // TOTP secret for 2FA
  login_selectors: {                // CSS selectors for login form
    username_field: string;
    password_field: string;
    submit_button: string;
    success_indicator: string;      // Selector that confirms successful login
  };
}
```

#### Type 3: Hybrid Connector

Some ATS systems have partial APIs. Use API for what's available, browser for the rest.

```typescript
class iCIMSConnector implements AtsConnector {
  connectorType = 'hybrid';

  // API-backed (iCIMS has API for these)
  listJobs(params) { return this.apiClient.get('/jobs', params); }
  getJob(id) { return this.apiClient.get(`/jobs/${id}`); }

  // Browser-backed (iCIMS doesn't expose these via API)
  listActivities(params) { return this.browserAgent.scrapeActivities(params); }
  createActivity(data) { return this.browserAgent.fillActivityForm(data); }
}
```

### 3.3 Connector Registry

```typescript
// connectors/registry.ts
const CONNECTOR_REGISTRY: Record<string, ConnectorFactory> = {
  // API connectors
  'jobdiva':      () => new JobDivaConnector(),
  'ceipal':       () => new CeipalConnector(),
  'bullhorn':     () => new BullhornConnector(),
  'lever':        () => new LeverConnector(),
  'greenhouse':   () => new GreenhouseConnector(),
  'workday':      () => new WorkdayConnector(),
  'taleo':        () => new TaleoConnector(),
  'icims':        () => new ICIMSConnector(),
  'smartrecruiters': () => new SmartRecruitersConnector(),
  'jazz_hr':      () => new JazzHRConnector(),
  'bamboo_hr':    () => new BambooHRConnector(),
  'recruitee':    () => new RecruiteeConnector(),
  'ashby':        () => new AshbyConnector(),
  'teamtailor':   () => new TeamtailorConnector(),

  // Browser connectors
  'dice_browser':     () => new DiceBrowserConnector(),
  'monster_browser':  () => new MonsterBrowserConnector(),
  'careerbuilder_browser': () => new CareerBuilderBrowserConnector(),

  // Hybrid connectors
  'icims_hybrid': () => new ICIMSHybridConnector(),
};

function getConnector(provider: string): AtsConnector {
  const factory = CONNECTOR_REGISTRY[provider];
  if (!factory) throw new Error(`Unknown ATS provider: ${provider}`);
  return factory();
}
```

---

## 4. Connection & Credential Management

### 4.1 Connection Model

```typescript
interface AtsConnection {
  id: string;                        // UUID
  tenant_id: number;                 // Links to JobTalk tenant
  provider: string;                  // 'jobdiva' | 'ceipal' | ...
  connector_type: 'api' | 'browser' | 'hybrid';
  status: 'connected' | 'disconnected' | 'error' | 'rate_limited';

  // Encrypted credentials (varies by provider)
  credentials: EncryptedJSON;        // AES-256 encrypted
  // JobDiva: { clientId, username, password }
  // Ceipal: { email, password, api_key }
  // OAuth2: { client_id, client_secret, refresh_token }
  // Browser: { login_url, username, password, selectors }

  // Token cache
  access_token: string | null;
  token_expires_at: string | null;
  refresh_token: string | null;

  // Sync state
  sync_enabled: boolean;
  sync_interval_minutes: number;     // Default 60
  last_sync_at: string | null;
  sync_cursors: Record<string, string>; // Per-entity cursors

  // Config
  field_mappings: FieldMapping[];    // Custom field mappings
  webhook_url: string | null;        // Webhook endpoint for this provider

  created_at: string;
  updated_at: string;
}

interface FieldMapping {
  unified_field: string;             // e.g. 'candidate.current_title'
  provider_field: string;            // e.g. 'job_title' (Ceipal) or 'TITLE' (JobDiva)
  transform?: 'uppercase' | 'lowercase' | 'date_iso' | 'custom';
  custom_transform?: string;         // JS expression for custom mapping
}
```

### 4.2 DB Schema (PostgreSQL in gateway)

```sql
CREATE TABLE ats_connections (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     INTEGER NOT NULL,
  provider      VARCHAR(50) NOT NULL,
  connector_type VARCHAR(10) NOT NULL DEFAULT 'api',
  status        VARCHAR(20) NOT NULL DEFAULT 'disconnected',
  credentials   BYTEA NOT NULL,          -- AES-256 encrypted JSON
  access_token  TEXT,
  token_expires TIMESTAMPTZ,
  refresh_token TEXT,
  sync_enabled  BOOLEAN DEFAULT true,
  sync_interval INTEGER DEFAULT 60,
  last_sync_at  TIMESTAMPTZ,
  sync_cursors  JSONB DEFAULT '{}',
  field_mappings JSONB DEFAULT '[]',
  webhook_url   TEXT,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(tenant_id, provider)            -- One connection per provider per tenant
);

-- Cache normalized entities for fast reads and offline access
CREATE TABLE ats_entities (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id UUID REFERENCES ats_connections(id),
  entity_type   VARCHAR(20) NOT NULL,    -- 'candidate', 'job', etc.
  remote_id     VARCHAR(255) NOT NULL,
  data          JSONB NOT NULL,          -- Unified entity JSON
  remote_data   JSONB,                   -- Raw provider response
  synced_at     TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(connection_id, entity_type, remote_id)
);

CREATE INDEX idx_entities_type_modified ON ats_entities(entity_type, (data->>'modified_at'));
CREATE INDEX idx_entities_connection ON ats_entities(connection_id, entity_type);

-- Sync log
CREATE TABLE ats_sync_runs (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id UUID REFERENCES ats_connections(id),
  entity_type   VARCHAR(20),
  status        VARCHAR(20),             -- running | completed | failed
  started_at    TIMESTAMPTZ DEFAULT NOW(),
  finished_at   TIMESTAMPTZ,
  records_synced INTEGER DEFAULT 0,
  error_message TEXT,
  cursor_before VARCHAR(255),
  cursor_after  VARCHAR(255)
);
```

---

## 5. Sync Engine

### 5.1 Sync Strategies

```
Strategy 1: POLLING (most common — JobDiva, Ceipal, most ATS)
  - Cron runs every N minutes per connection
  - Calls listXxx(modified_after=last_cursor)
  - Upserts into ats_entities
  - Updates cursor

Strategy 2: WEBHOOKS (Greenhouse, Lever, Ashby, etc.)
  - ATS pushes events to /ats/webhooks/:provider
  - Gateway validates signature, maps event to entity
  - Upserts into ats_entities
  - Falls back to polling as consistency check

Strategy 3: BROWSER SYNC (scraper connectors)
  - Scheduled, less frequent (every 4-6 hours)
  - Browser navigates to list pages, paginates, extracts data
  - Compares with cached data, upserts changes
  - Rate limited to avoid detection
```

### 5.2 Sync Flow

```
┌─────────┐    ┌──────────┐    ┌───────────┐    ┌──────────┐
│  Cron /  │───►│  Sync    │───►│ Connector │───►│  ATS     │
│  Webhook │    │  Engine  │    │ .list()   │    │  API/UI  │
└─────────┘    └────┬─────┘    └───────────┘    └──────────┘
                    │
                    ▼
              ┌──────────┐    ┌──────────────┐
              │  Diff &  │───►│  ats_entities │
              │  Upsert  │    │  (Postgres)  │
              └────┬─────┘    └──────────────┘
                   │
                   ▼
              ┌──────────┐
              │  Emit    │──► JobTalk webhook / Redis pub-sub
              │  Events  │    "candidate.updated", "job.created", etc.
              └──────────┘
```

---

## 6. Browser Connector Infrastructure

### 6.1 Architecture

```
┌─────────────────────────────────────────────┐
│            Browser Pool Manager              │
│                                              │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐       │
│  │ Session  │ │ Session  │ │ Session  │ ...  │
│  │ Tenant 1 │ │ Tenant 2 │ │ Tenant 3 │      │
│  │ ATS: X   │ │ ATS: Y   │ │ ATS: X   │      │
│  └─────────┘ └─────────┘ └─────────┘       │
│                                              │
│  - Max concurrent sessions (configurable)    │
│  - Session reuse with cookie persistence     │
│  - Auto-cleanup of idle sessions             │
│  - Queue for excess requests                 │
└─────────────────────────────────────────────┘
```

### 6.2 Anti-Detection Measures

```typescript
const BROWSER_CONFIG = {
  // Rotate user agents
  userAgents: [...],

  // Random delays between actions (ms)
  minActionDelay: 500,
  maxActionDelay: 2000,

  // Human-like mouse movement
  mouseMovement: true,

  // Viewport randomization
  viewportWidth: [1280, 1366, 1440, 1920],
  viewportHeight: [720, 768, 900, 1080],

  // Request throttling
  maxRequestsPerMinute: 30,

  // Session duration limits
  maxSessionDuration: 30 * 60 * 1000,  // 30 min

  // Proxy rotation (optional)
  proxyPool: [],
};
```

### 6.3 Scraper Definition Pattern

Each browser connector defines page-level scraping recipes:

```typescript
// Example: scraping a generic ATS candidate list page
const CANDIDATE_LIST_RECIPE = {
  url: '/candidates',
  waitFor: '.candidate-table',
  pagination: {
    type: 'click',                   // 'click' | 'scroll' | 'url_param'
    nextSelector: '.pagination .next',
    hasNextCheck: '.pagination .next:not(.disabled)',
  },
  extraction: {
    rowSelector: '.candidate-table tbody tr',
    fields: {
      remote_id:   { selector: 'td:nth-child(1)', attribute: 'text' },
      first_name:  { selector: 'td:nth-child(2)', attribute: 'text', transform: 'split_name_first' },
      last_name:   { selector: 'td:nth-child(2)', attribute: 'text', transform: 'split_name_last' },
      email:       { selector: 'td:nth-child(3) a', attribute: 'href', transform: 'extract_mailto' },
      status:      { selector: 'td:nth-child(4) .badge', attribute: 'text' },
      modified_at: { selector: 'td:nth-child(5)', attribute: 'text', transform: 'parse_date' },
    },
  },
};
```

---

## 7. Deployment Architecture

### 7.1 Docker Compose (single-machine, dev/small prod)

```yaml
# docker-compose.gateway.yml
services:
  ats-gateway:
    build: ./ats-gateway
    ports:
      - "8050:8050"
    environment:
      - DATABASE_URL=postgres://ats:secret@gateway-db:5432/ats_gateway
      - REDIS_URL=redis://gateway-redis:6379
      - ENCRYPTION_KEY=${ATS_ENCRYPTION_KEY}
      - BROWSER_POOL_SIZE=5
    depends_on:
      - gateway-db
      - gateway-redis
    volumes:
      - browser-data:/app/browser-data   # Cookie jars, screenshots

  gateway-db:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: ats_gateway
      POSTGRES_USER: ats
      POSTGRES_PASSWORD: secret
    ports:
      - "5440:5432"
    volumes:
      - gateway-pgdata:/var/lib/postgresql/data

  gateway-redis:
    image: redis:7-alpine
    ports:
      - "6390:6379"

  # Browser workers (separate for resource isolation)
  browser-worker:
    build:
      context: ./ats-gateway
      dockerfile: Dockerfile.browser
    image: mcr.microsoft.com/playwright:v1.44.0-jammy
    environment:
      - REDIS_URL=redis://gateway-redis:6379
      - MAX_CONCURRENT_SESSIONS=3
    deploy:
      replicas: 2
    shm_size: '2gb'                  # Playwright needs shared memory

volumes:
  gateway-pgdata:
  browser-data:
```

### 7.2 Port Assignment

Following the project port convention:

| Service | Port |
|---------|------|
| ATS Gateway API | 8050 |
| Gateway PostgreSQL | 5440 |
| Gateway Redis | 6390 |

### 7.3 How JobTalk Connects

```typescript
// app_api/src/services/atsGateway.client.ts
import axios from 'axios';

const gatewayClient = axios.create({
  baseURL: process.env.ATS_GATEWAY_URL || 'http://localhost:8050',
  timeout: 30000,
});

// Auto-inject tenant ID from CLS namespace
gatewayClient.interceptors.request.use((config) => {
  const tenantId = getTenantId();  // From CLS (same as prisma-tenancy)
  config.headers['X-Tenant-Id'] = tenantId;
  return config;
});

export const atsGateway = {
  // Candidates
  listCandidates: (params) => gatewayClient.get('/ats/candidates', { params }),
  getCandidate: (id) => gatewayClient.get(`/ats/candidates/${id}`),
  searchCandidates: (query) => gatewayClient.get('/ats/candidates/search', { params: query }),
  createCandidate: (data) => gatewayClient.post('/ats/candidates', data),

  // Jobs
  listJobs: (params) => gatewayClient.get('/ats/jobs', { params }),
  getJob: (id) => gatewayClient.get(`/ats/jobs/${id}`),
  searchJobs: (query) => gatewayClient.get('/ats/jobs/search', { params: query }),

  // Applications
  listApplications: (params) => gatewayClient.get('/ats/applications', { params }),
  createApplication: (data) => gatewayClient.post('/ats/applications', data),

  // ... etc for all entities

  // Passthrough for ATS-specific needs
  passthrough: (request) => gatewayClient.post('/ats/passthrough', request),

  // Connection management
  createConnection: (data) => gatewayClient.post('/ats/connections', data),
  testConnection: (id) => gatewayClient.post(`/ats/connections/${id}/test`),
  getProviders: () => gatewayClient.get('/ats/providers'),
};
```

---

## 8. Migration Path from Current JobDiva Integration

### Phase 1: Deploy Gateway + JobDiva Connector (Week 1-2)

Move existing JobDiva logic into a connector. JobTalk still works identically.

```
BEFORE:  JobTalk → jobDivaCredentials.service.ts → api.jobdiva.com
AFTER:   JobTalk → atsGateway.client.ts → Gateway → JobDivaConnector → api.jobdiva.com
```

Files to create:
```
ats-gateway/
├── src/
│   ├── server.ts                    # Express/Fastify app
│   ├── routes/
│   │   ├── candidates.ts
│   │   ├── jobs.ts
│   │   ├── applications.ts
│   │   ├── companies.ts
│   │   ├── users.ts
│   │   ├── connections.ts
│   │   ├── sync.ts
│   │   └── passthrough.ts
│   ├── connectors/
│   │   ├── interface.ts             # AtsConnector interface
│   │   ├── registry.ts
│   │   ├── jobdiva/
│   │   │   ├── connector.ts         # Implements AtsConnector
│   │   │   ├── mapper.ts            # JD response → Unified
│   │   │   └── auth.ts              # JD token management
│   │   └── ceipal/
│   │       ├── connector.ts
│   │       ├── mapper.ts
│   │       └── auth.ts
│   ├── browser/
│   │   ├── pool.ts                  # Browser session pool
│   │   ├── base-connector.ts        # BrowserConnectorBase
│   │   └── anti-detect.ts           # Fingerprint, delays
│   ├── sync/
│   │   ├── engine.ts                # Polling + webhook handler
│   │   ├── scheduler.ts             # Cron per connection
│   │   └── differ.ts                # Detect changes
│   ├── db/
│   │   ├── migrations/
│   │   └── models.ts
│   └── utils/
│       ├── encryption.ts
│       └── rate-limiter.ts
├── Dockerfile
├── Dockerfile.browser               # Playwright image
├── docker-compose.yml
└── package.json
```

### Phase 2: Rewire JobTalk Services (Week 2-3)

Replace direct JobDiva calls with gateway client calls.

| Current Service | Action |
|----------------|--------|
| `jobDivaCredentials.service.ts` | Replace with `atsGateway.createConnection()` / `testConnection()` |
| `job.service.ts` (JD calls) | Replace with `atsGateway.searchJobs()`, `getJob()` |
| `contact.service.ts` (JD calls) | Replace with `atsGateway.searchCandidates()`, `getCandidate()` |
| `jobDivaCompany.service.ts` | Replace with `atsGateway.searchCompanies()` |
| `jobDivaRecruiter.service.ts` | Replace with `atsGateway.listUsers()` |
| `jdJobsSync.service.ts` | Replace with gateway sync engine |
| `atsSubmittals.service.ts` | Replace with `atsGateway.listApplications()` |
| `jobDivaBilling.service.ts` | Use `atsGateway.passthrough()` (JD-specific) |
| `jobDivaSpread.service.ts` | Use `atsGateway.passthrough()` (JD-specific) |
| `esignRtr.service.ts` | Use `atsGateway.passthrough()` (JD-specific) |

### Phase 3: Add Ceipal Connector (Week 3-4)

Implement `CeipalConnector` using the mapping from `ceipalapi.md`.

### Phase 4: Scale Connectors

Priority order for next connectors (by US staffing market share):

| Priority | ATS | Type | Complexity |
|----------|-----|------|-----------|
| 1 | Bullhorn | API | Medium (OAuth2, REST) |
| 2 | iCIMS | Hybrid | High (partial API + browser) |
| 3 | Greenhouse | API | Low (well-documented REST) |
| 4 | Lever | API | Low (clean REST + webhooks) |
| 5 | Workday | API | High (SOAP + REST, complex auth) |
| 6 | Taleo (Oracle) | API | High (SOAP, legacy) |
| 7 | SmartRecruiters | API | Low (modern REST) |
| 8 | ADP Workforce | API | Medium (OAuth2) |
| 9 | SAP SuccessFactors | API | High (OData) |
| 10 | JazzHR | API | Low (simple REST) |
| 11-20 | Various | Browser | Medium (scraping recipes) |
| 21-90 | Long tail | Browser | Varies |

---

## 9. What NOT to Build (Use Passthrough Instead)

Some JobDiva features are provider-specific and don't belong in the common model.
Keep them accessible via passthrough:

- Billing/spread data (financial, JD-specific)
- Hotlists (JD concept, not universal)
- E-sign/RTR uploads (JD workflow)
- Job agent search (JD-specific search algo)
- Action type lists (JD metadata)

```typescript
// Example: accessing JD billing through passthrough
const billing = await atsGateway.passthrough({
  method: 'GET',
  path: '/bi/NewUpdatedBillingRecords',
  params: { fromDate: '2026-01-01', toDate: '2026-03-24' },
});
```

---

## 10. Observability

```
Metrics (Prometheus):
  - ats_requests_total{provider, entity, method, status}
  - ats_request_duration_seconds{provider, entity}
  - ats_sync_records_total{provider, entity}
  - ats_auth_refreshes_total{provider}
  - ats_browser_sessions_active{provider}
  - ats_rate_limit_hits_total{provider}

Logging:
  - Every ATS call logged with request_id, tenant_id, provider, duration
  - Browser actions logged with screenshots on failure
  - Sync runs logged with record counts

Alerting:
  - Connection status change → Slack/email
  - Sync failure → immediate alert
  - Rate limit approaching → warning
  - Browser session failures → alert after 3 retries
```

---

## 11. Security

- All credentials AES-256 encrypted at rest
- Credentials never logged, never returned in API responses
- Gateway authenticates JobTalk via internal API key (not exposed externally)
- Browser cookie jars encrypted, auto-expire after 24h
- Rate limiting per tenant per provider
- Audit log for all write operations
- No PII in logs (hash candidate emails/IDs)
