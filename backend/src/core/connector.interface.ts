import type {
  UnifiedCandidate,
  UnifiedJob,
  UnifiedApplication,
  UnifiedCompany,
  UnifiedUser,
  UnifiedActivity,
  CandidateSearchParams,
  JobSearchParams,
  CompanySearchParams,
  ApplicationSearchParams,
  PaginatedResponse,
  PassthroughRequest,
  PassthroughResponse,
} from './types.js';

export interface ConnectorCapabilities {
  candidates: { list: boolean; get: boolean; create: boolean; update: boolean; search: boolean };
  jobs: { list: boolean; get: boolean; create: boolean; update: boolean; search: boolean };
  applications: { list: boolean; get: boolean; create: boolean; update: boolean };
  interviews: { list: boolean; get: boolean };
  companies: { list: boolean; get: boolean; search: boolean };
  users: { list: boolean; get: boolean };
  offers: { list: boolean; get: boolean };
  activities: { list: boolean; create: boolean };
  departments: { list: boolean };
  documents: { upload_resume: boolean; get_resume: boolean };
  incremental_sync: boolean;
  webhooks: boolean;
  auth_type: string;
  rate_limit: { requests_per_minute: number; burst: number };
  batch_get: boolean;
}

export interface TestConnectionResult {
  success: boolean;
  message: string;
  provider: string;
  details?: Record<string, unknown>;
}

export interface AtsConnector {
  readonly provider: string;
  readonly capabilities: ConnectorCapabilities;

  // Connection
  testConnection(credentials: Record<string, string>, connectionId: string): Promise<TestConnectionResult>;

  // Candidates
  listCandidates(credentials: Record<string, string>, connectionId: string, params: CandidateSearchParams): Promise<PaginatedResponse<UnifiedCandidate>>;
  getCandidate(credentials: Record<string, string>, connectionId: string, remoteId: string): Promise<UnifiedCandidate | null>;
  searchCandidates(credentials: Record<string, string>, connectionId: string, params: CandidateSearchParams): Promise<PaginatedResponse<UnifiedCandidate>>;

  // Jobs
  listJobs(credentials: Record<string, string>, connectionId: string, params: JobSearchParams): Promise<PaginatedResponse<UnifiedJob>>;
  getJob(credentials: Record<string, string>, connectionId: string, remoteId: string): Promise<UnifiedJob | null>;
  searchJobs(credentials: Record<string, string>, connectionId: string, params: JobSearchParams): Promise<PaginatedResponse<UnifiedJob>>;

  // Applications
  listApplications(credentials: Record<string, string>, connectionId: string, params: ApplicationSearchParams): Promise<PaginatedResponse<UnifiedApplication>>;
  getApplication(credentials: Record<string, string>, connectionId: string, remoteId: string): Promise<UnifiedApplication | null>;

  // Companies
  listCompanies(credentials: Record<string, string>, connectionId: string, params: CompanySearchParams): Promise<PaginatedResponse<UnifiedCompany>>;
  getCompany(credentials: Record<string, string>, connectionId: string, remoteId: string): Promise<UnifiedCompany | null>;
  searchCompanies(credentials: Record<string, string>, connectionId: string, params: CompanySearchParams): Promise<PaginatedResponse<UnifiedCompany>>;

  // Users
  listUsers(credentials: Record<string, string>, connectionId: string, params: any): Promise<PaginatedResponse<UnifiedUser>>;
  getUser(credentials: Record<string, string>, connectionId: string, remoteId: string): Promise<UnifiedUser | null>;

  // Activities
  listActivities(credentials: Record<string, string>, connectionId: string, params: any): Promise<PaginatedResponse<UnifiedActivity>>;
  createActivity(credentials: Record<string, string>, connectionId: string, data: Partial<UnifiedActivity>): Promise<UnifiedActivity>;

  // Passthrough
  passthrough(credentials: Record<string, string>, connectionId: string, request: PassthroughRequest): Promise<PassthroughResponse>;
}
