# JobDiva Browser Connector Plan — Unified ATS Gateway

**Track: BROWSER** (fallback when client can't provide API credentials)
**API track:** See `unified-jobdiva-api.md`

---

## When to Use Browser Track

```
  Use API track when:
  - Client has JobDiva API credentials (clientId, username, password)
  - Client's JobDiva subscription includes API access

  Use Browser track when:
  - Client doesn't have API credentials
  - Client's JobDiva plan doesn't include API access
  - API is rate-limited and browser supplements it
  - Need to access features not in the API (reports, dashboards, custom views)
```

---

## JobDiva Web UI Overview

```
  Login URL:    https://{subdomain}.jobdiva.com/  or  https://www.jobdiva.com/
  Login page:   Standard form: username + password (no MFA typically)
  Main UI:      Single-page app with navigation tabs
  Key pages:    People, Jobs, Submissions, Companies, Reports, Admin
```

---

## Connector File Structure

```
ats-gateway/src/connectors/jobdiva-browser/
├── connector.ts           # Browser connector (implements AtsConnector)
├── browser/
│   ├── session.ts         # Login + cookie management
│   ├── candidates.ts      # Scrape candidate/people pages
│   ├── jobs.ts            # Scrape job pages
│   ├── applications.ts    # Scrape submission pages
│   ├── companies.ts       # Scrape company pages
│   ├── users.ts           # Scrape recruiter/user pages
│   ├── activities.ts      # Scrape + add notes
│   └── selectors.ts       # CSS selectors for JobDiva UI
├── mapper.ts              # Scraped data → Unified fields
└── types.ts               # Scraped data types
```

---

## 1. Authentication (Browser Login)

```typescript
interface JobDivaBrowserCredentials {
  login_url: string;          // https://www.jobdiva.com/ or custom subdomain
  username: string;           // JobDiva login email
  password: string;           // JobDiva login password
}

class JobDivaBrowserSession extends BrowserConnectorBase {
  private loginUrl: string;

  async login(creds: JobDivaBrowserCredentials): Promise<void> {
    const page = await this.browserPool.getPage();

    await page.goto(creds.login_url);
    await page.waitForSelector('#username, input[name="username"], #loginEmail');

    // Fill login form
    await this.humanLikeType(page, '#username, input[name="username"]', creds.username);
    await this.humanLikeType(page, '#password, input[name="password"]', creds.password);
    await page.click('#loginButton, button[type="submit"], .login-btn');

    // Wait for main dashboard/navigation
    await page.waitForSelector('.main-nav, .dashboard, #mainContent', { timeout: 15000 });

    // Save cookies
    const cookies = await page.context().cookies();
    await redis.set(
      `ats:browser:${this.connectionId}`,
      JSON.stringify(cookies),
      'EX', 3600  // JobDiva sessions typically last 1h+
    );
  }

  async ensureSession(): Promise<Page> {
    const cached = await redis.get(`ats:browser:${this.connectionId}`);
    if (cached) {
      const page = await this.browserPool.getPage();
      await page.context().addCookies(JSON.parse(cached));

      // Verify session alive
      await page.goto(`${this.loginUrl}/candidates`);
      const alive = await page.waitForSelector('.data-table, .candidate-list', { timeout: 5000 })
        .then(() => true).catch(() => false);
      if (alive) return page;
    }

    const creds = await this.getCredentials(this.connectionId);
    await this.login(creds);
    return this.browserPool.getPage();
  }
}
```

---

## 2. CSS Selectors (selectors.ts)

```typescript
const SELECTORS = {
  // ─── LOGIN ──────────────────────────────────
  login: {
    username: '#username, input[name="username"], #loginEmail, #email',
    password: '#password, input[name="password"], #loginPassword',
    submit: '#loginButton, button[type="submit"], .login-btn, .btn-login',
    dashboard: '.main-nav, .dashboard, #mainContent, .home-container',
  },

  // ─── CANDIDATE / PEOPLE LIST ────────────────
  candidateList: {
    url: '/candidates',
    navTab: '.nav-people, a[href*="candidates"], .tab-people',
    searchBox: '#candidateSearch, .search-input, input[placeholder*="Search"]',
    table: '.candidate-table, .data-table, table.results',
    rows: 'tbody tr, .candidate-row',
    nextPage: '.pagination .next, .pager-next, button[aria-label="Next"]',
    fields: {
      name: 'td:nth-child(1) a, .candidate-name',
      email: 'td:nth-child(2), .candidate-email',
      phone: 'td:nth-child(3), .candidate-phone',
      title: 'td:nth-child(4), .candidate-title',
      status: '.status-badge, .candidate-status',
      date: '.modified-date, td:last-child',
      link: 'td:nth-child(1) a',
    },
  },

  // ─── CANDIDATE DETAIL ──────────────────────
  candidateDetail: {
    firstName: '#firstName, [data-field="FIRSTNAME"], .field-firstname input',
    lastName: '#lastName, [data-field="LASTNAME"], .field-lastname input',
    email: '#email, [data-field="EMAIL"], .field-email input',
    homePhone: '#homePhone, [data-field="HOMEPHONE"]',
    cellPhone: '#cellPhone, [data-field="CELLPHONE"]',
    workPhone: '#workPhone, [data-field="WORKPHONE"]',
    title: '#title, [data-field="TITLE"]',
    company: '#company, [data-field="COMPANYNAME"]',
    skills: '#skills, [data-field="SKILLS"], .skills-area',
    city: '#city, [data-field="CITY"]',
    state: '#state, [data-field="STATE"]',
    country: '#country, [data-field="COUNTRY"]',
    zip: '#zip, [data-field="ZIPCODE"]',
    status: '.candidate-status, [data-field="STATUS"]',
    source: '#source, [data-field="SOURCE"]',
    resumeLink: 'a.download-resume, .resume-link, [data-action="download"]',
    notesSection: '#notes, .notes-tab, [data-section="notes"]',
  },

  // ─── JOB LIST ───────────────────────────────
  jobList: {
    url: '/jobs',
    navTab: '.nav-jobs, a[href*="jobs"], .tab-jobs',
    searchBox: '#jobSearch, .job-search-input',
    table: '.job-table, .data-table',
    rows: 'tbody tr, .job-row',
    nextPage: '.pagination .next',
    fields: {
      title: 'td:nth-child(1) a, .job-title',
      jobId: 'td:nth-child(2), .job-id',
      company: 'td:nth-child(3), .job-company',
      status: 'td:nth-child(4), .job-status',
      location: 'td:nth-child(5), .job-location',
      date: '.modified-date, td:last-child',
      link: 'td:nth-child(1) a',
    },
  },

  // ─── JOB DETAIL ─────────────────────────────
  jobDetail: {
    title: '#jobTitle, [data-field="JOBTITLE"]',
    jobId: '#jobId, [data-field="JOBID"]',
    description: '#description, [data-field="JOBDESCRIPTION"], .job-description',
    status: '.job-status, [data-field="JOBSTATUS"]',
    type: '#positionType, [data-field="POSITIONTYPE"]',
    city: '#jobCity, [data-field="CITY"]',
    state: '#jobState, [data-field="STATE"]',
    company: '#company, [data-field="COMPANYNAME"]',
    recruiter: '#recruiter, [data-field="RECRUITER"]',
    payRate: '#payRate, [data-field="PAYRATE"]',
    startDate: '#startDate, [data-field="STARTDATE"]',
    skills: '#skills, [data-field="SKILLS"]',
  },

  // ─── SUBMISSIONS ────────────────────────────
  submissionList: {
    url: '/submissions',
    table: '.submission-table, .data-table',
    rows: 'tbody tr, .submission-row',
    fields: {
      candidate: 'td:nth-child(1), .submission-candidate',
      job: 'td:nth-child(2), .submission-job',
      status: 'td:nth-child(3), .submission-status',
      date: 'td:nth-child(4), .submission-date',
      recruiter: 'td:nth-child(5), .submission-recruiter',
    },
  },

  // ─── COMPANY LIST ───────────────────────────
  companyList: {
    url: '/companies',
    searchBox: '#companySearch, .company-search-input',
    table: '.company-table, .data-table',
    rows: 'tbody tr',
    fields: {
      name: 'td:nth-child(1) a, .company-name',
      phone: 'td:nth-child(2), .company-phone',
      city: 'td:nth-child(3), .company-city',
      status: 'td:nth-child(4), .company-status',
      link: 'td:nth-child(1) a',
    },
  },

  // ─── NOTES / ACTIVITIES ─────────────────────
  activities: {
    notesTab: '#notes-tab, .tab-notes, [data-tab="notes"]',
    notesList: '.notes-list, .activity-log',
    noteItem: '.note-item, .activity-entry',
    noteBody: '.note-body, .note-text',
    noteAuthor: '.note-author, .note-user',
    noteDate: '.note-date, .note-timestamp',
    addNoteButton: 'button.add-note, .btn-add-note, [data-action="addNote"]',
    noteSubject: '#noteSubject, input[name="subject"]',
    noteTextArea: '#noteBody, textarea[name="note"], .note-textarea',
    noteAction: '#noteAction, select[name="action"]',
    saveButton: 'button.save, .btn-save, [data-action="save"]',
  },

  // ─── RECRUITER / USER LIST ──────────────────
  userList: {
    url: '/admin/users',
    table: '.user-table, .data-table',
    rows: 'tbody tr',
    fields: {
      name: 'td:nth-child(1), .user-name',
      email: 'td:nth-child(2), .user-email',
      role: 'td:nth-child(3), .user-role',
      status: 'td:nth-child(4), .user-status',
    },
  },
};
```

---

## 3. Field Mapping

### Scraped Candidate → UnifiedCandidate

```
SCRAPED FIELD              UNIFIED FIELD              TRANSFORM
─────────────              ─────────────              ─────────
(URL path ID)              remote_id                  Extract from URL
—                          provider                   'jobdiva'
firstName                  first_name                 Direct
lastName                   last_name                  Direct
email                      email_addresses[0]         { value, type: 'work' }
homePhone                  phone_numbers[0]           { value, type: 'home' }
cellPhone                  phone_numbers[1]           { value, type: 'mobile' }
workPhone                  phone_numbers[2]           { value, type: 'work' }
title                      current_title              Direct
company                    current_company            Direct
skills                     skills                     Split by comma
city                       address.city               Direct
state                      address.state              Direct
country                    address.country            Direct
zip                        address.postal_code        Direct
status                     status                     mapCandidateStatus()
source                     source                     Direct
resumeLink                 resume_urls[0]             Absolute URL
(all scraped)              remote_data                JSON
```

### Scraped Job → UnifiedJob

```
SCRAPED FIELD              UNIFIED FIELD              TRANSFORM
─────────────              ─────────────              ─────────
(URL path ID)              remote_id                  Extract from URL
—                          provider                   'jobdiva'
title                      title                      Direct
jobId                      code                       Direct
description                description                Strip HTML
status                     status                     mapJobStatus()
type                       type                       mapPositionType()
city                       locations[0].city          Direct
state                      locations[0].state         Direct
company                    company_id                 Resolve or store as name
recruiter                  recruiter_ids[0]           Resolve or store as name
payRate                    salary_max                 Parse number
startDate                  start_date                 Parse date
skills                     skills                     Split by comma
```

---

## 4. Capability Declaration

```typescript
const JOBDIVA_BROWSER_CAPABILITIES: ConnectorCapabilities = {
  candidates: { list: true, get: true, create: false, update: false, search: true  },
  jobs:       { list: true, get: true, create: false, update: false, search: true  },
  applications: { list: true, get: true, create: false, update: false },
  interviews: { list: false, get: false },
  companies:  { list: true, get: true, search: true },
  users:      { list: true, get: true },
  offers:     { list: false, get: false },
  activities: { list: true, create: true },       // Can scrape + add notes
  departments: { list: false },
  documents:  { upload_resume: false, get_resume: true },

  incremental_sync: false,
  webhooks: false,
  auth_type: 'browser_session',
  rate_limit: { requests_per_minute: 30, burst: 5 },
  batch_get: false,
};
```

### API vs Browser Comparison (JobDiva)

```
  CAPABILITY              JOBDIVA API    JOBDIVA BROWSER
  ──────────              ───────────    ───────────────
  List entities           ✅              ✅
  Get entity              ✅              ✅
  Create entity           ❌              ❌
  Update entity           ✅ (job)        ❌
  Search                  ✅ (Talent)     ✅ (UI search)
  Batch get               ✅              ❌
  File upload             ✅ (resume)     ❌
  File download           ✅ (resume)     ✅ (browser dl)
  Activities/Notes        ✅ (create)     ✅ (scrape+add)
  Incremental sync        ✅              ❌ (full scrape)
  Webhooks                ❌              ❌
  Auth complexity         LOW            MEDIUM
  Rate limits             API limits     30 req/min
  Maintenance             LOW            HIGH (selectors)
  Setup for client        Need API creds Just login creds
```

**When to use each:**
- **API track:** Client has API credentials, need real-time sync, need write operations
- **Browser track:** Client only has login credentials, read-only sufficient, fallback

---

## 5. Sync Configuration

```
ENTITY          STRATEGY                    INTERVAL    NOTES
──────          ────────                    ────────    ─────
Candidates      Full scrape, paginate       4 hours     Navigate people list
Jobs            Full scrape, paginate       4 hours     Navigate jobs list
Applications    Full scrape                 4 hours     Navigate submissions
Companies       Full scrape                 12 hours    Navigate companies
Users           Full scrape                 Daily       Navigate admin/users
Activities      On-demand per candidate     —           Scraped from detail page
```

---

## 6. Implementation Timeline

```
TASK                                              DAYS    DEPENDS ON
────                                              ────    ──────────
6.1  Browser session (login + cookies)            1.5     Browser pool
6.2  CSS selectors (inspect JobDiva UI)           1.5     Session working
6.3  candidates.ts (list + detail + search)       2       Selectors
6.4  jobs.ts (list + detail + search)             1.5     Selectors
6.5  applications.ts (list)                       1       Selectors
6.6  companies.ts (list + detail + search)        1       Selectors
6.7  activities.ts (scrape + add notes)           1       Selectors
6.8  users.ts (list)                              0.5     Selectors
6.9  mapper.ts (all entity mappings)              1       Scraping done
6.10 connector.ts (AtsConnector interface)        0.5     All modules
6.11 Integration tests (staging JD instance)      1.5     All above
                                                  ──────
                                                  13 days total
```

---

## 7. Connector Registration

```typescript
CONNECTOR_REGISTRY['jobdiva-browser'] = (connectionId, config) =>
  new JobDivaBrowserConnector(connectionId, config);
```

Provider metadata:

```json
{
  "provider": "jobdiva",
  "display_name": "JobDiva",
  "connector_type": "api",
  "tracks": {
    "api": {
      "credential_fields": [
        { "key": "client_id", "label": "Client ID", "type": "string", "required": true },
        { "key": "username", "label": "API Username", "type": "string", "required": true },
        { "key": "password", "label": "API Password", "type": "password", "required": true }
      ]
    },
    "browser": {
      "credential_fields": [
        { "key": "login_url", "label": "Login URL", "type": "string", "required": true,
          "default": "https://www.jobdiva.com/" },
        { "key": "username", "label": "Login Email", "type": "string", "required": true },
        { "key": "password", "label": "Login Password", "type": "password", "required": true }
      ]
    }
  },
  "default_track": "api",
  "capabilities": {
    "api": "JOBDIVA_API_CAPABILITIES",
    "browser": "JOBDIVA_BROWSER_CAPABILITIES"
  }
}
```

---

## 8. All Connector Docs — Updated Index

```
docs/universal-ats-architecture.md       ← Gateway architecture
docs/unifiedapi.md                       ← Overall plan + diagrams

JOBDIVA:
  docs/unified-jobdiva-api.md            ← API track (migration from direct calls)
  docs/unified-jobdiva-browser.md        ← Browser track (this file)

CEIPAL:
  docs/unified-ceipal.md                 ← API track (rename to unified-ceipal-api.md)
  (planned) unified-ceipal-browser.md    ← Browser track

BULLHORN:
  docs/unified-bullhorn.md               ← API track (rename to unified-bullhorn-api.md)
  (planned) unified-bullhorn-browser.md  ← Browser track

iCIMS:
  docs/unified-icims.md                  ← Browser track (100% browser)
  (planned) unified-icims-api.md         ← API track (when dev portal access granted)

REFERENCE:
  jobdivaapi.md                          ← JobDiva API dictionary
  ceipalapi.md                           ← Ceipal API dictionary
```
