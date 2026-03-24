# Ceipal Connector Plan — Unified ATS Gateway

**Prerequisite:** Gateway running with JobDiva connector (Phase 0-1 of `unified-JobDiva.md`).
**Goal:** Add Ceipal as the second connector. Zero changes to JobTalk — only gateway code.

---

## How It Fits

```
  JobTalk (unchanged)
      │
      │  Same unified API calls as before:
      │  GET /ats/jobs, GET /ats/candidates, etc.
      │
      ▼
  ATS Gateway (port 8050)
      │
      ├──── Connector Router
      │     │
      │     │  tenant_id=1 (Aptask)     → JobDiva connector  ← already built
      │     │  tenant_id=7 (NewClient)  → Ceipal connector   ← THIS PLAN
      │     │  tenant_id=8 (FutureClient)→ Bullhorn connector ← later
      │
      ▼
  Ceipal REST API (api.ceipal.com)
```

JobTalk never knows or cares which ATS is behind the gateway. The connector
translates unified ↔ Ceipal automatically.

---

## Ceipal Connector: File Structure

```
ats-gateway/src/connectors/ceipal/
├── connector.ts       # Implements AtsConnector interface
├── auth.ts            # Token management (1h access + 7d refresh)
├── mapper.ts          # Ceipal fields ↔ Unified fields
├── types.ts           # Ceipal API response types
└── master-data.ts     # Cache + lookup for 15 reference endpoints
```

---

## 1. Authentication

### Ceipal Auth vs JobDiva Auth

```
                  JOBDIVA                         CEIPAL
  ─────────────────────────────    ─────────────────────────────
  Credentials:                     Credentials:
    clientId                         email
    username                         password
    password                         api_key

  Token endpoint:                  Token endpoint:
    POST /apiv2/v2/login             POST /v1/createAuthtoken

  Token TTL:                       Token TTL:
    24 hours                         1 hour (access)
                                     7 days (refresh)

  Refresh:                         Refresh:
    Re-login with creds               POST /v1/refreshToken/
                                       Header: Token: Bearer {token}

  Redis key:                       Redis key:
    ats:token:{conn_id}              ats:token:{conn_id}
    TTL: 86400                       TTL: 3300 (55 min, refresh at 50min)
                                     ats:refresh:{conn_id}
                                     TTL: 604800 (7 days)
```

### auth.ts Implementation

```typescript
// ats-gateway/src/connectors/ceipal/auth.ts

interface CeipalCredentials {
  email: string;
  password: string;
  api_key: string;
}

class CeipalAuth {
  private baseUrl: string;  // https://api.ceipal.com or https://apistg.ceipal.com

  async authenticate(creds: CeipalCredentials): Promise<AuthResult> {
    const response = await axios.post(`${this.baseUrl}/v1/createAuthtoken`, {
      email: creds.email,
      password: creds.password,
      api_key: creds.api_key,
    });

    return {
      access_token: response.data.access_token,
      refresh_token: response.data.refresh_token,
      expires_in: 3600,  // 1 hour
    };
  }

  async refreshToken(expiredToken: string): Promise<AuthResult> {
    const response = await axios.post(`${this.baseUrl}/v1/refreshToken/`, null, {
      headers: {
        'Content-Type': 'application/json',
        'Token': `Bearer ${expiredToken}`,
      },
    });

    return {
      access_token: response.data.access_token,
      refresh_token: null,  // Refresh token unchanged
      expires_in: 3600,
    };
  }

  // Called before every API call
  async getValidToken(connectionId: string): Promise<string> {
    // 1. Check Redis for cached token
    const cached = await redis.get(`ats:token:${connectionId}`);
    if (cached) return cached;

    // 2. Try refresh token
    const refreshToken = await redis.get(`ats:refresh:${connectionId}`);
    if (refreshToken) {
      const result = await this.refreshToken(refreshToken);
      await redis.set(`ats:token:${connectionId}`, result.access_token, 'EX', 3300);
      return result.access_token;
    }

    // 3. Full re-authenticate
    const creds = await this.getCredentials(connectionId);
    const result = await this.authenticate(creds);
    await redis.set(`ats:token:${connectionId}`, result.access_token, 'EX', 3300);
    await redis.set(`ats:refresh:${connectionId}`, result.refresh_token, 'EX', 604800);
    return result.access_token;
  }
}
```

**Key difference from JobDiva connector:** Proactive refresh at 55 minutes instead of
waiting for 401. Ceipal's 1h TTL is tight — a request at 59 min could fail mid-flight.

---

## 2. Field Mapping (mapper.ts)

### 2.1 Jobs: Ceipal → Unified

```
CEIPAL FIELD               UNIFIED FIELD              TRANSFORM
──────────────             ─────────────              ─────────
id                         id (gateway UUID)          Generate UUID, store mapping
id                         remote_id                  String(id)
—                          provider                   'ceipal' (constant)
position_title             title                      Direct
job_code                   code                       Direct
requisition_description    description                Direct
public_job_desc            public_description         Direct
job_status                 status                     mapJobStatus() *
employment_type            type                       mapJobType() *
pay_rates[0].min           salary_min                 Number
pay_rates[0].max           salary_max                 Number
currency                   salary_currency            Direct
pay_rates[0].frequency     pay_frequency              mapPayFrequency() *
city                       locations[0].city           Direct
state                      locations[0].state          Lookup via getStatesList
country                    locations[0].country        Lookup via getCountries
postal_code                locations[0].postal_code    Direct
remote_opportunities       remote                     Boolean
company                    company_id                 Map to gateway company ID
business_unit_id           department_id              Map to gateway dept ID
assigned_recruiter         recruiter_ids[0]           Map to gateway user ID
primary_recruiter          hiring_manager_id          Map to gateway user ID
skills                     skills                     Split comma-separated
experience                 experience_max             Number
min_experience             experience_min             Number
work_authorization         work_authorization         Direct
number_of_positions        positions                  Number
job_start_date             start_date                 ISO 8601
closing_date               closing_date               ISO 8601
created                    created_at                 ISO 8601
modified                   modified_at                ISO 8601
industry                   (custom_fields)            Custom field
job_type                   (custom_fields)            Custom field
job_category               (custom_fields)            Custom field
tax_terms                  (custom_fields)            Custom field
apply_job                  (custom_fields)            Custom field
(full response)            remote_data                Preserve raw JSON

* Status mapping functions use master data IDs
```

### 2.2 Candidates: Ceipal → Unified

```
CEIPAL FIELD               UNIFIED FIELD              TRANSFORM
──────────────             ─────────────              ─────────
id                         remote_id                  String(id)
—                          provider                   'ceipal'
firstname                  first_name                 Direct
lastname                   last_name                  Direct
email                      email_addresses[0]         { value, type: 'work' }
email_address_1            email_addresses[1]         { value, type: 'personal' }
mobile_number              phone_numbers[0]           { value, type: 'mobile' }
home_phone_number          phone_numbers[1]           { value, type: 'home' }
work_phone_number          phone_numbers[2]           { value, type: 'work' }
job_title                  current_title              Direct
—                          current_company            NOT AVAILABLE
skills                     skills                     Split comma-separated
address                    address.street             Direct
city                       address.city               Direct
state                      address.state              Lookup
country                    address.country            Lookup
source                     source                     Map via getApplicantSources
applicant_status           status                     mapCandidateStatus() *
resume_path                resume_urls[0]             Direct (URL)
created_at                 created_at                 ISO 8601
(full response)            remote_data                Preserve raw JSON

* Status mapping requires getApplicantStatus master data lookup
```

### 2.3 Applications: Ceipal → Unified

```
CEIPAL FIELD               UNIFIED FIELD              TRANSFORM
──────────────             ─────────────              ─────────
id / submission_id         remote_id                  String
job_seeker_id              candidate_id               Map to gateway candidate ID
job_id                     job_id                     Map to gateway job ID
(submission status)        status                     mapApplicationStatus()
(submission date)          applied_at                 ISO 8601
created                    created_at                 ISO 8601
modified                   modified_at                ISO 8601
```

### 2.4 Companies: Ceipal → Unified

```
CEIPAL FIELD               UNIFIED FIELD              TRANSFORM
──────────────             ─────────────              ─────────
id / client_id             remote_id                  String
(client name)              name                       Direct
(industry)                 industry                   Direct
(website)                  website                    Direct
(phone)                    phone                      Direct
(address fields)           address                    Compose Address object
(status)                   status                     Map via getClientStatuses
(category)                 category                   Map via getClientCategories
```

### 2.5 Users: Ceipal → Unified

```
CEIPAL FIELD               UNIFIED FIELD              TRANSFORM
──────────────             ─────────────              ─────────
user_id                    remote_id                  String
(first_name)               first_name                 Direct
(last_name)                last_name                  Direct
(email)                    email                      Direct
(role)                     role                       Direct
(is_active)                is_active                  Boolean
```

### 2.6 Interviews: Ceipal → Unified

```
CEIPAL FIELD               UNIFIED FIELD              TRANSFORM
──────────────             ─────────────              ─────────
interview_id               remote_id                  String
(application ref)          application_id             Map
(status)                   status                     mapInterviewStatus()
(start datetime)           start_at                   ISO 8601
(end datetime)             end_at                     ISO 8601
(type)                     type                       Direct
```

### 2.7 Placements: Ceipal → Unified Offer

```
CEIPAL FIELD               UNIFIED FIELD              TRANSFORM
──────────────             ─────────────              ─────────
placement_id               remote_id                  String
(application ref)          application_id             Map
(status)                   status                     mapOfferStatus()
(start_date)               start_date                 ISO 8601
(salary/rate)              salary                     Number
```

---

## 3. Master Data Cache (master-data.ts)

Ceipal uses integer IDs for statuses, types, etc. Must resolve to display names.
Cache in Redis, refresh daily.

```typescript
// ats-gateway/src/connectors/ceipal/master-data.ts

const MASTER_DATA_ENDPOINTS = {
  jobTypes:          'v1/getJobTypes',
  jobCategories:     'v1/getJobCategories',
  applicantStatus:   'v1/getApplicantStatus',
  applicantSources:  'v1/getApplicantSources',
  businessUnits:     'v1/getBusinessUnits',
  countries:         'v1/getCountries',
  clientCategories:  'v1/getClientCategories',
  clientStatuses:    'v1/getClientStatuses',
  clearanceTypes:    'v1/getClearanceTypes',
  employmentTypes:   'v1/getEmploymentTypes',
  industries:        'v1/getIndustries',
  jobStatuses:       'v1/getJobStatuses',
  payFrequencyTypes: 'v1/getPayFrequencyTypes',
  statesList:        'v1/getStatesList',
  workAuthorizations:'v1/getWorkAuthorizations',
};

class CeipalMasterData {
  private cachePrefix = 'ats:ceipal:master';
  private cacheTTL = 86400; // 24 hours

  async get(type: keyof typeof MASTER_DATA_ENDPOINTS, connectionId: string): Promise<any[]> {
    const cacheKey = `${this.cachePrefix}:${connectionId}:${type}`;

    // 1. Check cache
    const cached = await redis.get(cacheKey);
    if (cached) return JSON.parse(cached);

    // 2. Fetch from Ceipal
    const token = await auth.getValidToken(connectionId);
    const { data } = await axios.get(
      `${this.baseUrl}/${MASTER_DATA_ENDPOINTS[type]}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    // 3. Cache and return
    await redis.set(cacheKey, JSON.stringify(data), 'EX', this.cacheTTL);
    return data;
  }

  // Resolve ID → display name
  async resolveJobStatus(statusId: number, connectionId: string): Promise<string> {
    const statuses = await this.get('jobStatuses', connectionId);
    const match = statuses.find(s => s.id === statusId);
    return match?.name || `Unknown (${statusId})`;
  }

  // Map Ceipal status name → Unified status enum
  mapToUnifiedJobStatus(ceipalStatus: string): JobStatus {
    const MAP: Record<string, JobStatus> = {
      'Open':      'OPEN',
      'Closed':    'CLOSED',
      'Draft':     'DRAFT',
      'On Hold':   'ON_HOLD',
      'Cancelled': 'CANCELLED',
      'Filled':    'CLOSED',
    };
    return MAP[ceipalStatus] || 'OPEN';
  }

  // Refresh all master data (called by daily cron)
  async refreshAll(connectionId: string): Promise<void> {
    for (const type of Object.keys(MASTER_DATA_ENDPOINTS)) {
      await redis.del(`${this.cachePrefix}:${connectionId}:${type}`);
      await this.get(type as any, connectionId);
    }
  }
}
```

**Why this matters:** JobDiva returns human-readable strings (`"Open"`, `"Full Time"`).
Ceipal returns integer IDs (`job_status: 3`). The mapper needs master data to translate.

---

## 4. Connector Implementation (connector.ts)

### 4.1 Capability Declaration

```typescript
const CEIPAL_CAPABILITIES: ConnectorCapabilities = {
  candidates: { list: true, get: true, create: true,  update: false, search: false },
  jobs:       { list: true, get: true, create: false, update: false, search: true  },
  applications: { list: true, get: true, create: false, update: false },
  interviews: { list: true, get: true },
  companies:  { list: true, get: true, search: false },
  users:      { list: true, get: true },
  offers:     { list: true, get: true },                // Placements → Offers
  activities: { list: false, create: false },            // NOT AVAILABLE
  departments: { list: true },                           // Business units
  documents:  { upload_resume: false, get_resume: false },// NOT AVAILABLE

  incremental_sync: true,           // modifiedAfter/modifiedBefore supported
  webhooks: false,                   // Ceipal v1 has no webhooks
  auth_type: 'api_key',
  rate_limit: null,                  // Unknown, but 429s handled
  batch_get: false,                  // Must loop individual calls
};
```

### 4.2 Key Method Implementations

```typescript
class CeipalConnector implements AtsConnector {
  readonly provider = 'ceipal';
  readonly displayName = 'Ceipal ATS';
  readonly connectorType = 'api';
  readonly capabilities = CEIPAL_CAPABILITIES;

  private auth: CeipalAuth;
  private mapper: CeipalMapper;
  private masterData: CeipalMasterData;
  private baseUrl: string;
  private connectionId: string;

  // ─── JOBS ───────────────────────────────────────────────

  async listJobs(params: ListParams): Promise<PaginatedResult<UnifiedJob>> {
    const token = await this.auth.getValidToken(this.connectionId);

    const queryParams: Record<string, any> = {
      limit: Math.min(params.page_size || 50, 50),  // Ceipal max is 50
      sortorder: params.sort_order || 'desc',
      sortby: 'modified date',
    };

    if (params.modified_after) {
      queryParams.modifiedAfter = params.modified_after;
    }

    const { data } = await axios.get(`${this.baseUrl}/v1/getJobPostingsList`, {
      headers: { Authorization: `Bearer ${token}` },
      params: queryParams,
    });

    const jobs = await Promise.all(
      data.results.map(j => this.mapper.mapJob(j, this.connectionId))
    );

    return {
      data: jobs,
      pagination: {
        page: params.page || 1,
        page_size: queryParams.limit,
        total_count: data.count || jobs.length,
        has_next: data.next !== null,
        next_cursor: data.next ? String(params.page + 1) : null,
      },
    };
  }

  async getJob(remoteId: string): Promise<UnifiedJob> {
    const token = await this.auth.getValidToken(this.connectionId);
    const { data } = await axios.get(`${this.baseUrl}/v1/getJobPostingDetails/`, {
      headers: { Authorization: `Bearer ${token}` },
      params: { job_id: remoteId },
    });
    return this.mapper.mapJob(data, this.connectionId);
  }

  async searchJobs(query: JobSearchQuery): Promise<PaginatedResult<UnifiedJob>> {
    const token = await this.auth.getValidToken(this.connectionId);

    const queryParams: Record<string, any> = { limit: 50 };

    if (query.keyword) queryParams.searchkey = query.keyword;
    if (query.status) {
      // Need to resolve unified status → Ceipal status ID
      const statusId = await this.masterData.resolveUnifiedToStatusId(
        query.status, 'jobStatuses', this.connectionId
      );
      if (statusId) queryParams.job_status = statusId;
    }
    if (query.city) queryParams.city = query.city;
    if (query.recruiter_id) queryParams.assigned_recruiter = query.recruiter_id;

    const { data } = await axios.get(`${this.baseUrl}/v1/getJobPostingsList`, {
      headers: { Authorization: `Bearer ${token}` },
      params: queryParams,
    });

    const jobs = await Promise.all(
      data.results.map(j => this.mapper.mapJob(j, this.connectionId))
    );

    return { data: jobs, pagination: { /* ... */ } };
  }

  // ─── CANDIDATES ─────────────────────────────────────────

  async listCandidates(params: ListParams): Promise<PaginatedResult<UnifiedCandidate>> {
    const token = await this.auth.getValidToken(this.connectionId);

    const queryParams: Record<string, any> = {
      limit: Math.min(params.page_size || 50, 50),
      sortorder: params.sort_order || 'desc',
    };

    if (params.modified_after) queryParams.modifiedAfter = params.modified_after;

    const { data } = await axios.get(`${this.baseUrl}/v1/getApplicantsList`, {
      headers: { Authorization: `Bearer ${token}` },
      params: queryParams,
    });

    const candidates = data.results.map(c => this.mapper.mapCandidate(c));

    return { data: candidates, pagination: { /* ... */ } };
  }

  async getCandidate(remoteId: string): Promise<UnifiedCandidate> {
    const token = await this.auth.getValidToken(this.connectionId);
    const { data } = await axios.get(`${this.baseUrl}/v1/getApplicantDetails/`, {
      headers: { Authorization: `Bearer ${token}` },
      params: { applicant_id: remoteId },
    });
    return this.mapper.mapCandidate(data);
  }

  async createCandidate(input: CreateCandidateInput): Promise<UnifiedCandidate> {
    const token = await this.auth.getValidToken(this.connectionId);
    const ceipalPayload = this.mapper.unmapCandidate(input);  // Unified → Ceipal
    const { data } = await axios.post(`${this.baseUrl}/v1/createApplicant`, ceipalPayload, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return this.mapper.mapCandidate(data);
  }

  // ─── APPLICATIONS (SUBMISSIONS) ─────────────────────────

  async listApplications(params: ListParams): Promise<PaginatedResult<UnifiedApplication>> {
    const token = await this.auth.getValidToken(this.connectionId);
    const { data } = await axios.get(`${this.baseUrl}/v1/getSubmissionsList`, {
      headers: { Authorization: `Bearer ${token}` },
      params: {
        limit: Math.min(params.page_size || 50, 50),
        modifiedAfter: params.modified_after,
      },
    });
    const apps = data.results.map(s => this.mapper.mapApplication(s));
    return { data: apps, pagination: { /* ... */ } };
  }

  // ─── INTERVIEWS (NEW — cleaner than JobDiva) ────────────

  async listInterviews(params: ListParams): Promise<PaginatedResult<UnifiedInterview>> {
    const token = await this.auth.getValidToken(this.connectionId);
    const { data } = await axios.get(`${this.baseUrl}/v1/getInterviewsList`, {
      headers: { Authorization: `Bearer ${token}` },
      params: {
        limit: Math.min(params.page_size || 50, 50),
        modifiedAfter: params.modified_after,
      },
    });
    const interviews = data.results.map(i => this.mapper.mapInterview(i));
    return { data: interviews, pagination: { /* ... */ } };
  }

  // ─── COMPANIES ──────────────────────────────────────────

  async listCompanies(params: ListParams): Promise<PaginatedResult<UnifiedCompany>> {
    const token = await this.auth.getValidToken(this.connectionId);
    const { data } = await axios.get(`${this.baseUrl}/v1/getClientsList`, {
      headers: { Authorization: `Bearer ${token}` },
      params: {
        limit: Math.min(params.page_size || 50, 50),
        modifiedAfter: params.modified_after,
      },
    });
    const companies = data.results.map(c => this.mapper.mapCompany(c));
    return { data: companies, pagination: { /* ... */ } };
  }

  // ─── USERS ──────────────────────────────────────────────

  async listUsers(params: ListParams): Promise<PaginatedResult<UnifiedUser>> {
    const token = await this.auth.getValidToken(this.connectionId);
    const { data } = await axios.get(`${this.baseUrl}/v1/getUsers`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const users = data.results.map(u => this.mapper.mapUser(u));
    return { data: users, pagination: { /* ... */ } };
  }

  // ─── OFFERS (from Placements) ───────────────────────────

  async listOffers(params: ListParams): Promise<PaginatedResult<UnifiedOffer>> {
    const token = await this.auth.getValidToken(this.connectionId);
    const { data } = await axios.get(`${this.baseUrl}/v1/getPlacementsList`, {
      headers: { Authorization: `Bearer ${token}` },
      params: {
        limit: Math.min(params.page_size || 50, 50),
        modifiedAfter: params.modified_after,
      },
    });
    const offers = data.results.map(p => this.mapper.mapPlacementToOffer(p));
    return { data: offers, pagination: { /* ... */ } };
  }

  // ─── DEPARTMENTS (from Business Units) ──────────────────

  async listDepartments(): Promise<UnifiedDepartment[]> {
    const units = await this.masterData.get('businessUnits', this.connectionId);
    return units.map(u => this.mapper.mapBusinessUnitToDepartment(u));
  }

  // ─── NOT SUPPORTED ──────────────────────────────────────

  // These throw NotSupportedError — gateway returns 501 to JobTalk
  // with a warning in meta.warnings

  async searchCandidates(query: CandidateSearchQuery) {
    // Ceipal has no phone/email search — only list with limited filters
    // Workaround: fetch all, filter client-side (only viable for small datasets)
    if (query.email || query.phone) {
      throw new NotSupportedError('ceipal', 'searchCandidates',
        'Ceipal v1 does not support search by email or phone');
    }
    // Fall back to list with status filter
    return this.listCandidates({
      page: 1,
      page_size: 50,
      modified_after: query.modified_after,
    });
  }

  async createActivity(data: CreateActivityInput) {
    throw new NotSupportedError('ceipal', 'createActivity',
      'Ceipal v1 does not support creating notes or activities');
  }

  async uploadResume(candidateRemoteId: string, file: Buffer, filename: string) {
    throw new NotSupportedError('ceipal', 'uploadResume',
      'Ceipal v1 does not support resume upload');
  }

  async updateJob(remoteId: string, data: any) {
    throw new NotSupportedError('ceipal', 'updateJob',
      'Ceipal v1 API is read-only for jobs');
  }

  // ─── PASSTHROUGH ────────────────────────────────────────

  async passthrough(request: PassthroughRequest): Promise<PassthroughResponse> {
    const token = await this.auth.getValidToken(this.connectionId);
    const { data } = await axios({
      method: request.method,
      url: `${this.baseUrl}/${request.path}`,
      headers: { Authorization: `Bearer ${token}`, ...request.headers },
      params: request.params,
      data: request.body,
    });
    return { status: 200, data };
  }

  // ─── SYNC (INCREMENTAL) ─────────────────────────────────

  async getIncrementalChanges(
    entity: EntityType,
    cursor: string | null
  ): Promise<SyncResult> {
    const modifiedAfter = cursor || new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const methodMap: Record<EntityType, (p: ListParams) => Promise<any>> = {
      candidate: (p) => this.listCandidates(p),
      job: (p) => this.listJobs(p),
      application: (p) => this.listApplications(p),
      interview: (p) => this.listInterviews(p),
      company: (p) => this.listCompanies(p),
      user: (p) => this.listUsers(p),
      offer: (p) => this.listOffers(p),
    };

    const fetcher = methodMap[entity];
    if (!fetcher) throw new NotSupportedError('ceipal', `sync:${entity}`);

    const result = await fetcher({ modified_after: modifiedAfter, page: 1, page_size: 50 });

    return {
      records: result.data,
      new_cursor: new Date().toISOString(),
      has_more: result.pagination.has_next,
    };
  }

  // ─── CONNECTION TEST ────────────────────────────────────

  async testConnection(connection: AtsConnection): Promise<HealthCheck> {
    try {
      const token = await this.auth.getValidToken(connection.id);
      // Try a lightweight call
      await axios.get(`${this.baseUrl}/v1/getJobStatuses`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return { healthy: true, latency_ms: 0, message: 'Connected to Ceipal' };
    } catch (err) {
      return { healthy: false, latency_ms: 0, message: err.message };
    }
  }
}
```

---

## 5. Ceipal-Specific Challenges & Solutions

### 5.1 Encrypted IDs

Ceipal returns encrypted IDs (opaque strings) instead of integers.
Store as `remote_id: string` in gateway — no conversion needed.

### 5.2 No Batch Endpoints

JobDiva had `/bi/CandidatesDetail?candidateIds=1,2,3` (batch).
Ceipal requires one call per ID.

**Solution:** Gateway parallelizes with rate limiting.

```typescript
async function batchGet<T>(
  ids: string[],
  fetcher: (id: string) => Promise<T>,
  concurrency: number = 5
): Promise<T[]> {
  const results: T[] = [];
  for (let i = 0; i < ids.length; i += concurrency) {
    const batch = ids.slice(i, i + concurrency);
    const batchResults = await Promise.all(batch.map(fetcher));
    results.push(...batchResults);

    // Rate limit: wait 200ms between batches
    if (i + concurrency < ids.length) {
      await new Promise(r => setTimeout(r, 200));
    }
  }
  return results;
}
```

### 5.3 Pagination (max 50 per page)

Ceipal caps at 50 results per page. The gateway's default page_size is 50,
but JobTalk may request more.

**Solution:** Gateway auto-paginates internally when `page_size > 50`.

```typescript
async function fetchAllPages<T>(
  fetcher: (page: number, limit: number) => Promise<{ results: T[]; next: any }>,
  targetCount: number
): Promise<T[]> {
  const all: T[] = [];
  let page = 1;
  while (all.length < targetCount) {
    const { results, next } = await fetcher(page, 50);
    all.push(...results);
    if (!next) break;
    page++;
  }
  return all.slice(0, targetCount);
}
```

### 5.4 Status ID Resolution

Ceipal returns `job_status: 5` instead of `"Open"`. Must call master data
endpoints to resolve.

**Solution:** Master data cache (section 3 above). First call per connection
loads all 15 reference tables. Cached 24h. Status mapping becomes a local
lookup, not an API call.

### 5.5 No Activity/Notes Endpoint

JobTalk's campaign workflow creates candidate notes after calls.
Ceipal v1 has no notes endpoint.

**Solution (gateway level):**

```typescript
// Gateway stores activities locally when provider doesn't support them
async createActivity(data: CreateActivityInput) {
  if (this.capabilities.activities.create) {
    return this.connector.createActivity(data);
  }

  // Fallback: store in gateway DB
  const activity = await db.insert(ats_local_activities).values({
    connection_id: this.connectionId,
    entity_type: 'activity',
    data: {
      ...data,
      provider: this.connector.provider,
      stored_locally: true,
    },
  });

  return {
    id: activity.id,
    remote_id: `local:${activity.id}`,
    provider: this.connector.provider,
    ...data,
    remote_data: { _note: 'Stored locally — provider does not support activities' },
  };
}
```

### 5.6 No Resume Upload/Text

**Solution:** `resume_path` URL from `getApplicantDetails` provides a download link.
Gateway can fetch the file content from that URL if JobTalk requests it.

```typescript
async getResume(candidateRemoteId: string): Promise<ResumeContent> {
  const candidate = await this.getCandidate(candidateRemoteId);
  const resumeUrl = candidate.resume_urls?.[0];

  if (!resumeUrl) {
    throw new NotSupportedError('ceipal', 'getResume', 'No resume URL available');
  }

  // Fetch the file from Ceipal's resume_path URL
  const token = await this.auth.getValidToken(this.connectionId);
  const { data } = await axios.get(resumeUrl, {
    headers: { Authorization: `Bearer ${token}` },
    responseType: 'arraybuffer',
  });

  return {
    content: data,
    filename: `resume_${candidateRemoteId}.pdf`,
    mime_type: 'application/pdf',
  };
}
```

---

## 6. Ceipal-Only Features (Bonus Entities)

These don't exist in the current unified model but Ceipal exposes them.
Expose via passthrough initially, add to unified model later if other
ATS providers also support them.

```
ENTITY              CEIPAL ENDPOINT              UNIFIED STATUS
──────              ───────────────              ──────────────
Leads               v1/getLeadsList              Passthrough (few ATS have this)
                    v1/getLeadsDetails

Vendors             v1/getVendorsList            Passthrough (staffing-specific)
                    v1/getVendorDetails

Talent Bench        v1/getTalentBench            Passthrough (Ceipal-specific)
                    v1/getBenchDetails

Apply w/o Register  v1/applyWithoutRegistration  → Future: unified createApplication()
```

**Access pattern:**

```typescript
// From JobTalk, accessing Ceipal leads via passthrough
const leads = await atsGateway.passthrough({
  method: 'GET',
  path: 'v1/getLeadsList',
  params: { limit: 50 },
});
```

---

## 7. Sync Configuration for Ceipal

```
ENTITY          CEIPAL FILTER PARAM        SYNC INTERVAL   NOTES
──────          ───────────────────        ─────────────   ─────
Jobs            modifiedAfter              30 min          Primary entity
Candidates      modifiedAfter              60 min          Large dataset
Applications    modifiedAfter              30 min          Tracks pipeline
Interviews      modifiedAfter              60 min          Lower volume
Companies       modifiedAfter              6 hours         Rarely changes
Users           (none — full fetch)        Daily           Small dataset
Placements      modifiedAfter              60 min          Revenue tracking
Master Data     (cache refresh)            Daily           15 endpoints
```

**Token refresh cron:** Every 50 minutes per connection (before 1h expiry).

---

## 8. Implementation Timeline

```
TASK                                              DAYS    DEPENDS ON
────                                              ────    ──────────
8.1  auth.ts — token lifecycle + refresh          1       Gateway running
8.2  master-data.ts — 15 endpoints + cache        1       auth.ts
8.3  mapper.ts — all field mappings               2       master-data.ts
8.4  connector.ts — core methods (list/get)       2       mapper.ts
8.5  connector.ts — search + incremental sync     1       connector.ts core
8.6  connector.ts — gap handlers (local store)    1       connector.ts core
8.7  Register in connectors/registry.ts           0.5     connector.ts
8.8  Integration tests (sandbox API)              1.5     All above
                                                  ────
                                                  10 days total
```

### Prerequisites

- Gateway scaffold running (Phase 0 of unified-JobDiva.md)
- JobDiva connector working (Phase 1 of unified-JobDiva.md)
- Ceipal sandbox credentials from client (`apistg.ceipal.com`)

---

## 9. Testing Plan

### 9.1 Sandbox Testing

```
Ceipal sandbox:  https://apistg.ceipal.com
Credentials:     Get from client's Ceipal admin panel

TEST CASES:
  [ ] Auth: createAuthtoken returns tokens
  [ ] Auth: refreshToken works after 55 min
  [ ] Auth: invalid creds return 400
  [ ] Jobs: getJobPostingsList returns data
  [ ] Jobs: getJobPostingDetails returns full detail
  [ ] Jobs: searchkey filter works
  [ ] Jobs: modifiedAfter filter works
  [ ] Jobs: job_status filter works
  [ ] Candidates: getApplicantsList returns data
  [ ] Candidates: getApplicantDetails returns full detail
  [ ] Candidates: createApplicant works
  [ ] Submissions: getSubmissionsList returns data
  [ ] Clients: getClientsList returns data
  [ ] Users: getUsers returns data
  [ ] Interviews: getInterviewsList returns data
  [ ] Placements: getPlacementsList returns data
  [ ] Master data: all 15 endpoints return data
  [ ] Connection test: /ats/connections/:id/test → healthy
  [ ] Rate limiting: 429 handled with retry
```

### 9.2 Unified Response Validation

For each entity, verify the gateway returns the exact same unified shape
whether the backend is JobDiva or Ceipal:

```
  [ ] UnifiedJob from Ceipal matches UnifiedJob from JobDiva (same fields, types)
  [ ] UnifiedCandidate shape matches
  [ ] UnifiedApplication shape matches
  [ ] UnifiedCompany shape matches
  [ ] UnifiedUser shape matches
  [ ] meta.provider correctly says 'ceipal'
  [ ] remote_data contains raw Ceipal response
  [ ] pagination works identically
  [ ] NotSupportedError returns proper 501 + warning
```

### 9.3 JobTalk Workflow Tests (after connecting a tenant)

```
  [ ] Settings → Integrations: Can connect Ceipal (provider picker shows it)
  [ ] Settings → Integrations: Test connection shows green
  [ ] Campaign wizard: Job search returns Ceipal jobs
  [ ] Campaign wizard: Candidate search returns Ceipal candidates
  [ ] Company sync: Creates Client records from Ceipal
  [ ] Recruiter sync: Creates users from Ceipal
  [ ] Submittal table: Shows Ceipal submissions
  [ ] Note creation: Falls back to local storage (no Ceipal notes API)
  [ ] TGPT embed: Works with Ceipal job IDs
```

---

## 10. Capability Comparison: JobDiva vs Ceipal Connectors

```
CAPABILITY                JOBDIVA CONNECTOR    CEIPAL CONNECTOR    NOTES
──────────                ─────────────────    ────────────────    ─────
Auth                      ✅ Bearer (24h)      ✅ Bearer (1h+ref)  Ceipal needs refresh
List jobs                 ✅                   ✅
Get job                   ✅                   ✅
Create job                ❌                   ❌                  Neither supports
Update job                ✅                   ❌                  JD only
Search jobs               ✅                   ✅ (searchkey)
List candidates           ✅                   ✅
Get candidate             ✅                   ✅
Create candidate          ❌                   ✅                  Ceipal only
Search candidates         ✅ (TalentSearch)    ❌ (limited)        JD much richer
List applications         ✅                   ✅
Get application           ✅                   ✅
List interviews           ❌ (bundled)         ✅ (dedicated)      Ceipal cleaner
Get interview             ❌                   ✅
List companies            ✅                   ✅
Get company               ✅                   ✅
Search companies          ✅                   ❌                  JD only
List users                ✅                   ✅
Get user                  ✅                   ✅
List offers/placements    ❌                   ✅                  Ceipal only
Create activity/note      ✅                   ❌ (local store)    JD only
Upload resume             ✅                   ❌                  JD only
Get resume text           ✅                   ❌ (URL only)       JD only
Billing data              ✅ (passthrough)     ❌                  JD only
Incremental sync          ✅ (date range)      ✅ (modifiedAfter)  Both
Webhooks                  ❌                   ❌                  Neither
Batch get                 ✅                   ❌                  JD only
Master data               ❌ (2 endpoints)     ✅ (15 endpoints)   Ceipal richer
Leads                     ❌                   ✅ (passthrough)    Ceipal only
Vendors                   ❌                   ✅ (passthrough)    Ceipal only
Talent bench              ❌                   ✅ (passthrough)    Ceipal only
```

---

## 11. Connector Registration

Add to `ats-gateway/src/connectors/registry.ts`:

```typescript
import { CeipalConnector } from './ceipal/connector';

CONNECTOR_REGISTRY['ceipal'] = (connectionId, baseUrl) =>
  new CeipalConnector(connectionId, baseUrl);
```

Add to `GET /ats/providers` response:

```json
{
  "provider": "ceipal",
  "display_name": "Ceipal ATS",
  "connector_type": "api",
  "auth_type": "api_key",
  "credential_fields": [
    { "key": "email", "label": "Admin Email", "type": "email", "required": true },
    { "key": "password", "label": "API Password", "type": "password", "required": true },
    { "key": "api_key", "label": "API Key", "type": "string", "required": true }
  ],
  "sandbox_url": "https://apistg.ceipal.com",
  "production_url": "https://api.ceipal.com",
  "capabilities": { /* CEIPAL_CAPABILITIES */ }
}
```

This metadata drives the frontend provider picker — JobTalk renders the
credential form dynamically based on `credential_fields`.
