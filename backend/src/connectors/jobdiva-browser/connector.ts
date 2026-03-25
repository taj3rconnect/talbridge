import type { AtsConnector, ConnectorCapabilities, TestConnectionResult } from '../../core/connector.interface.js';
import type {
  UnifiedCandidate, UnifiedJob, UnifiedApplication, UnifiedCompany,
  UnifiedUser, UnifiedActivity, CandidateSearchParams, JobSearchParams,
  CompanySearchParams, ApplicationSearchParams, PaginatedResponse,
  PassthroughRequest, PassthroughResponse,
} from '../../core/types.js';
import { NotSupportedError } from '../../core/errors.js';
import { JobDivaBrowserSession } from './browser/session.js';
import { scrapeCandidateList, scrapeCandidateDetail } from './browser/candidates.js';
import { scrapeJobList, scrapeJobDetail } from './browser/jobs.js';
import { scrapeCompanyList } from './browser/companies.js';
import { scrapeActivities, createNote } from './browser/activities.js';

export class JobDivaBrowserConnector implements AtsConnector {
  readonly provider = 'jobdiva';

  readonly capabilities: ConnectorCapabilities = {
    candidates: { list: true, get: true, create: false, update: false, search: true },
    jobs: { list: true, get: true, create: false, update: false, search: true },
    applications: { list: false, get: false, create: false, update: false },
    interviews: { list: false, get: false },
    companies: { list: true, get: false, search: true },
    users: { list: false, get: false },
    offers: { list: false, get: false },
    activities: { list: true, create: true },
    departments: { list: false },
    documents: { upload_resume: false, get_resume: false },
    incremental_sync: false,
    webhooks: false,
    auth_type: 'browser_session',
    rate_limit: { requests_per_minute: 30, burst: 5 },
    batch_get: false,
  };

  private getSession(creds: Record<string, string>, connectionId: string): JobDivaBrowserSession {
    return new JobDivaBrowserSession(connectionId, creds.login_url);
  }

  // ─── Connection Test ─────────────────────────────────────

  async testConnection(creds: Record<string, string>, connectionId: string): Promise<TestConnectionResult> {
    const session = this.getSession(creds, connectionId);
    try {
      const result = await session.testSession(creds);
      return { ...result, provider: 'jobdiva' };
    } finally {
      await session.cleanup();
    }
  }

  // ─── Candidates ──────────────────────────────────────────

  async listCandidates(creds: Record<string, string>, connectionId: string, params: CandidateSearchParams): Promise<PaginatedResponse<UnifiedCandidate>> {
    return this.searchCandidates(creds, connectionId, params);
  }

  async getCandidate(creds: Record<string, string>, connectionId: string, remoteId: string): Promise<UnifiedCandidate | null> {
    const session = this.getSession(creds, connectionId);
    try {
      const page = await session.ensureSession(creds);
      const baseUrl = creds.login_url || 'https://www.jobdiva.com';
      const candidate = await scrapeCandidateDetail(page, `${baseUrl}/candidates/${remoteId}`);
      return candidate;
    } finally {
      await session.cleanup();
    }
  }

  async searchCandidates(creds: Record<string, string>, connectionId: string, params: CandidateSearchParams): Promise<PaginatedResponse<UnifiedCandidate>> {
    const session = this.getSession(creds, connectionId);
    try {
      const page = await session.ensureSession(creds);
      const query = params.query || params.title || params.skills?.join(' ');
      const candidates = await scrapeCandidateList(page, query);
      return {
        data: candidates,
        pagination: { page: 1, per_page: candidates.length, total: candidates.length, has_next: false },
        meta: { provider: 'jobdiva', warnings: ['Browser scraping — results may be limited'] },
      };
    } finally {
      await session.cleanup();
    }
  }

  // ─── Jobs ────────────────────────────────────────────────

  async listJobs(creds: Record<string, string>, connectionId: string, params: JobSearchParams): Promise<PaginatedResponse<UnifiedJob>> {
    return this.searchJobs(creds, connectionId, params);
  }

  async getJob(creds: Record<string, string>, connectionId: string, remoteId: string): Promise<UnifiedJob | null> {
    const session = this.getSession(creds, connectionId);
    try {
      const page = await session.ensureSession(creds);
      const baseUrl = creds.login_url || 'https://www.jobdiva.com';
      return await scrapeJobDetail(page, `${baseUrl}/jobs/${remoteId}`);
    } finally {
      await session.cleanup();
    }
  }

  async searchJobs(creds: Record<string, string>, connectionId: string, params: JobSearchParams): Promise<PaginatedResponse<UnifiedJob>> {
    const session = this.getSession(creds, connectionId);
    try {
      const page = await session.ensureSession(creds);
      const jobs = await scrapeJobList(page, params.query || params.code);
      return {
        data: jobs,
        pagination: { page: 1, per_page: jobs.length, total: jobs.length, has_next: false },
        meta: { provider: 'jobdiva', warnings: ['Browser scraping — results may be limited'] },
      };
    } finally {
      await session.cleanup();
    }
  }

  // ─── Applications (not supported via browser) ────────────

  async listApplications(): Promise<PaginatedResponse<UnifiedApplication>> {
    throw new NotSupportedError('jobdiva-browser', 'listApplications');
  }

  async getApplication(): Promise<UnifiedApplication | null> {
    throw new NotSupportedError('jobdiva-browser', 'getApplication');
  }

  // ─── Companies ───────────────────────────────────────────

  async listCompanies(creds: Record<string, string>, connectionId: string, params: CompanySearchParams): Promise<PaginatedResponse<UnifiedCompany>> {
    return this.searchCompanies(creds, connectionId, params);
  }

  async getCompany(): Promise<UnifiedCompany | null> {
    throw new NotSupportedError('jobdiva-browser', 'getCompany');
  }

  async searchCompanies(creds: Record<string, string>, connectionId: string, params: CompanySearchParams): Promise<PaginatedResponse<UnifiedCompany>> {
    const session = this.getSession(creds, connectionId);
    try {
      const page = await session.ensureSession(creds);
      const companies = await scrapeCompanyList(page, params.query || params.name);
      return {
        data: companies,
        pagination: { page: 1, per_page: companies.length, total: companies.length, has_next: false },
        meta: { provider: 'jobdiva' },
      };
    } finally {
      await session.cleanup();
    }
  }

  // ─── Users (not supported via browser) ───────────────────

  async listUsers(): Promise<PaginatedResponse<UnifiedUser>> {
    throw new NotSupportedError('jobdiva-browser', 'listUsers');
  }

  async getUser(): Promise<UnifiedUser | null> {
    throw new NotSupportedError('jobdiva-browser', 'getUser');
  }

  // ─── Activities ──────────────────────────────────────────

  async listActivities(creds: Record<string, string>, connectionId: string, params: any): Promise<PaginatedResponse<UnifiedActivity>> {
    const session = this.getSession(creds, connectionId);
    try {
      const page = await session.ensureSession(creds);
      if (params.candidate_id) {
        const baseUrl = creds.login_url || 'https://www.jobdiva.com';
        await page.goto(`${baseUrl}/candidates/${params.candidate_id}`, { waitUntil: 'networkidle' });
      }
      const activities = await scrapeActivities(page);
      return {
        data: activities,
        pagination: { page: 1, per_page: activities.length, has_next: false },
        meta: { provider: 'jobdiva' },
      };
    } finally {
      await session.cleanup();
    }
  }

  async createActivity(creds: Record<string, string>, connectionId: string, data: Partial<UnifiedActivity>): Promise<UnifiedActivity> {
    const session = this.getSession(creds, connectionId);
    try {
      const page = await session.ensureSession(creds);
      const baseUrl = creds.login_url || 'https://www.jobdiva.com';
      await createNote(page, `${baseUrl}/candidates/${data.candidate_id}`, data.body || data.subject || '');
      return {
        provider: 'jobdiva',
        type: 'NOTE',
        body: data.body || null,
        subject: data.subject || null,
        candidate_id: data.candidate_id || null,
        created_at: new Date().toISOString(),
      };
    } finally {
      await session.cleanup();
    }
  }

  // ─── Passthrough (not supported via browser) ─────────────

  async passthrough(): Promise<PassthroughResponse> {
    throw new NotSupportedError('jobdiva-browser', 'passthrough');
  }
}
