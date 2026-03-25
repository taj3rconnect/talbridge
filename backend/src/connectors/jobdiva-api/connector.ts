import axios, { type AxiosInstance } from 'axios';
import type { AtsConnector, ConnectorCapabilities, TestConnectionResult } from '../../core/connector.interface.js';
import type {
  UnifiedCandidate, UnifiedJob, UnifiedApplication, UnifiedCompany,
  UnifiedUser, UnifiedActivity, CandidateSearchParams, JobSearchParams,
  CompanySearchParams, ApplicationSearchParams, PaginatedResponse,
  PassthroughRequest, PassthroughResponse,
} from '../../core/types.js';
import { NotSupportedError, AuthenticationError, ProviderError } from '../../core/errors.js';
import { getJobDivaToken, clearJobDivaToken, getAuthHeaders, JD_API_BASE } from './auth.js';
import { mapCandidate, mapTalentSearchCandidate, mapJob, mapCompany, mapUser } from './mapper.js';

export class JobDivaApiConnector implements AtsConnector {
  readonly provider = 'jobdiva';

  readonly capabilities: ConnectorCapabilities = {
    candidates: { list: true, get: true, create: false, update: false, search: true },
    jobs: { list: true, get: true, create: false, update: true, search: true },
    applications: { list: true, get: false, create: false, update: false },
    interviews: { list: false, get: false },
    companies: { list: true, get: true, search: true },
    users: { list: true, get: true },
    offers: { list: false, get: false },
    activities: { list: true, create: true },
    departments: { list: true },
    documents: { upload_resume: false, get_resume: true },
    incremental_sync: true,
    webhooks: false,
    auth_type: 'api_key',
    rate_limit: { requests_per_minute: 60, burst: 10 },
    batch_get: true,
  };

  private async api(creds: Record<string, string>, connectionId: string): Promise<{ client: AxiosInstance; token: string }> {
    const token = await getJobDivaToken(creds, connectionId);
    const client = axios.create({
      baseURL: JD_API_BASE,
      headers: getAuthHeaders(token),
      timeout: 30000,
    });

    // Auto-retry on 401
    client.interceptors.response.use(
      (r) => r,
      async (err) => {
        if (err.response?.status === 401) {
          await clearJobDivaToken(connectionId);
          const newToken = await getJobDivaToken(creds, connectionId);
          err.config.headers.Authorization = `Bearer ${newToken}`;
          return axios(err.config);
        }
        throw err;
      },
    );

    return { client, token };
  }

  // ─── Connection Test ─────────────────────────────────────

  async testConnection(creds: Record<string, string>, connectionId: string): Promise<TestConnectionResult> {
    try {
      const { client } = await this.api(creds, connectionId);
      // Try fetching users list as a health check
      await client.get('/bi/UsersList', { params: { onlyInternalUsers: true } });
      return { success: true, message: 'Connected to JobDiva API', provider: 'jobdiva' };
    } catch (err: any) {
      return {
        success: false,
        message: err.response?.data?.message || err.message || 'Connection failed',
        provider: 'jobdiva',
      };
    }
  }

  // ─── Candidates ──────────────────────────────────────────

  async listCandidates(creds: Record<string, string>, connectionId: string, params: CandidateSearchParams): Promise<PaginatedResponse<UnifiedCandidate>> {
    // Use BI CandidatesDetail for listing (needs IDs from sync)
    // For initial listing, use quickCandidateProfileSearch or TalentSearch
    return this.searchCandidates(creds, connectionId, params);
  }

  async getCandidate(creds: Record<string, string>, connectionId: string, remoteId: string): Promise<UnifiedCandidate | null> {
    const { client } = await this.api(creds, connectionId);
    try {
      const { data } = await client.get('/bi/CandidateDetail', {
        params: { candidateId: remoteId },
      });
      const candidates = Array.isArray(data) ? data : data?.data || [data];
      if (!candidates.length) return null;
      return mapCandidate(candidates[0]);
    } catch (err: any) {
      if (err.response?.status === 404) return null;
      throw new ProviderError('jobdiva', err.message);
    }
  }

  async searchCandidates(creds: Record<string, string>, connectionId: string, params: CandidateSearchParams): Promise<PaginatedResponse<UnifiedCandidate>> {
    const { client } = await this.api(creds, connectionId);

    // Parse query for multi-skill patterns: "Java and Oracle", "Java, Oracle", "Java + Oracle"
    const parsedSkills = params.skills?.length ? params.skills : parseSkillsFromQuery(params.query);

    // Multi-term query: run parallel quickCandidateProfileSearch for each term, merge results
    if (parsedSkills.length >= 2) {
      const perTerm = Math.max(10, Math.floor((params.per_page || 50) / parsedSkills.length));
      const searches = parsedSkills.map((term) =>
        client.get('/jobdiva/quickCandidateProfileSearch', {
          params: { value: term, maxReturned: perTerm },
        }).then(({ data }) => (Array.isArray(data) ? data : []))
      );
      const allResults = await Promise.all(searches);
      // Merge and deduplicate by candidate ID
      const seen = new Set<string>();
      const merged: any[] = [];
      for (const results of allResults) {
        for (const item of results) {
          const id = String(item.id || item.ID || item.CANDIDATEID);
          if (!seen.has(id)) {
            seen.add(id);
            merged.push(item);
          }
        }
      }
      const candidates = merged.map(mapCandidate);
      return {
        data: candidates,
        pagination: { page: 1, per_page: candidates.length, has_next: false },
        meta: { provider: 'jobdiva', warnings: [`Searched ${parsedSkills.length} terms: ${parsedSkills.join(', ')}`] },
      };
    }

    // Single-term query → use quickCandidateProfileSearch (fast, name/email/title search)
    if (params.query) {
      const { data } = await client.get('/jobdiva/quickCandidateProfileSearch', {
        params: { value: params.query, maxReturned: params.per_page || 20 },
      });
      const candidates = (Array.isArray(data) ? data : []).map(mapCandidate);
      return {
        data: candidates,
        pagination: { page: 1, per_page: params.per_page || 20, has_next: false },
        meta: { provider: 'jobdiva' },
      };
    }

    // Fallback: TalentSearch for skills-based search (requires resume indexing)
    const searchBody: any = {
      resumeCount: String(params.per_page || 50),
    };

    if (params.skills?.length) {
      searchBody.advancedSkills = params.skills.map((skill) => ({
        keyword: skill,
        operation: 'AND',
      }));
    }

    if (params.location) {
      searchBody.states = [params.location];
    }

    if (params.title) {
      searchBody.titles = [params.title];
    }

    try {
      const { data } = await client.post('/jobdiva/TalentSearch', searchBody, { timeout: 600000 });
      const results = Array.isArray(data) ? data : [];
      const candidates = results.map(mapTalentSearchCandidate);

      return {
        data: candidates,
        pagination: {
          page: params.page || 1,
          per_page: params.per_page || 50,
          total: candidates.length,
          has_next: false,
        },
        meta: { provider: 'jobdiva', warnings: ['TalentSearch may not return email; use getCandidate for full details'] },
      };
    } catch (err: any) {
      throw new ProviderError('jobdiva', `TalentSearch failed: ${err.message}`);
    }
  }

  // ─── Jobs ────────────────────────────────────────────────

  async listJobs(creds: Record<string, string>, connectionId: string, params: JobSearchParams): Promise<PaginatedResponse<UnifiedJob>> {
    const { client } = await this.api(creds, connectionId);

    // If modified_after is provided, use incremental sync endpoint
    if (params.modified_after) {
      const { data } = await client.get('/bi/NewUpdatedJobRecords', {
        params: {
          fromDate: formatJDDate(new Date(params.modified_after)),
          toDate: formatJDDate(new Date()),
        },
      });
      const jobs = extractArray(data).map(mapJob);
      return {
        data: jobs,
        pagination: { page: 1, per_page: jobs.length, total: jobs.length, has_next: false },
        meta: { provider: 'jobdiva' },
      };
    }

    // Otherwise list open jobs
    if (params.status === 'OPEN' || !params.status) {
      const { data } = await client.get('/bi/OpenJobsList');
      const jobs = extractArray(data).map(mapJob);
      return {
        data: jobs,
        pagination: { page: 1, per_page: jobs.length, total: jobs.length, has_next: false },
        meta: { provider: 'jobdiva' },
      };
    }

    const { data } = await client.get('/jobdiva/SearchJob', {
      params: { jobStatus: params.status || 'Open', maxReturned: params.per_page || 200 },
    });
    const jobs = extractArray(data).map(mapJob);
    return {
      data: jobs,
      pagination: { page: params.page || 1, per_page: params.per_page || 200, total: jobs.length, has_next: false },
      meta: { provider: 'jobdiva' },
    };
  }

  async getJob(creds: Record<string, string>, connectionId: string, remoteId: string): Promise<UnifiedJob | null> {
    const { client } = await this.api(creds, connectionId);
    try {
      const { data } = await client.get('/bi/JobDetail', { params: { jobId: remoteId } });
      const jobs = extractArray(data);
      if (!jobs.length) return null;
      return mapJob(jobs[0]);
    } catch (err: any) {
      if (err.response?.status === 404) return null;
      throw new ProviderError('jobdiva', err.message);
    }
  }

  async searchJobs(creds: Record<string, string>, connectionId: string, params: JobSearchParams): Promise<PaginatedResponse<UnifiedJob>> {
    const { client } = await this.api(creds, connectionId);

    if (params.code) {
      // Search by job ID
      const { data } = await client.get('/jobdiva/quickJobSearch', {
        params: { value: params.code, maxReturned: 1 },
      });
      const jobs = extractArray(data).map(mapJob);
      return {
        data: jobs,
        pagination: { page: 1, per_page: 1, has_next: false },
        meta: { provider: 'jobdiva' },
      };
    }

    return this.listJobs(creds, connectionId, params);
  }

  // ─── Applications ────────────────────────────────────────

  async listApplications(creds: Record<string, string>, connectionId: string, params: ApplicationSearchParams): Promise<PaginatedResponse<UnifiedApplication>> {
    const { client } = await this.api(creds, connectionId);

    try {
      const { data } = await client.get('/bi/SubmittalInterviewHireActivitiesList', {
        params: {
          fromDate: params.modified_after ? formatJDDate(new Date(params.modified_after)) : formatJDDate(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)),
          toDate: formatJDDate(new Date()),
        },
      });
      const raw = extractArray(data);
      const applications: UnifiedApplication[] = raw.map((item: any) => ({
        remote_id: String(item.ID || item.SUBMITTALID || Math.random()),
        provider: 'jobdiva',
        candidate_id: String(item.CANDIDATEID || ''),
        job_id: String(item.JOBID || ''),
        status: item.STATUS || item.SUBMITTALSTATUS || 'UNKNOWN',
        stage: item.CURRENTSTAGE || null,
        applied_at: item.SUBMITTALDATE || null,
        remote_data: item,
      }));

      return {
        data: applications,
        pagination: { page: 1, per_page: applications.length, has_next: false },
        meta: { provider: 'jobdiva' },
      };
    } catch (err: any) {
      throw new ProviderError('jobdiva', `Applications fetch failed: ${err.message}`);
    }
  }

  async getApplication(creds: Record<string, string>, connectionId: string, remoteId: string): Promise<UnifiedApplication | null> {
    throw new NotSupportedError('jobdiva', 'getApplication');
  }

  // ─── Companies ───────────────────────────────────────────

  async listCompanies(creds: Record<string, string>, connectionId: string, params: CompanySearchParams): Promise<PaginatedResponse<UnifiedCompany>> {
    return this.searchCompanies(creds, connectionId, params);
  }

  async getCompany(creds: Record<string, string>, connectionId: string, remoteId: string): Promise<UnifiedCompany | null> {
    const { client } = await this.api(creds, connectionId);
    try {
      const { data } = await client.get('/bi/CompanyDetail', { params: { companyId: remoteId } });
      const companies = extractArray(data);
      if (!companies.length) return null;
      return mapCompany(companies[0]);
    } catch (err: any) {
      if (err.response?.status === 404) return null;
      throw new ProviderError('jobdiva', err.message);
    }
  }

  async searchCompanies(creds: Record<string, string>, connectionId: string, params: CompanySearchParams): Promise<PaginatedResponse<UnifiedCompany>> {
    const { client } = await this.api(creds, connectionId);
    const searchParams: any = {
      maxReturned: params.per_page || 200,
      offset: ((params.page || 1) - 1) * (params.per_page || 200),
    };
    if (params.name || params.query) searchParams.company = params.name || params.query;

    const { data } = await client.post('/jobdiva/searchCompany', searchParams);
    const companies = extractArray(data).map(mapCompany);

    return {
      data: companies,
      pagination: {
        page: params.page || 1,
        per_page: params.per_page || 200,
        total: companies.length,
        has_next: companies.length === (params.per_page || 200),
      },
      meta: { provider: 'jobdiva' },
    };
  }

  // ─── Users ───────────────────────────────────────────────

  async listUsers(creds: Record<string, string>, connectionId: string, params: any): Promise<PaginatedResponse<UnifiedUser>> {
    const { client } = await this.api(creds, connectionId);
    const { data } = await client.get('/bi/UsersList', {
      params: { onlyInternalUsers: params?.internal_only ?? true },
    });
    const users = extractArray(data).map(mapUser);

    return {
      data: users,
      pagination: { page: 1, per_page: users.length, total: users.length, has_next: false },
      meta: { provider: 'jobdiva' },
    };
  }

  async getUser(creds: Record<string, string>, connectionId: string, remoteId: string): Promise<UnifiedUser | null> {
    const { client } = await this.api(creds, connectionId);
    try {
      const { data } = await client.get('/bi/UserDetail', { params: { userId: remoteId } });
      const users = extractArray(data);
      if (!users.length) return null;
      return mapUser(users[0]);
    } catch (err: any) {
      if (err.response?.status === 404) return null;
      throw new ProviderError('jobdiva', err.message);
    }
  }

  // ─── Activities ──────────────────────────────────────────

  async listActivities(creds: Record<string, string>, connectionId: string, params: any): Promise<PaginatedResponse<UnifiedActivity>> {
    const { client } = await this.api(creds, connectionId);
    const { data } = await client.get('/bi/ActionTypeList');
    const actions = extractArray(data).map((item: any) => ({
      remote_id: String(item.ID || item.ACTIONID || ''),
      provider: 'jobdiva' as const,
      type: item.TYPE || item.ACTIONTYPE || 'NOTE',
      subject: item.DESCRIPTION || item.NAME || null,
      body: null,
      remote_data: item,
    }));

    return {
      data: actions,
      pagination: { page: 1, per_page: actions.length, has_next: false },
      meta: { provider: 'jobdiva' },
    };
  }

  async createActivity(creds: Record<string, string>, connectionId: string, activity: Partial<UnifiedActivity>): Promise<UnifiedActivity> {
    const { client } = await this.api(creds, connectionId);

    const { data } = await client.post('/jobdiva/createCandidateNote', {
      candidateid: activity.candidate_id,
      note: activity.body || activity.subject || '',
      action: activity.type || 'NOTE',
    });

    return {
      remote_id: String(data || ''),
      provider: 'jobdiva',
      type: activity.type || 'NOTE',
      subject: activity.subject || null,
      body: activity.body || null,
      candidate_id: activity.candidate_id || null,
      created_at: new Date().toISOString(),
    };
  }

  // ─── Passthrough ─────────────────────────────────────────

  async passthrough(creds: Record<string, string>, connectionId: string, request: PassthroughRequest): Promise<PassthroughResponse> {
    const { client } = await this.api(creds, connectionId);

    try {
      const response = await client.request({
        method: request.method,
        url: request.path,
        params: request.params,
        data: request.body,
        headers: request.headers,
      });

      return {
        status: response.status,
        headers: response.headers as Record<string, string>,
        body: response.data,
      };
    } catch (err: any) {
      return {
        status: err.response?.status || 500,
        headers: err.response?.headers || {},
        body: err.response?.data || { error: err.message },
      };
    }
  }
}

// ─── Helpers ─────────────────────────────────────────────

function extractArray(data: any): any[] {
  if (Array.isArray(data)) return data;
  if (data?.data && Array.isArray(data.data)) return data.data;
  if (data && typeof data === 'object') return [data];
  return [];
}

/**
 * Detect multi-skill queries like "Java and Oracle", "Java, Oracle, Python", "Java + Oracle"
 * Returns an array of skills if detected, empty array if it's a simple single-term query.
 */
function parseSkillsFromQuery(query?: string): string[] {
  if (!query) return [];
  const q = query.trim();

  // Split on " and ", ",", " + ", " & " (case-insensitive)
  const parts = q.split(/\s+and\s+|\s*,\s*|\s*\+\s*|\s*&\s*/i)
    .map(s => s.trim())
    .filter(Boolean);

  // Only treat as skills if there are multiple parts
  return parts.length >= 2 ? parts : [];
}

function formatJDDate(date: Date): string {
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const yyyy = date.getFullYear();
  const HH = String(date.getHours()).padStart(2, '0');
  const MM = String(date.getMinutes()).padStart(2, '0');
  const SS = String(date.getSeconds()).padStart(2, '0');
  return `${mm}/${dd}/${yyyy} ${HH}:${MM}:${SS}`;
}
