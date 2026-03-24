# Bullhorn Connector Plan — Unified ATS Gateway

**Prerequisite:** Gateway running with JobDiva + Ceipal connectors.
**Goal:** Add Bullhorn as the third connector. Zero changes to JobTalk.

---

## Why Bullhorn Matters

Bullhorn is the #1 ATS in US staffing by market share. ~40% of staffing firms
use it. This is the highest-value connector after JobDiva.

---

## How It Fits

```
  ATS Gateway (port 8050)
      │
      ├── Connector Router
      │     │
      │     │  tenant_id=1 → JobDiva   ← done
      │     │  tenant_id=7 → Ceipal    ← done
      │     │  tenant_id=9 → Bullhorn  ← THIS PLAN
      │
      ▼
  Bullhorn REST API
  https://rest{swimlane}.bullhornstaffing.com/rest-services/{corpToken}/
```

---

## Bullhorn API Overview

### Base URLs

```
Login Info:  GET https://rest.bullhornstaffing.com/rest-services/loginInfo?username={user}
OAuth Auth:  GET https://auth.bullhornstaffing.com/oauth/authorize
OAuth Token: POST https://auth.bullhornstaffing.com/oauth/token
REST Login:  GET {restUrl}/login?access_token={token}&version=*
REST Base:   {restUrl} (returned by login — varies per data center)
```

**Key difference from JobDiva/Ceipal:** The REST base URL is dynamic —
returned by the login call. Cannot be hardcoded.

### Auth Flow (3-step)

```
  STEP 1: OAuth2 Authorization Code
  ──────────────────────────────────
  GET https://auth.bullhornstaffing.com/oauth/authorize
      ?client_id={CLIENT_ID}
      &response_type=code
      &redirect_uri={REDIRECT_URI}
      &username={USERNAME}
      &password={PASSWORD}
      &action=Login
  → Returns: authorization code

  STEP 2: Exchange for Access + Refresh Token
  ────────────────────────────────────────────
  POST https://auth.bullhornstaffing.com/oauth/token
      grant_type=authorization_code
      &code={AUTH_CODE}
      &client_id={CLIENT_ID}
      &client_secret={CLIENT_SECRET}
      &redirect_uri={REDIRECT_URI}
  → Returns: { access_token, refresh_token, expires_in }

  STEP 3: REST Login (get session token + base URL)
  ──────────────────────────────────────────────────
  GET {loginUrl}/login?access_token={ACCESS_TOKEN}&version=*
  → Returns: { BhRestToken, restUrl }

  ALL SUBSEQUENT CALLS:
  GET {restUrl}/entity/Candidate/123?BhRestToken={BH_REST_TOKEN}
```

### Entity Model

```
  Bullhorn Entity          Unified Entity          Notes
  ────────────────         ──────────────          ─────
  Candidate                Candidate               Core staffing entity
  JobOrder                 Job                     "Order" = requisition
  JobSubmission            Application             Submittal
  Placement                Offer                   Placement = hire
  ClientCorporation        Company                 Client company
  ClientContact            (Company sub-entity)    Contact at company
  CorporateUser            User                    Internal recruiter
  Note                     Activity                Activity log
  Appointment              Interview               Scheduled meetings
  Lead                     (Passthrough)           Sales lead
  Opportunity              (Passthrough)           Sales pipeline
```

### CRUD Pattern (same for all entities)

```
  CREATE:  PUT    /entity/{type}
  READ:    GET    /entity/{type}/{id}
  UPDATE:  POST   /entity/{type}/{id}
  DELETE:  DELETE  /entity/{type}/{id}
  BATCH:   GET    /entity/{type}/{id1},{id2},{id3}    ← Bullhorn supports batch!
  SEARCH:  GET    /search/{type}?query={lucene}
  QUERY:   GET    /query/{type}?where={jpql}
  FILES:   PUT    /file/{type}/{id}                   ← File upload
           GET    /file/{type}/{id}/{fileId}           ← File download
```

---

## Connector File Structure

```
ats-gateway/src/connectors/bullhorn/
├── connector.ts       # Implements AtsConnector interface
├── auth.ts            # OAuth2 + BhRestToken management (3-step)
├── mapper.ts          # Bullhorn fields ↔ Unified fields
├── types.ts           # Bullhorn entity response types
└── query-builder.ts   # JPQL / Lucene query helpers
```

---

## 1. Authentication (auth.ts)

### Comparison with Other Connectors

```
                  JOBDIVA          CEIPAL           BULLHORN
  ────────────    ────────         ──────           ────────
  Auth type       API key/pass     API key/pass     OAuth2 (code grant)
  Credentials     clientId         email            client_id
                  username         password         client_secret
                  password         api_key          username
                                                    password
                                                    redirect_uri

  Token steps     1 (login)        1 (authtoken)    3 (auth→token→login)
  Access TTL      24 hours         1 hour           10 min (session)
  Refresh         Re-login         refreshToken     OAuth refresh_token
  Session token   JWT Bearer       JWT Bearer       BhRestToken (UUID)
  Base URL        Static           Static           Dynamic (per login)

  Redis keys:
  ats:token:X     JWT (86400s)     JWT (3300s)      BhRestToken (540s)
  ats:refresh:X   —                RefreshTkn       OAuth refresh_tkn
  ats:baseurl:X   —                —                restUrl (persistent)
```

### Implementation

```typescript
// ats-gateway/src/connectors/bullhorn/auth.ts

interface BullhornCredentials {
  client_id: string;
  client_secret: string;
  username: string;
  password: string;
  redirect_uri: string;       // Usually https://localhost or callback URL
}

class BullhornAuth {
  private authUrl = 'https://auth.bullhornstaffing.com/oauth';

  async authenticate(creds: BullhornCredentials): Promise<BullhornSession> {
    // Step 1: Get auth code
    const authCode = await this.getAuthorizationCode(creds);

    // Step 2: Exchange for OAuth tokens
    const oauth = await this.exchangeCodeForTokens(authCode, creds);

    // Step 3: REST login
    const session = await this.restLogin(oauth.access_token);

    return {
      bhRestToken: session.BhRestToken,
      restUrl: session.restUrl,
      oauthAccessToken: oauth.access_token,
      oauthRefreshToken: oauth.refresh_token,
      expiresIn: oauth.expires_in,
    };
  }

  private async getAuthorizationCode(creds: BullhornCredentials): Promise<string> {
    // Bullhorn supports direct login (no browser redirect needed)
    const response = await axios.get(`${this.authUrl}/authorize`, {
      params: {
        client_id: creds.client_id,
        response_type: 'code',
        redirect_uri: creds.redirect_uri,
        username: creds.username,
        password: creds.password,
        action: 'Login',
      },
      maxRedirects: 0,
      validateStatus: (s) => s === 302,  // Expect redirect
    });

    // Auth code is in the redirect URL query param
    const redirectUrl = new URL(response.headers.location);
    return redirectUrl.searchParams.get('code');
  }

  private async exchangeCodeForTokens(
    code: string, creds: BullhornCredentials
  ): Promise<OAuthTokens> {
    const { data } = await axios.post(`${this.authUrl}/token`, null, {
      params: {
        grant_type: 'authorization_code',
        code,
        client_id: creds.client_id,
        client_secret: creds.client_secret,
        redirect_uri: creds.redirect_uri,
      },
    });
    return data;  // { access_token, refresh_token, expires_in }
  }

  private async restLogin(accessToken: string): Promise<RestLoginResult> {
    // First get the correct data center URL
    const loginUrl = await this.getLoginUrl();
    const { data } = await axios.get(`${loginUrl}/login`, {
      params: { access_token: accessToken, version: '*' },
    });
    return data;  // { BhRestToken, restUrl }
  }

  async refreshSession(connectionId: string): Promise<BullhornSession> {
    const refreshToken = await redis.get(`ats:refresh:${connectionId}`);
    if (!refreshToken) throw new Error('No refresh token available');

    // Get new OAuth access token via refresh
    const { data } = await axios.post(`${this.authUrl}/token`, null, {
      params: {
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: await this.getClientId(connectionId),
        client_secret: await this.getClientSecret(connectionId),
      },
    });

    // Re-login to get new BhRestToken
    const session = await this.restLogin(data.access_token);

    // Cache everything
    await redis.set(`ats:token:${connectionId}`, session.BhRestToken, 'EX', 540);
    await redis.set(`ats:refresh:${connectionId}`, data.refresh_token, 'EX', 604800);
    await redis.set(`ats:baseurl:${connectionId}`, session.restUrl);

    return session;
  }

  // Get valid BhRestToken (called before every API call)
  async getValidSession(connectionId: string): Promise<{ token: string; restUrl: string }> {
    const token = await redis.get(`ats:token:${connectionId}`);
    const restUrl = await redis.get(`ats:baseurl:${connectionId}`);

    if (token && restUrl) return { token, restUrl };

    // Session expired — refresh
    const session = await this.refreshSession(connectionId);
    return { token: session.bhRestToken, restUrl: session.restUrl };
  }

  // Health check via ping
  async ping(connectionId: string): Promise<{ ok: boolean; expiresAt: number }> {
    const { token, restUrl } = await this.getValidSession(connectionId);
    const { data } = await axios.get(`${restUrl}/ping`, {
      params: { BhRestToken: token },
    });
    return { ok: true, expiresAt: data.sessionExpires };
  }
}
```

**Critical difference:** Bullhorn sessions expire fast (~10 min). Must refresh
proactively. The `/ping` endpoint returns exact expiry timestamp.

---

## 2. Field Mapping (mapper.ts)

### 2.1 Candidate → UnifiedCandidate

```
BULLHORN FIELD             UNIFIED FIELD              TRANSFORM
──────────────             ─────────────              ─────────
id                         remote_id                  String(id)
—                          provider                   'bullhorn'
firstName                  first_name                 Direct
lastName                   last_name                  Direct
email                      email_addresses[0]         { value, type: 'personal' }
email2                     email_addresses[1]         { value, type: 'work' }
email3                     email_addresses[2]         { value, type: 'other' }
phone                      phone_numbers[0]           { value, type: 'home' }
phone2                     phone_numbers[1]           { value, type: 'work' }
mobile                     phone_numbers[2]           { value, type: 'mobile' }
occupation                 current_title              Direct
companyName                current_company            Direct
primarySkills              skills                     Map to-many → string[]
skillSet                   skills (alt)               Comma-separated fallback
address.city               address.city               Direct
address.state              address.state              Direct
address.countryID          address.country            Lookup country name
address.zip                address.postal_code        Direct
status                     status                     mapCandidateStatus()
source                     source                     Direct (string)
owner.id                   (meta)                     Not in unified
dateAdded                  created_at                 Timestamp → ISO 8601
dateLastModified           modified_at                Timestamp → ISO 8601
(full response)            remote_data                Preserve raw JSON
customText1-20             custom_fields              Map non-empty custom fields
```

### 2.2 JobOrder → UnifiedJob

```
BULLHORN FIELD             UNIFIED FIELD              TRANSFORM
──────────────             ─────────────              ─────────
id                         remote_id                  String(id)
—                          provider                   'bullhorn'
title                      title                      Direct
externalID                 code                       Direct (external req ID)
description                description                HTML → text
publicDescription          public_description         HTML → text
status                     status                     mapJobStatus()
employmentType             type                       mapEmploymentType()
payRate                    salary_max                 Number
salary                     salary_min                 Number
salaryUnit                 pay_frequency              mapSalaryUnit()
address.city               locations[0].city          Direct
address.state              locations[0].state         Direct
address.countryID          locations[0].country       Lookup
address.zip                locations[0].postal_code   Direct
onSite                     remote                     'Off-Site' → true
clientCorporation.id       company_id                 Map to gateway company ID
owner.id                   recruiter_ids[0]           Map to gateway user ID
assignedUsers              recruiter_ids              Map to-many
primarySkills              skills                     Map to-many → string[]
yearsRequired              experience_min             Number
educationDegree            education                  Direct
numOpenings                positions                  Number
startDate                  start_date                 Timestamp → ISO 8601
dateEnd                    end_date                   Timestamp → ISO 8601
dateAdded                  created_at                 Timestamp → ISO 8601
dateLastModified           modified_at                Timestamp → ISO 8601
clientContact.id           hiring_manager_id          Map to gateway user/contact
businessSectors            (custom_fields)            Industry equivalent
categories                 (custom_fields)            Category classification
(full response)            remote_data                Preserve raw JSON
```

### 2.3 JobSubmission → UnifiedApplication

```
BULLHORN FIELD             UNIFIED FIELD              TRANSFORM
──────────────             ─────────────              ─────────
id                         remote_id                  String(id)
—                          provider                   'bullhorn'
candidate.id               candidate_id               Map to gateway candidate ID
jobOrder.id                job_id                     Map to gateway job ID
status                     status                     mapSubmissionStatus()
dateAdded                  applied_at                 Timestamp → ISO 8601
dateLastModified           modified_at                Timestamp → ISO 8601
sendingUser.id             credited_to_id             Map to gateway user ID
source                     source                     Direct
```

### 2.4 Placement → UnifiedOffer

```
BULLHORN FIELD             UNIFIED FIELD              TRANSFORM
──────────────             ─────────────              ─────────
id                         remote_id                  String(id)
—                          provider                   'bullhorn'
candidate.id               candidate_id               Map to gateway candidate ID
jobOrder.id                job_id                     Map to gateway job ID
status                     status                     mapPlacementStatus()
dateBegin                  start_date                 Timestamp → ISO 8601
payRate                    salary                     Number
clientCorporation.id       (meta)                     Via job
dateAdded                  created_at                 Timestamp → ISO 8601
dateLastModified           modified_at                Timestamp → ISO 8601
```

### 2.5 ClientCorporation → UnifiedCompany

```
BULLHORN FIELD             UNIFIED FIELD              TRANSFORM
──────────────             ─────────────              ─────────
id                         remote_id                  String(id)
—                          provider                   'bullhorn'
name                       name                       Direct
address.city               address.city               Direct
address.state              address.state              Direct
address.countryID          address.country            Lookup
phone                      phone                      Direct
companyURL                 website                    Direct
status                     status                     Direct
businessSectorList         industry                   First sector name
dateAdded                  created_at                 Timestamp → ISO 8601
dateLastModified           modified_at                Timestamp → ISO 8601
```

### 2.6 CorporateUser → UnifiedUser

```
BULLHORN FIELD             UNIFIED FIELD              TRANSFORM
──────────────             ─────────────              ─────────
id                         remote_id                  String(id)
—                          provider                   'bullhorn'
firstName                  first_name                 Direct
lastName                   last_name                  Direct
email                      email                      Direct
occupation                 role                       Direct
enabled                    is_active                  Boolean
phone                      phone                      Direct
dateAdded                  created_at                 Timestamp → ISO 8601
dateLastModified           modified_at                Timestamp → ISO 8601
```

### 2.7 Note → UnifiedActivity

```
BULLHORN FIELD             UNIFIED FIELD              TRANSFORM
──────────────             ─────────────              ─────────
id                         remote_id                  String(id)
—                          provider                   'bullhorn'
action                     type                       mapNoteAction()
                                                      (Call, Email, Meeting → enum)
comments                   body                       HTML → text
personReference.id         candidate_id               If Candidate
jobOrder.id                job_id                     If set
commentingPerson.id        user_id                    Who made the note
dateAdded                  performed_at               Timestamp → ISO 8601
```

### 2.8 Appointment → UnifiedInterview

```
BULLHORN FIELD             UNIFIED FIELD              TRANSFORM
──────────────             ─────────────              ─────────
id                         remote_id                  String(id)
—                          provider                   'bullhorn'
subject                    (meta)                     Not in unified
type                       type                       Direct (Interview, Call, etc.)
dateBegin                  start_at                   Timestamp → ISO 8601
dateEnd                    end_at                     Timestamp → ISO 8601
candidateReference.id      candidate_id               Map
jobOrder.id                job_id                     Map
owner.id                   interviewers[0]            Map
attendees                  interviewers               Map to-many
```

---

## 3. Capability Declaration

```typescript
const BULLHORN_CAPABILITIES: ConnectorCapabilities = {
  candidates: { list: true, get: true, create: true,  update: true,  search: true  },
  jobs:       { list: true, get: true, create: true,  update: true,  search: true  },
  applications: { list: true, get: true, create: true, update: true },
  interviews: { list: true, get: true },
  companies:  { list: true, get: true, search: true },
  users:      { list: true, get: true },
  offers:     { list: true, get: true },
  activities: { list: true, create: true },            // Notes API
  departments: { list: false },                         // No direct dept entity
  documents:  { upload_resume: true, get_resume: true },// File API

  incremental_sync: true,           // query with dateLastModified
  webhooks: false,                   // No native webhooks (use polling)
  auth_type: 'oauth2',
  rate_limit: { requests_per_minute: 60, burst: 10 },  // Conservative estimate
  batch_get: true,                   // GET /entity/Type/1,2,3 supported!
};
```

**Bullhorn is the most capable connector so far:**

```
  CAPABILITY              JOBDIVA    CEIPAL    BULLHORN
  ──────────              ───────    ──────    ────────
  List entities           ✅         ✅         ✅
  Get entity              ✅         ✅         ✅
  Create entity           ❌         ✅ (cand)  ✅ (all)
  Update entity           ✅ (job)   ❌         ✅ (all)
  Search (full-text)      ✅ (talent)❌         ✅ (Lucene)
  Batch get               ✅         ❌         ✅
  File upload             ✅ (resume)❌         ✅ (any entity)
  File download           ✅ (resume)❌ (URL)   ✅ (base64/raw)
  Activities/Notes        ✅ (create)❌         ✅ (full CRUD)
  Interviews              ❌ (bundled)✅        ✅ (Appointments)
  Offers/Placements       ❌         ✅         ✅
  Resume parsing          ❌         ❌         ✅ (built-in!)
  Incremental sync        ✅         ✅         ✅
  Webhooks                ❌         ❌         ❌
  Auth complexity         LOW        MEDIUM    HIGH (OAuth2+session)
```

---

## 4. Connector Implementation (connector.ts)

### 4.1 Core Helper — Bullhorn API Client

```typescript
class BullhornClient {
  private auth: BullhornAuth;
  private connectionId: string;

  // Every request goes through here
  async request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    params?: Record<string, any>,
    body?: any,
  ): Promise<T> {
    const { token, restUrl } = await this.auth.getValidSession(this.connectionId);

    try {
      const { data } = await axios({
        method,
        url: `${restUrl}/${path}`,
        params: { BhRestToken: token, ...params },
        data: body,
        headers: { 'Content-Type': 'application/json' },
      });
      return data;
    } catch (err) {
      if (err.response?.status === 401) {
        // Session expired — refresh and retry once
        const session = await this.auth.refreshSession(this.connectionId);
        const { data } = await axios({
          method,
          url: `${session.restUrl}/${path}`,
          params: { BhRestToken: session.bhRestToken, ...params },
          data: body,
        });
        return data;
      }
      throw err;
    }
  }
}
```

### 4.2 Key Methods

```typescript
class BullhornConnector implements AtsConnector {
  readonly provider = 'bullhorn';
  readonly displayName = 'Bullhorn';
  readonly connectorType = 'api';
  readonly capabilities = BULLHORN_CAPABILITIES;

  private client: BullhornClient;
  private mapper: BullhornMapper;

  // ─── CANDIDATES ─────────────────────────────────────────

  async listCandidates(params: ListParams): Promise<PaginatedResult<UnifiedCandidate>> {
    const where = params.modified_after
      ? `dateLastModified > ${new Date(params.modified_after).getTime()}`
      : 'isDeleted = false';

    const result = await this.client.request('GET', 'query/Candidate', {
      where,
      fields: 'id,firstName,lastName,email,email2,mobile,phone,status,source,' +
              'occupation,companyName,address,dateAdded,dateLastModified,primarySkills',
      count: params.page_size || 50,
      start: ((params.page || 1) - 1) * (params.page_size || 50),
      orderBy: '-dateLastModified',
    });

    return {
      data: result.data.map(c => this.mapper.mapCandidate(c)),
      pagination: {
        page: params.page || 1,
        page_size: params.page_size || 50,
        total_count: result.total,
        has_next: result.start + result.count < result.total,
        next_cursor: null,
      },
    };
  }

  async getCandidate(remoteId: string): Promise<UnifiedCandidate> {
    const result = await this.client.request('GET', `entity/Candidate/${remoteId}`, {
      fields: 'id,firstName,lastName,email,email2,email3,mobile,phone,phone2,' +
              'status,source,occupation,companyName,address,dateAdded,' +
              'dateLastModified,primarySkills,skillSet,customText1',
    });
    return this.mapper.mapCandidate(result.data);
  }

  async searchCandidates(query: CandidateSearchQuery): Promise<PaginatedResult<UnifiedCandidate>> {
    // Bullhorn's Lucene search is very powerful
    const luceneQuery = this.buildCandidateQuery(query);
    const result = await this.client.request('GET', 'search/Candidate', {
      query: luceneQuery,
      fields: 'id,firstName,lastName,email,mobile,phone,status,occupation,' +
              'companyName,address,primarySkills',
      count: 50,
      sort: '-dateLastModified',
    });

    return {
      data: result.data.map(c => this.mapper.mapCandidate(c)),
      pagination: { /* ... */ },
    };
  }

  private buildCandidateQuery(query: CandidateSearchQuery): string {
    const parts: string[] = [];
    if (query.keyword) parts.push(query.keyword);
    if (query.email) parts.push(`email:${query.email}`);
    if (query.phone) parts.push(`phone:${query.phone} OR mobile:${query.phone}`);
    if (query.name) parts.push(`firstName:${query.name} OR lastName:${query.name}`);
    if (query.skills?.length) parts.push(`primarySkills.name:(${query.skills.join(' AND ')})`);
    if (query.location) parts.push(`address.city:${query.location}`);
    return parts.join(' AND ') || 'isDeleted:false';
  }

  async createCandidate(input: CreateCandidateInput): Promise<UnifiedCandidate> {
    const bhPayload = this.mapper.unmapCandidate(input);
    const result = await this.client.request('PUT', 'entity/Candidate', null, bhPayload);
    return this.getCandidate(String(result.changedEntityId));
  }

  async updateCandidate(remoteId: string, input: Partial<CreateCandidateInput>): Promise<UnifiedCandidate> {
    const bhPayload = this.mapper.unmapCandidate(input);
    await this.client.request('POST', `entity/Candidate/${remoteId}`, null, bhPayload);
    return this.getCandidate(remoteId);
  }

  // ─── JOBS (JobOrder) ────────────────────────────────────

  async listJobs(params: ListParams): Promise<PaginatedResult<UnifiedJob>> {
    const where = params.modified_after
      ? `dateLastModified > ${new Date(params.modified_after).getTime()}`
      : 'isDeleted = false';

    const result = await this.client.request('GET', 'query/JobOrder', {
      where,
      fields: 'id,title,externalID,description,publicDescription,status,' +
              'employmentType,payRate,salary,salaryUnit,address,' +
              'clientCorporation,owner,numOpenings,startDate,dateEnd,' +
              'dateAdded,dateLastModified,primarySkills',
      count: params.page_size || 50,
      start: ((params.page || 1) - 1) * (params.page_size || 50),
      orderBy: '-dateLastModified',
    });

    return {
      data: result.data.map(j => this.mapper.mapJob(j)),
      pagination: {
        page: params.page || 1,
        page_size: params.page_size || 50,
        total_count: result.total,
        has_next: result.start + result.count < result.total,
      },
    };
  }

  async searchJobs(query: JobSearchQuery): Promise<PaginatedResult<UnifiedJob>> {
    const luceneQuery = this.buildJobQuery(query);
    const result = await this.client.request('GET', 'search/JobOrder', {
      query: luceneQuery,
      fields: 'id,title,externalID,status,employmentType,address,' +
              'clientCorporation,dateAdded,dateLastModified',
      count: 50,
      sort: '-dateLastModified',
    });
    return { data: result.data.map(j => this.mapper.mapJob(j)), pagination: { /* ... */ } };
  }

  async updateJob(remoteId: string, input: Partial<CreateJobInput>): Promise<UnifiedJob> {
    const bhPayload = this.mapper.unmapJob(input);
    await this.client.request('POST', `entity/JobOrder/${remoteId}`, null, bhPayload);
    return this.getJob(remoteId);
  }

  // ─── APPLICATIONS (JobSubmission) ───────────────────────

  async listApplications(params: ListParams): Promise<PaginatedResult<UnifiedApplication>> {
    const where = params.modified_after
      ? `dateLastModified > ${new Date(params.modified_after).getTime()}`
      : 'isDeleted = false';

    const result = await this.client.request('GET', 'query/JobSubmission', {
      where,
      fields: 'id,candidate,jobOrder,status,source,sendingUser,' +
              'dateAdded,dateLastModified',
      count: params.page_size || 50,
      start: ((params.page || 1) - 1) * (params.page_size || 50),
      orderBy: '-dateLastModified',
    });

    return {
      data: result.data.map(s => this.mapper.mapApplication(s)),
      pagination: { /* ... */ },
    };
  }

  async createApplication(input: CreateApplicationInput): Promise<UnifiedApplication> {
    const bhPayload = {
      candidate: { id: Number(input.candidate_id) },
      jobOrder: { id: Number(input.job_id) },
      status: 'Submitted',
    };
    const result = await this.client.request('PUT', 'entity/JobSubmission', null, bhPayload);
    return this.getApplication(String(result.changedEntityId));
  }

  // ─── ACTIVITIES (Note) ──────────────────────────────────

  async listActivities(params: ListParams): Promise<PaginatedResult<UnifiedActivity>> {
    const where = params.modified_after
      ? `dateAdded > ${new Date(params.modified_after).getTime()}`
      : '1=1';

    const result = await this.client.request('GET', 'query/Note', {
      where,
      fields: 'id,action,comments,personReference,jobOrder,' +
              'commentingPerson,dateAdded',
      count: params.page_size || 50,
      orderBy: '-dateAdded',
    });

    return {
      data: result.data.map(n => this.mapper.mapNote(n)),
      pagination: { /* ... */ },
    };
  }

  async createActivity(input: CreateActivityInput): Promise<UnifiedActivity> {
    const bhPayload = {
      action: this.mapper.unmapActivityType(input.type),
      comments: input.body,
      personReference: input.candidate_id
        ? { id: Number(input.candidate_id) }
        : undefined,
      jobOrder: input.job_id ? { id: Number(input.job_id) } : undefined,
    };
    const result = await this.client.request('PUT', 'entity/Note', null, bhPayload);
    return { ...input, id: String(result.changedEntityId), remote_id: String(result.changedEntityId), provider: 'bullhorn' };
  }

  // ─── DOCUMENTS (Resume/Files) ───────────────────────────

  async uploadResume(candidateRemoteId: string, file: Buffer, filename: string): Promise<Attachment> {
    // Bullhorn file upload uses multipart form
    const formData = new FormData();
    formData.append('file', file, { filename });

    const { token, restUrl } = await this.auth.getValidSession(this.connectionId);
    const { data } = await axios.put(
      `${restUrl}/file/Candidate/${candidateRemoteId}`,
      formData,
      {
        params: {
          BhRestToken: token,
          externalID: 'resume',
          fileType: 'SAMPLE',
        },
        headers: formData.getHeaders(),
      }
    );

    return {
      id: String(data.fileId),
      filename,
      url: `file/Candidate/${candidateRemoteId}/${data.fileId}`,
      type: 'resume',
    };
  }

  async getResume(candidateRemoteId: string): Promise<ResumeContent> {
    // Get file list for candidate
    const files = await this.client.request('GET',
      `entity/Candidate/${candidateRemoteId}/fileAttachments`,
      { fields: 'id,name,type' }
    );

    const resume = files.data?.find(f => f.type === 'SAMPLE' || f.name?.match(/resume/i));
    if (!resume) throw new NotSupportedError('bullhorn', 'getResume', 'No resume found');

    // Download file content
    const { token, restUrl } = await this.auth.getValidSession(this.connectionId);
    const { data } = await axios.get(
      `${restUrl}/file/Candidate/${candidateRemoteId}/${resume.id}/raw`,
      { params: { BhRestToken: token }, responseType: 'arraybuffer' }
    );

    return { content: data, filename: resume.name, mime_type: 'application/octet-stream' };
  }

  // ─── RESUME PARSING (Bullhorn exclusive) ────────────────

  async parseResume(file: Buffer, filename: string): Promise<UnifiedCandidate> {
    const formData = new FormData();
    formData.append('file', file, { filename });

    const { token, restUrl } = await this.auth.getValidSession(this.connectionId);
    const { data } = await axios.post(
      `${restUrl}/resume/parseToCandidate`,
      formData,
      {
        params: { BhRestToken: token, format: 'text' },
        headers: formData.getHeaders(),
      }
    );

    return this.mapper.mapCandidate(data.candidate);
  }

  // ─── BATCH GET (Bullhorn exclusive) ─────────────────────

  async batchGetCandidates(remoteIds: string[]): Promise<UnifiedCandidate[]> {
    // Bullhorn supports comma-separated IDs in entity endpoint
    const idString = remoteIds.join(',');
    const result = await this.client.request('GET', `entity/Candidate/${idString}`, {
      fields: 'id,firstName,lastName,email,mobile,phone,status,occupation,' +
              'companyName,address,dateAdded,dateLastModified',
    });
    return result.data.map(c => this.mapper.mapCandidate(c));
  }

  // ─── CONNECTION TEST ────────────────────────────────────

  async testConnection(connection: AtsConnection): Promise<HealthCheck> {
    try {
      const ping = await this.auth.ping(connection.id);
      return {
        healthy: ping.ok,
        latency_ms: 0,
        message: `Connected. Session expires: ${new Date(ping.expiresAt).toISOString()}`,
      };
    } catch (err) {
      return { healthy: false, latency_ms: 0, message: err.message };
    }
  }

  // ─── PASSTHROUGH ────────────────────────────────────────

  async passthrough(request: PassthroughRequest): Promise<PassthroughResponse> {
    const result = await this.client.request(
      request.method as any,
      request.path,
      request.params,
      request.body,
    );
    return { status: 200, data: result };
  }
}
```

---

## 5. Query Builder (query-builder.ts)

Bullhorn supports two query languages. Helper to build them.

```typescript
// JPQL queries (for /query/ endpoint — structured filters)
function buildJPQL(filters: Record<string, any>): string {
  const clauses: string[] = [];

  if (filters.status) clauses.push(`status = '${filters.status}'`);
  if (filters.modified_after) {
    clauses.push(`dateLastModified > ${new Date(filters.modified_after).getTime()}`);
  }
  if (filters.owner_id) clauses.push(`owner.id = ${filters.owner_id}`);
  if (filters.not_deleted) clauses.push('isDeleted = false');

  return clauses.length ? clauses.join(' AND ') : 'isDeleted = false';
}

// Lucene queries (for /search/ endpoint — full-text search)
function buildLucene(parts: { field?: string; value: string; op?: 'AND' | 'OR' }[]): string {
  return parts
    .map(p => p.field ? `${p.field}:${p.value}` : p.value)
    .join(` ${parts[0]?.op || 'AND'} `);
}
```

---

## 6. Sync Configuration

```
ENTITY          BULLHORN QUERY FILTER                  SYNC INTERVAL
──────          ─────────────────────                  ─────────────
Candidates      dateLastModified > {cursor_timestamp}  30 min
JobOrders       dateLastModified > {cursor_timestamp}  30 min
JobSubmissions  dateLastModified > {cursor_timestamp}  15 min  (pipeline critical)
Placements      dateLastModified > {cursor_timestamp}  60 min
Companies       dateLastModified > {cursor_timestamp}  6 hours
Users           dateLastModified > {cursor_timestamp}  Daily
Notes           dateAdded > {cursor_timestamp}         60 min
Appointments    dateLastModified > {cursor_timestamp}  60 min
```

**Cursor format:** Unix timestamp in milliseconds (Bullhorn uses epoch ms).

**Session refresh during sync:** Long syncs may exceed 10 min session TTL.
Auto-refresh between pages.

---

## 7. Implementation Timeline

```
TASK                                              DAYS    DEPENDS ON
────                                              ────    ──────────
7.1  auth.ts — OAuth2 + BhRestToken flow          2       Gateway + JD connector
7.2  BullhornClient — request wrapper + retry     1       auth.ts
7.3  mapper.ts — all 8 entity mappings            2       —
7.4  query-builder.ts — JPQL + Lucene helpers     0.5     —
7.5  connector.ts — list/get for all entities     2       mapper + client
7.6  connector.ts — search (Lucene)               1       query-builder
7.7  connector.ts — create/update (CRUD)          1       connector core
7.8  connector.ts — file upload/download          1       connector core
7.9  connector.ts — resume parsing                0.5     file support
7.10 Register in registry.ts + provider metadata  0.5     connector done
7.11 Integration tests                            1.5     All above
                                                  ─────
                                                  13 days total
```

---

## 8. Testing Plan

```
AUTH:
  [ ] OAuth2 code grant flow works
  [ ] Token exchange returns access + refresh tokens
  [ ] REST login returns BhRestToken + restUrl
  [ ] Session refresh works after expiry
  [ ] /ping returns valid expiration timestamp
  [ ] Invalid credentials return clear error

CANDIDATES:
  [ ] List candidates with pagination
  [ ] Get single candidate (all fields populated)
  [ ] Search by name, email, phone, skills, location
  [ ] Create new candidate
  [ ] Update existing candidate
  [ ] Batch get (5 IDs in one call)
  [ ] Upload resume to candidate
  [ ] Download resume from candidate
  [ ] Parse resume → candidate data

JOBS:
  [ ] List jobs with date filter
  [ ] Get single job detail
  [ ] Search jobs by keyword, status, location
  [ ] Create new job order
  [ ] Update job (add skills, change status)

APPLICATIONS:
  [ ] List submissions
  [ ] Get single submission
  [ ] Create submission (submit candidate to job)
  [ ] Update submission status

COMPANIES:
  [ ] List companies
  [ ] Get company detail
  [ ] Search companies by name

USERS:
  [ ] List corporate users
  [ ] Get user detail

ACTIVITIES:
  [ ] List notes
  [ ] Create note on candidate
  [ ] Create note on job

INTERVIEWS:
  [ ] List appointments
  [ ] Get appointment detail

OFFERS/PLACEMENTS:
  [ ] List placements
  [ ] Get placement detail

SYNC:
  [ ] Incremental sync with dateLastModified cursor
  [ ] Multi-page sync (>500 records)
  [ ] Session refresh mid-sync

UNIFIED SHAPE:
  [ ] All entities match same shape as JobDiva/Ceipal connectors
  [ ] remote_data contains raw Bullhorn response
  [ ] meta.provider = 'bullhorn'
```

---

## 9. Connector Registration

```typescript
// ats-gateway/src/connectors/registry.ts
import { BullhornConnector } from './bullhorn/connector';

CONNECTOR_REGISTRY['bullhorn'] = (connectionId, config) =>
  new BullhornConnector(connectionId, config);
```

Provider metadata for frontend:

```json
{
  "provider": "bullhorn",
  "display_name": "Bullhorn",
  "connector_type": "api",
  "auth_type": "oauth2",
  "credential_fields": [
    { "key": "client_id", "label": "Client ID", "type": "string", "required": true },
    { "key": "client_secret", "label": "Client Secret", "type": "password", "required": true },
    { "key": "username", "label": "API Username", "type": "string", "required": true },
    { "key": "password", "label": "API Password", "type": "password", "required": true },
    { "key": "redirect_uri", "label": "Redirect URI", "type": "string", "required": true,
      "default": "https://localhost" }
  ],
  "documentation_url": "https://bullhorn.github.io/rest-api-docs/",
  "capabilities": { /* BULLHORN_CAPABILITIES */ }
}
```

---

## 10. Bullhorn-Specific Advantages for JobTalk

Features only Bullhorn provides (consider adding to unified model later):

| Feature | Endpoint | Value |
|---------|----------|-------|
| Resume parsing | `POST /resume/parseToCandidate` | Auto-create candidate from resume — huge for campaigns |
| Lucene search | `GET /search/{type}?query=` | Full-text search with relevance scoring |
| FastFind | `GET /find?query=` | Smart search (detects email/phone/name automatically) |
| Batch entity get | `GET /entity/Type/1,2,3` | 10x fewer API calls than Ceipal |
| Mass update | `POST /massUpdate/Type` | Bulk status changes |
| File attachments | `PUT/GET /file/Type/id` | Any entity, not just candidates |
| Entity metadata | `GET /meta/Type` | Self-documenting API |
| Entitlements | `GET /entitlements/Type` | Know what user can do before trying |
| Field selection | `?fields=a,b,c(x,y)` | Reduce payload size, faster responses |

**Resume parsing** is particularly valuable — when a tenant uploads a resume
in JobTalk's campaign wizard, the gateway can parse it through Bullhorn and
auto-fill candidate fields. Consider exposing as a unified endpoint:
`POST /ats/candidates/parse-resume`.
