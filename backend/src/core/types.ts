// ─── Unified Entity Types ────────────────────────────────

export interface UnifiedCandidate {
  id?: string;
  remote_id: string;
  provider: string;
  first_name: string;
  last_name: string;
  email_addresses: Array<{ value: string; type: string }>;
  phone_numbers: Array<{ value: string; type: string }>;
  current_title?: string | null;
  current_company?: string | null;
  skills: string[];
  address?: {
    street?: string;
    city?: string;
    state?: string;
    country?: string;
    postal_code?: string;
  } | null;
  status?: string;
  source?: string | null;
  resume_urls?: string[];
  remote_data?: Record<string, unknown>;
  custom_fields?: Record<string, unknown>;
  created_at?: string;
  modified_at?: string;
}

export interface UnifiedJob {
  id?: string;
  remote_id: string;
  provider: string;
  title: string;
  code?: string;
  description?: string | null;
  status?: string;
  type?: string | null;
  department?: string | null;
  locations?: Array<{
    city?: string;
    state?: string;
    country?: string;
    postal_code?: string;
    remote?: boolean;
  }>;
  salary_min?: number | null;
  salary_max?: number | null;
  salary_currency?: string;
  company_id?: string | null;
  company_name?: string | null;
  recruiter_ids?: string[];
  skills?: string[];
  start_date?: string | null;
  end_date?: string | null;
  remote_data?: Record<string, unknown>;
  custom_fields?: Record<string, unknown>;
  created_at?: string;
  modified_at?: string;
}

export interface UnifiedApplication {
  id?: string;
  remote_id: string;
  provider: string;
  candidate_id: string;
  job_id: string;
  status?: string;
  stage?: string | null;
  applied_at?: string | null;
  rejected_at?: string | null;
  source?: string | null;
  recruiter_id?: string | null;
  remote_data?: Record<string, unknown>;
  custom_fields?: Record<string, unknown>;
  created_at?: string;
  modified_at?: string;
}

export interface UnifiedCompany {
  id?: string;
  remote_id: string;
  provider: string;
  name: string;
  website?: string | null;
  industry?: string | null;
  phone?: string | null;
  address?: {
    street?: string;
    city?: string;
    state?: string;
    country?: string;
    postal_code?: string;
  } | null;
  status?: string;
  remote_data?: Record<string, unknown>;
  custom_fields?: Record<string, unknown>;
  created_at?: string;
  modified_at?: string;
}

export interface UnifiedUser {
  id?: string;
  remote_id: string;
  provider: string;
  first_name: string;
  last_name: string;
  email?: string | null;
  role?: string | null;
  is_active?: boolean;
  remote_data?: Record<string, unknown>;
  created_at?: string;
  modified_at?: string;
}

export interface UnifiedActivity {
  id?: string;
  remote_id?: string;
  provider: string;
  type: string; // 'NOTE', 'CALL', 'EMAIL', 'MEETING'
  subject?: string | null;
  body?: string | null;
  candidate_id?: string | null;
  job_id?: string | null;
  user_id?: string | null;
  remote_data?: Record<string, unknown>;
  created_at?: string;
}

export interface UnifiedInterview {
  id?: string;
  remote_id: string;
  provider: string;
  application_id?: string;
  candidate_id?: string;
  job_id?: string;
  status?: string;
  scheduled_at?: string | null;
  location?: string | null;
  interviewers?: string[];
  remote_data?: Record<string, unknown>;
  created_at?: string;
}

// ─── Pagination ──────────────────────────────────────────

export interface PaginationParams {
  page?: number;
  per_page?: number;
  cursor?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    per_page: number;
    total?: number;
    has_next: boolean;
    cursor?: string;
  };
  meta: {
    provider: string;
    warnings?: string[];
  };
}

// ─── Search Params ───────────────────────────────────────

export interface CandidateSearchParams extends PaginationParams {
  query?: string;
  skills?: string[];
  location?: string;
  title?: string;
  status?: string;
  modified_after?: string;
}

export interface JobSearchParams extends PaginationParams {
  query?: string;
  status?: string;
  code?: string;
  location?: string;
  modified_after?: string;
}

export interface CompanySearchParams extends PaginationParams {
  query?: string;
  name?: string;
}

export interface ApplicationSearchParams extends PaginationParams {
  candidate_id?: string;
  job_id?: string;
  status?: string;
  modified_after?: string;
}

// ─── Passthrough ─────────────────────────────────────────

export interface PassthroughRequest {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  params?: Record<string, string>;
  body?: unknown;
  headers?: Record<string, string>;
}

export interface PassthroughResponse {
  status: number;
  headers: Record<string, string>;
  body: unknown;
}
