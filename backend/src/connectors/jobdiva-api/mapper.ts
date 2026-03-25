import type {
  UnifiedCandidate,
  UnifiedJob,
  UnifiedCompany,
  UnifiedUser,
  UnifiedActivity,
  UnifiedApplication,
} from '../../core/types.js';
import type { JDCandidateDetail, JDJobDetail, JDCompanyDetail, JDUserDetail } from './types.js';

// ─── Candidate Mapping ───────────────────────────────────

export function mapCandidate(jd: JDCandidateDetail): UnifiedCandidate {
  // Handle both BI reports (UPPERCASE) and quickSearch (lowercase with spaces)
  const raw = jd as any;
  const id = jd.CANDIDATEID || jd.ID || raw.id;
  const firstName = jd.FIRSTNAME || raw['first name'] || '';
  const lastName = jd.LASTNAME || raw['last name'] || '';
  const email = jd.EMAIL || raw.email || '';
  const city = jd.CITY || raw.city || '';
  const state = jd.STATE || raw.state || '';
  const country = jd.COUNTRY || raw.country || '';
  const zipcode = jd.ZIPCODE || raw.zipcode || '';
  const address1 = jd.ADDRESS1 || raw.address1 || '';
  const address2 = jd.ADDRESS2 || raw.address2 || '';
  const title = jd.TITLE || raw.title || null;
  const status = jd.STATUS || raw.status || null;

  // Parse phone numbers from various field formats
  const phones: Array<{ value: string; type: string }> = [];
  // BI report format
  if (jd.PHONE1) phones.push({ value: jd.PHONE1, type: mapPhoneType(jd.PHONE1_TYPE) });
  if (jd.PHONE2) phones.push({ value: jd.PHONE2, type: mapPhoneType(jd.PHONE2_TYPE) });
  if (jd.PHONE3) phones.push({ value: jd.PHONE3, type: mapPhoneType(jd.PHONE3_TYPE) });
  if (jd.PHONE4) phones.push({ value: jd.PHONE4, type: mapPhoneType(jd.PHONE4_TYPE) });
  // quickSearch format: "Work Phone: xxx ext()", "Home Phone: xxx ext()", etc.
  for (const key of ['phone 1', 'phone 2', 'phone 3', 'phone 4']) {
    const val = raw[key];
    if (val && typeof val === 'string') {
      const phoneType = val.includes('Mobile') ? 'mobile' : val.includes('Home') ? 'home' : 'work';
      const num = val.replace(/^[^:]+:\s*/, '').replace(/\s*ext\(.*\)/, '').trim();
      if (num) phones.push({ value: num, type: phoneType });
    }
  }

  return {
    remote_id: String(id),
    provider: 'jobdiva',
    first_name: firstName,
    last_name: lastName,
    email_addresses: email ? [{ value: email, type: 'work' }] : [],
    phone_numbers: phones,
    current_title: title,
    current_company: jd.COMPANYNAME || null,
    skills: jd.SKILLS ? jd.SKILLS.split(',').map((s) => s.trim()).filter(Boolean) : [],
    address: {
      street: [address1, address2].filter(Boolean).join(', ') || undefined,
      city: city || undefined,
      state: state || undefined,
      country: country || undefined,
      postal_code: zipcode || undefined,
    },
    status: status || 'ACTIVE',
    source: jd.SOURCE || null,
    remote_data: jd as unknown as Record<string, unknown>,
  };
}

export function mapTalentSearchCandidate(jd: any): UnifiedCandidate {
  return {
    remote_id: String(jd.CANDIDATEID),
    provider: 'jobdiva',
    first_name: jd.FIRSTNAME || '',
    last_name: jd.LASTNAME || '',
    email_addresses: jd.EMAIL ? [{ value: jd.EMAIL, type: 'work' }] : [],
    phone_numbers: jd.PHONE ? [{ value: jd.PHONE, type: 'unknown' }] : [],
    current_title: jd.TITLE || null,
    skills: [],
    address: {
      city: jd.CITY || undefined,
      state: jd.STATE || undefined,
      country: jd.COUNTRY || undefined,
    },
    remote_data: jd,
  };
}

// ─── Job Mapping ─────────────────────────────────────────

export function mapJob(jd: JDJobDetail): UnifiedJob {
  const id = jd.JOBID || jd.id;
  const title = jd.JOBTITLE || jd.jobTitle || jd['job title'] || '';
  const description = jd.JOBDESCRIPTION || jd['job description'] || null;
  const status = jd.JOBSTATUS || jd['job status'] || 'UNKNOWN';

  const locations: UnifiedJob['locations'] = [];
  const city = jd.CITY || jd.city;
  const state = jd.STATE || jd.state;
  const country = jd.COUNTRY || jd.country;
  if (city || state || country) {
    locations.push({
      city: city || undefined,
      state: state || undefined,
      country: country || undefined,
      postal_code: (jd.ZIPCODE || jd.zipcode) || undefined,
      remote: jd.REMOTE_PERCENTAGE === '100',
    });
  }

  return {
    remote_id: String(id),
    provider: 'jobdiva',
    title,
    code: jd['reference #'] || String(id),
    description,
    status: mapJobStatus(status),
    type: jd.POSITIONTYPE || jd['job type'] || null,
    locations,
    salary_min: jd.PAYRATE_FROM || null,
    salary_max: jd.PAYRATE_TO || jd.PAYRATE || jd.payRate || null,
    company_name: jd.COMPANYNAME || jd.companyName || null,
    skills: jd.SKILLS ? jd.SKILLS.split(',').map((s) => s.trim()).filter(Boolean) : [],
    start_date: jd.STARTDATE || null,
    remote_data: jd as unknown as Record<string, unknown>,
  };
}

// ─── Company Mapping ─────────────────────────────────────

export function mapCompany(jd: JDCompanyDetail): UnifiedCompany {
  return {
    remote_id: String(jd.ID),
    provider: 'jobdiva',
    name: jd.COMPANYNAME,
    website: jd.URL || null,
    industry: jd.INDUSTRY || null,
    phone: jd.PHONE || null,
    address: {
      street: [jd.ADDRESS1, jd.ADDRESS2].filter(Boolean).join(', ') || undefined,
      city: jd.CITY || undefined,
      state: jd.STATE || undefined,
      country: jd.COUNTRY || undefined,
      postal_code: jd.ZIPCODE || undefined,
    },
    remote_data: jd as unknown as Record<string, unknown>,
  };
}

// ─── User Mapping ────────────────────────────────────────

export function mapUser(jd: JDUserDetail): UnifiedUser {
  return {
    remote_id: String(jd.USERID),
    provider: 'jobdiva',
    first_name: jd.FIRSTNAME,
    last_name: jd.LASTNAME,
    email: jd.EMAIL || null,
    role: null,
    is_active: true,
    remote_data: jd as unknown as Record<string, unknown>,
  };
}

// ─── Helpers ─────────────────────────────────────────────

function mapPhoneType(jdType?: string): string {
  if (!jdType) return 'unknown';
  const t = jdType.toLowerCase();
  if (t.includes('mobile') || t.includes('cell')) return 'mobile';
  if (t.includes('home')) return 'home';
  if (t.includes('work')) return 'work';
  return 'other';
}

function mapJobStatus(jdStatus: string): string {
  const s = jdStatus.toLowerCase();
  if (s.includes('open')) return 'OPEN';
  if (s.includes('close')) return 'CLOSED';
  if (s.includes('hold')) return 'ON_HOLD';
  if (s.includes('fill')) return 'FILLED';
  return 'UNKNOWN';
}
