# iCIMS Browser Connector Plan — Unified ATS Gateway

**Connector type: 100% BROWSER** — iCIMS developer portal is gated and API
access requires approval. Browser connector works immediately with login creds.

**Naming convention going forward:**
- `unified-{ats}-api.md` — API connector track
- `unified-{ats}-browser.md` — Browser connector track
- iCIMS starts as browser-only. API track added later if access is granted.

---

## Two-Track Architecture (All ATS)

```
  EVERY ATS GETS TWO CONNECTOR TRACKS:

  ┌─────────────────────────────────────────┐
  │           ATS GATEWAY                    │
  │                                          │
  │  Per-ATS connector config:               │
  │  { mode: 'api' | 'browser' | 'auto' }   │
  │                                          │
  │  ┌─────────────┐  ┌──────────────────┐  │
  │  │ API Track    │  │ Browser Track    │  │
  │  │              │  │                  │  │
  │  │ When client  │  │ When client has  │  │
  │  │ has API keys │  │ only login creds │  │
  │  │              │  │                  │  │
  │  │ unified-     │  │ unified-         │  │
  │  │ {ats}-api.md │  │ {ats}-browser.md │  │
  │  └─────────────┘  └──────────────────┘  │
  │                                          │
  │  JobDiva:    API ✅  Browser (later)     │
  │  Ceipal:     API ✅  Browser (later)     │
  │  Bullhorn:   API ✅  Browser (later)     │
  │  iCIMS:      API (gated) Browser ✅      │
  │  Future ATS: Both tracks planned         │
  └─────────────────────────────────────────┘
```

---

## iCIMS Background

- #2 enterprise ATS in North America
- ~4,000 employers, 40% of Fortune 100
- Each customer has subdomain: `{company}.icims.com`
- Developer portal gated: `developer-community.icims.com` (requires approval)
- Browser login: standard form + optional MFA (TOTP)

---

## Connector File Structure

```
ats-gateway/src/connectors/icims/
├── connector.ts           # Browser connector (implements AtsConnector)
├── browser/
│   ├── session.ts         # Login + cookie management + MFA
│   ├── candidates.ts      # Scrape candidate pages
│   ├── jobs.ts            # Scrape job pages
│   ├── applications.ts    # Scrape workflow pages
│   ├── interviews.ts      # Scrape calendar/scheduling
│   ├── companies.ts       # Scrape company pages
│   ├── users.ts           # Scrape user directory
│   ├── activities.ts      # Scrape + add notes
│   └── selectors.ts       # CSS selectors for iCIMS UI
├── mapper.ts              # Scraped data to Unified fields
└── types.ts               # Scraped data types
```

---

## 1. Authentication (Browser Login)

```typescript
// ats-gateway/src/connectors/icims/browser/session.ts

interface ICIMSCredentials {
  customer_id: string;        // Subdomain: {customer}.icims.com
  username: string;
  password: string;
  mfa_secret?: string;        // TOTP base32 secret for 2FA (optional)
}

class ICIMSBrowserSession extends BrowserConnectorBase {
  private baseUrl: string;

  constructor(customerId: string) {
    super();
    this.baseUrl = `https://${customerId}.icims.com`;
  }

  async login(creds: ICIMSCredentials): Promise<void> {
    const page = await this.browserPool.getPage();

    // Navigate to login
    await page.goto(this.baseUrl);
    await page.waitForSelector('#username');

    // Fill login form with human-like typing
    await this.humanLikeType(page, '#username', creds.username);
    await this.humanLikeType(page, '#password', creds.password);
    await page.click('#loginButton');

    // Handle MFA if present
    if (creds.mfa_secret) {
      const mfaField = await page.waitForSelector('#mfaCode', { timeout: 5000 })
        .catch(() => null);
      if (mfaField) {
        const totp = this.generateTOTP(creds.mfa_secret);
        await this.humanLikeType(page, '#mfaCode', totp);
        await page.click('#verifyButton');
      }
    }

    // Wait for dashboard to confirm login success
    await page.waitForSelector('.dashboard-container, .home-page', { timeout: 15000 });

    // Save cookies for session reuse
    const cookies = await page.context().cookies();
    await redis.set(
      `ats:browser:${this.connectionId}`,
      JSON.stringify(cookies),
      'EX', 1800  // 30 min session
    );
  }

  async ensureSession(): Promise<Page> {
    // Try to restore session from cached cookies
    const cached = await redis.get(`ats:browser:${this.connectionId}`);
    if (cached) {
      const page = await this.browserPool.getPage();
      const cookies = JSON.parse(cached);
      await page.context().addCookies(cookies);

      // Verify session is still alive
      await page.goto(`${this.baseUrl}/people`);
      const isLoggedIn = await page.waitForSelector(
        '.data-table, .candidates-table',
        { timeout: 5000 }
      ).then(() => true).catch(() => false);

      if (isLoggedIn) return page;
    }

    // Session expired — re-login
    const creds = await this.getCredentials(this.connectionId);
    await this.login(creds);
    return this.browserPool.getPage();
  }
}
```

### Auth Comparison

```
                  JOBDIVA      CEIPAL       BULLHORN     iCIMS (Browser)
  ────────────    ───────      ──────       ────────     ───────────────
  Auth type       API key      API key      OAuth2       Cookie session
  Credentials     clientId     email        client_id    customer_id
                  username     password     client_secret username
                  password     api_key      username     password
                                            password     mfa_secret (opt)
  Token TTL       24h          1h           ~10min       ~30min (session)
  Refresh         Re-login     refreshToken OAuth        Re-login
  Complexity      LOW          MEDIUM       HIGH         HIGH (MFA)
```

---

## 2. CSS Selectors (selectors.ts)

```typescript
// ats-gateway/src/connectors/icims/browser/selectors.ts

// iCIMS UI selectors — versioned, with fallback chains
// Multiple selectors per field: first match wins

const SELECTORS = {
  // ─── LOGIN ──────────────────────────────────
  login: {
    username: '#username, input[name="username"], #email',
    password: '#password, input[name="password"]',
    submit: '#loginButton, button[type="submit"]',
    mfaCode: '#mfaCode, input[name="mfa"], #otpCode',
    mfaSubmit: '#verifyButton, button.mfa-submit',
    dashboard: '.dashboard-container, .home-page, #main-content',
  },

  // ─── CANDIDATE LIST ─────────────────────────
  candidateList: {
    url: '/people',
    searchBox: 'input[data-testid="search-input"], .search-bar input, #searchPeople',
    table: '.data-table, table.candidates-table, .people-list',
    rows: 'tbody tr, .candidate-row, .list-item',
    nextPage: '.pagination .next, button[aria-label="Next"], .pager-next',
    fields: {
      name: 'td:nth-child(1) a, .candidate-name, .person-name',
      email: 'td:nth-child(2), .candidate-email, .person-email',
      phone: 'td:nth-child(3), .candidate-phone',
      status: '.badge, .status-label, .candidate-status',
      date: '.modified-date, .date-column',
      link: 'td:nth-child(1) a, .candidate-name a',
    },
  },

  // ─── CANDIDATE DETAIL ──────────────────────
  candidateDetail: {
    firstName: '#firstname, [data-field="firstname"], .field-firstname',
    lastName: '#lastname, [data-field="lastname"], .field-lastname',
    email: '#email, [data-field="email"], .field-email',
    altEmail: '#alternateEmail, [data-field="alternateEmail"]',
    phone: '#phone, [data-field="phone"], .field-phone',
    mobile: '#mobile, [data-field="mobile"], .field-mobile',
    title: '#desiredJobTitle, [data-field="desiredJobTitle"]',
    company: '#currentEmployer, [data-field="currentEmployer"]',
    skills: '#skills, [data-field="skills"], .skills-list',
    city: '#city, [data-field="city"]',
    state: '#state, [data-field="state"]',
    country: '#country, [data-field="country"]',
    zip: '#zip, [data-field="zip"]',
    status: '.status-badge, [data-field="status"]',
    source: '#source, [data-field="source"]',
    resumeLink: 'a.resume-download, [data-action="download-resume"], .resume-link a',
  },

  // ─── JOB LIST ───────────────────────────────
  jobList: {
    url: '/jobs',
    searchBox: 'input[data-testid="job-search"], .job-search input, #searchJobs',
    table: '.jobs-table, table.data-table, .jobs-list',
    rows: 'tbody tr, .job-row, .list-item',
    nextPage: '.pagination .next, .pager-next',
    fields: {
      title: 'td:nth-child(1) a, .job-title',
      code: 'td:nth-child(2), .job-code, .requisition-id',
      status: 'td:nth-child(3), .job-status',
      location: 'td:nth-child(4), .job-location',
      date: 'td:nth-child(5), .modified-date',
      link: 'td:nth-child(1) a, .job-title a',
    },
  },

  // ─── JOB DETAIL ─────────────────────────────
  jobDetail: {
    title: '#jobtitle, [data-field="title"], .job-title',
    code: '#jobNumber, [data-field="requisitionId"], .job-code',
    description: '#description, [data-field="overview"], .job-description',
    status: '.status-badge, [data-field="status"]',
    type: '#positionType, [data-field="positionType"]',
    city: '#jobCity, [data-field="city"]',
    state: '#jobState, [data-field="state"]',
    department: '#department, [data-field="department"]',
    recruiter: '#recruiter, [data-field="recruiter"]',
    hiringManager: '#hiringManager, [data-field="hiringManager"]',
    openings: '#numOpenings, [data-field="numOpenings"]',
    startDate: '#targetStartDate, [data-field="targetStartDate"]',
    closingDate: '#closingDate, [data-field="closingDate"]',
  },

  // ─── APPLICATION/WORKFLOW LIST ──────────────
  applicationList: {
    url: '/applicantworkflows',
    table: '.workflows-table, .submissions-table',
    rows: 'tbody tr, .workflow-row',
    fields: {
      candidate: 'td:nth-child(1), .candidate-name',
      job: 'td:nth-child(2), .job-title',
      status: 'td:nth-child(3), .workflow-status',
      date: 'td:nth-child(4), .submitted-date',
      link: 'td:nth-child(1) a',
    },
  },

  // ─── NOTES / ACTIVITIES ─────────────────────
  activities: {
    notesTab: '#notes-tab, [data-tab="notes"], .tab-notes',
    notesList: '.notes-list, .activity-feed, .notes-container',
    noteItem: '.note-item, .activity-item, .note-entry',
    noteBody: '.note-body, .note-content, .comment-text',
    noteAuthor: '.note-author, .activity-user',
    noteDate: '.note-date, .activity-date',
    addNoteButton: 'button.add-note, [data-action="add-note"], .btn-add-note',
    noteTextArea: 'textarea.note-body, #noteContent, textarea[name="note"]',
    saveButton: 'button.save-note, [data-action="save"], .btn-save',
  },

  // ─── INTERVIEWS (Calendar) ──────────────────
  interviews: {
    calendarView: '.interview-calendar, .scheduling-view, #interviews',
    interviewItem: '.interview-item, .calendar-event, .scheduled-interview',
    fields: {
      candidate: '.interview-candidate, .event-candidate',
      job: '.interview-job, .event-job',
      time: '.interview-time, .event-time',
      type: '.interview-type, .event-type',
      status: '.interview-status, .event-status',
      interviewers: '.interviewer-list, .event-participants',
    },
  },
};
```

---

## 3. Field Mapping (mapper.ts)

### 3.1 Scraped Candidate → UnifiedCandidate

```
SCRAPED FIELD              UNIFIED FIELD              TRANSFORM
─────────────              ─────────────              ─────────
(from URL path)            remote_id                  Extract ID from URL
—                          provider                   'icims'
firstName (detail page)    first_name                 Direct
lastName (detail page)     last_name                  Direct
email                      email_addresses[0]         { value, type: 'personal' }
altEmail                   email_addresses[1]         { value, type: 'work' }
phone                      phone_numbers[0]           { value, type: 'home' }
mobile                     phone_numbers[1]           { value, type: 'mobile' }
title                      current_title              Direct
company                    current_company            Direct
skills                     skills                     Split by comma or newline
city                       address.city               Direct
state                      address.state              Direct
country                    address.country            Direct
zip                        address.postal_code        Direct
status                     status                     mapStatus()
source                     source                     Direct
resumeLink                 resume_urls[0]             Full URL
(all scraped data)         remote_data                Preserve as JSON
```

### 3.2 Scraped Job → UnifiedJob

```
SCRAPED FIELD              UNIFIED FIELD              TRANSFORM
─────────────              ─────────────              ─────────
(from URL)                 remote_id                  Extract ID from URL
—                          provider                   'icims'
title                      title                      Direct
code                       code                       Direct
description                description                Strip HTML
status                     status                     mapJobStatus()
type                       type                       mapPositionType()
city                       locations[0].city          Direct
state                      locations[0].state         Direct
department                 department_id              Custom field
recruiter                  recruiter_ids[0]           Extract name or ID
hiringManager              hiring_manager_id          Extract name or ID
openings                   positions                  parseInt
startDate                  start_date                 Parse date
closingDate                closing_date               Parse date
```

### 3.3 Scraped Application → UnifiedApplication

```
SCRAPED FIELD              UNIFIED FIELD              TRANSFORM
─────────────              ─────────────              ─────────
(from URL)                 remote_id                  Extract ID
candidate (link)           candidate_id               Extract ID from link
job (link)                 job_id                     Extract ID from link
status                     status                     mapWorkflowStatus()
date                       applied_at                 Parse date
```

---

## 4. Capability Declaration

```typescript
const ICIMS_BROWSER_CAPABILITIES: ConnectorCapabilities = {
  candidates: { list: true, get: true, create: false, update: false, search: true  },
  jobs:       { list: true, get: true, create: false, update: false, search: true  },
  applications: { list: true, get: true, create: false, update: false },
  interviews: { list: true, get: true },
  companies:  { list: true, get: true, search: false },
  users:      { list: true, get: true },
  offers:     { list: true, get: true },
  activities: { list: true, create: true },
  departments: { list: true },
  documents:  { upload_resume: false, get_resume: true },

  incremental_sync: false,           // Browser can't filter by modifiedDate
  webhooks: false,                   // Browser mode has no webhooks
  auth_type: 'browser_session',
  rate_limit: { requests_per_minute: 30, burst: 5 },
  batch_get: false,
};
```

### Capability Comparison (All Connectors)

```
  CAPABILITY              JOBDIVA    CEIPAL    BULLHORN   iCIMS(Browser)
  ──────────              ───────    ──────    ────────   ──────────────
  List entities           ✅         ✅         ✅          ✅
  Get entity              ✅         ✅         ✅          ✅
  Create entity           ❌         ✅(cand)   ✅(all)     ❌
  Update entity           ✅(job)    ❌         ✅(all)     ❌
  Full-text search        ✅(talent) ❌         ✅(Lucene)  ✅(UI search)
  Batch get               ✅         ❌         ✅          ❌
  File upload             ✅(resume) ❌         ✅(any)     ❌
  File download           ✅(resume) ❌(URL)    ✅(base64)  ✅(browser dl)
  Activities/Notes        ✅(create) ❌         ✅(CRUD)    ✅(scrape+add)
  Interviews              ❌         ✅         ✅(appts)   ✅(calendar)
  Offers                  ❌         ✅(plcmt)  ✅(plcmt)   ✅(workflow)
  Resume parsing          ❌         ❌         ✅          ❌
  Incremental sync        ✅         ✅         ✅          ❌ (full scrape)
  Webhooks                ❌         ❌         ❌          ❌
  Connector type          API        API       API        Browser
```

---

## 5. Sync Configuration

```
ENTITY          STRATEGY                    INTERVAL    NOTES
──────          ────────                    ────────    ─────
Candidates      Full scrape, paginate       4 hours     Navigate list, scrape all pages
Jobs            Full scrape, paginate       4 hours     Navigate list, scrape all pages
Applications    Full scrape, paginate       4 hours     Scrape workflow list
Companies       Full scrape                 12 hours    Rarely changes
Users           Full scrape                 Daily       Small dataset
Interviews      Scrape calendar view        6 hours     Calendar page
Activities      On-demand per candidate     —           Scraped when candidate detail viewed

SESSION MANAGEMENT:
  - Session TTL: ~30 minutes
  - Auto re-login before each sync run
  - Max scrape duration per run: 20 minutes (avoid session expiry mid-scrape)
  - Rate: 1 page load per 2 seconds (30/min)
  - Random delays: 500-2000ms between actions
```

---

## 6. Implementation Timeline

```
TASK                                              DAYS    DEPENDS ON
────                                              ────    ──────────
6.1  Browser session (login + MFA + cookies)      2       Browser pool
6.2  CSS selectors research (inspect iCIMS UI)    1.5     Session working
6.3  candidates.ts (list + detail + search)       2       Selectors
6.4  jobs.ts (list + detail + search)             1.5     Selectors
6.5  applications.ts (list + detail)              1       Selectors
6.6  activities.ts (scrape + add notes)           1       Selectors
6.7  interviews.ts (calendar scrape)              1       Selectors
6.8  companies.ts + users.ts                      1       Selectors
6.9  mapper.ts (all entity mappings)              1.5     Scraping done
6.10 connector.ts (AtsConnector interface)        1       All modules
6.11 Selector health check + maintenance          0.5     Connector
6.12 Integration tests (staging iCIMS)            2       All above
                                                  ──────
                                                  16 days total
```

---

## 7. Selector Maintenance Strategy

```
  PROBLEM: iCIMS updates their UI. Selectors break.

  SOLUTION:

  1. FALLBACK CHAINS — Each selector has 3+ alternatives:
     '#firstname, [data-field="firstname"], .field-firstname, input[name="first"]'
     First match wins. UI changes usually keep at least one working.

  2. SELECTOR VERSIONING:
     selectors/
     ├── v2024.ts
     ├── v2025.ts
     └── v2026.ts    ← active
     Detect version: check meta tags or known UI landmarks.

  3. DAILY HEALTH CHECK:
     Automated test: login → navigate → verify table renders → screenshot
     If fails 3 consecutive times → alert admin, mark browser mode unhealthy

  4. SCREENSHOT ON FAILURE:
     Every scrape error saves a screenshot to /screenshots/icims/{timestamp}.png
     Admin can inspect to see what the UI looks like now.

  5. GRACEFUL DEGRADATION:
     If candidate list selector breaks but job list still works:
     - Mark candidates.list as unhealthy
     - Gateway returns 503 for /ats/candidates with clear error
     - Jobs/other entities continue working
```

---

## 8. Risk & Mitigation

```
RISK                                MITIGATION
────                                ──────────
iCIMS UI changes break selectors    Fallback chains, versioning, daily health check

MFA blocks browser login            TOTP secret in credentials config;
                                    fallback: manual cookie import tool

Rate limiting / bot detection       30 req/min throttle, random delays,
                                    human-like typing, viewport randomization

Session expires mid-scrape          20 min max scrape, re-login between sync entities

Large candidate datasets            Paginate with delays; cache results in gateway DB;
                                    skip detail page fetch for unchanged records

No incremental sync                 Full scrape every 4h; compare with cached data
                                    to detect changes (hash comparison)

Browser crashes                     Auto-restart, 3 retries with backoff,
                                    separate Docker container (shm_size: 2gb)

iCIMS grants API access later       Add unified-icims-api.md as second track;
                                    connector auto-switches to API mode when configured
```

---

## 9. Connector Registration

```typescript
// ats-gateway/src/connectors/registry.ts
import { ICIMSConnector } from './icims/connector';

CONNECTOR_REGISTRY['icims'] = (connectionId, config) =>
  new ICIMSConnector(connectionId, config);
```

Provider metadata:

```json
{
  "provider": "icims",
  "display_name": "iCIMS",
  "connector_type": "browser",
  "auth_type": "browser_session",
  "credential_fields": [
    { "key": "customer_id", "label": "Customer ID (subdomain)", "type": "string",
      "required": true, "placeholder": "yourcompany",
      "help": "The subdomain in yourcompany.icims.com" },
    { "key": "username", "label": "Login Username", "type": "string", "required": true },
    { "key": "password", "label": "Login Password", "type": "password", "required": true },
    { "key": "mfa_secret", "label": "MFA Secret (TOTP)", "type": "password",
      "required": false, "help": "Base32 TOTP secret for 2FA. Leave empty if not enabled." }
  ],
  "notes": "Browser-based connector. API track available when developer access is granted.",
  "capabilities": "ICIMS_BROWSER_CAPABILITIES"
}
```

---

## 10. Document Index — All Connector Plans

```
EXISTING DOCS:
  docs/universal-ats-architecture.md     ← Gateway architecture
  docs/unifiedapi.md                     ← Overall implementation plan
  docs/unified-JobDiva.md                ← JobDiva migration (API track)
  docs/unified-ceipal.md                 ← Ceipal connector (API track)
  docs/unified-bullhorn.md               ← Bullhorn connector (API track)
  docs/unified-icims.md                  ← iCIMS connector (Browser track) ← THIS

PLANNED (two-track naming):
  docs/unified-jobdiva-api.md            ← Rename from unified-JobDiva.md
  docs/unified-jobdiva-browser.md        ← New: browser fallback for JD
  docs/unified-ceipal-api.md             ← Rename from unified-ceipal.md
  docs/unified-ceipal-browser.md         ← New: browser fallback for Ceipal
  docs/unified-bullhorn-api.md           ← Rename from unified-bullhorn.md
  docs/unified-bullhorn-browser.md       ← New: browser fallback for Bullhorn
  docs/unified-icims-api.md              ← Future: when API access granted
  docs/unified-icims-browser.md          ← Rename from unified-icims.md
```
