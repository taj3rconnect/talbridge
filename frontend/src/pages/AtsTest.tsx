import { useState, useCallback, useEffect } from 'react';
import {
  Search, Loader2, User, Mail, Phone, MapPin, Briefcase,
  ChevronRight, AlertCircle, Wifi, Globe, CheckCircle2,
  Building2, Clock, X, FileText, ArrowLeft, Key,
} from 'lucide-react';

/* ─── Types ────────────────────────────────────────────── */

interface AtsProvider {
  id: string;
  name: string;
  modes: ('api' | 'browser')[];
  connectionId: string | null;
  browserConnectionId?: string | null;
  status: 'live' | 'coming-soon';
}

/* ─── Data ─────────────────────────────────────────────── */

const ATS_LIST: AtsProvider[] = [
  { id: 'jobdiva', name: 'JobDiva', modes: ['api', 'browser'], connectionId: '5c862436-9621-496c-a6dd-48e38a00382c', browserConnectionId: 'ee528c50-1ef0-4b9c-a8de-23015e35d876', status: 'live' },
  { id: 'ceipal', name: 'Ceipal', modes: ['api', 'browser'], connectionId: null, status: 'coming-soon' },
  { id: 'bullhorn', name: 'Bullhorn', modes: ['api'], connectionId: null, status: 'coming-soon' },
  { id: 'greenhouse', name: 'Greenhouse', modes: ['api'], connectionId: null, status: 'coming-soon' },
  { id: 'lever', name: 'Lever', modes: ['api'], connectionId: null, status: 'coming-soon' },
  { id: 'icims', name: 'iCIMS', modes: ['api'], connectionId: null, status: 'coming-soon' },
  { id: 'smartrecruiters', name: 'SmartRecruiters', modes: ['api'], connectionId: null, status: 'coming-soon' },
  { id: 'jazzhw', name: 'JazzHR', modes: ['api'], connectionId: null, status: 'coming-soon' },
  { id: 'workday', name: 'Workday', modes: ['api', 'browser'], connectionId: null, status: 'coming-soon' },
  { id: 'bamboohr', name: 'BambooHR', modes: ['api'], connectionId: null, status: 'coming-soon' },
];

const BASE_URL = import.meta.env.VITE_API_URL || '';

/* ─── Profile Detail Panel ─────────────────────────────── */

function ProfilePanel({
  candidateId,
  connectionId,
  onClose,
}: {
  candidateId: string;
  connectionId: string;
  onClose: () => void;
}) {
  const [profile, setProfile] = useState<any>(null);
  const [resume, setResume] = useState<any[] | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [loadingResume, setLoadingResume] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [resumeError, setResumeError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    // Fetch full profile
    setLoadingProfile(true);
    setProfileError(null);
    fetch(`${BASE_URL}/ats/candidates/${candidateId}?connection_id=${connectionId}`)
      .then(r => r.json())
      .then(json => {
        if (!cancelled) {
          setProfile(json.data);
          setLoadingProfile(false);
        }
      })
      .catch(err => {
        if (!cancelled) {
          setProfileError(err.message);
          setLoadingProfile(false);
        }
      });

    // Fetch resume
    setLoadingResume(true);
    setResumeError(null);
    fetch(`${BASE_URL}/ats/candidates/${candidateId}/resume?connection_id=${connectionId}`)
      .then(r => { if (!r.ok) throw new Error(`${r.status}`); return r.json(); })
      .then(json => {
        if (!cancelled) {
          setResume(json.data || null);
          setLoadingResume(false);
        }
      })
      .catch(err => {
        if (!cancelled) {
          setResumeError(err.message);
          setLoadingResume(false);
        }
      });

    return () => { cancelled = true; };
  }, [candidateId, connectionId]);

  const p = profile;
  const rd = p?.remote_data || {};

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40 animate-overlay-in" onClick={onClose} />

      {/* Drawer */}
      <div
        className="absolute right-0 top-0 w-full max-w-[680px] h-full overflow-y-auto animate-drawer-in shadow-2xl"
        style={{ background: 'var(--bg-primary)', borderLeft: '1px solid var(--border-primary)' }}
      >
        {/* Header */}
        <div
          className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 border-b"
          style={{ background: 'var(--bg-primary)', borderColor: 'var(--border-primary)' }}
        >
          <button
            onClick={onClose}
            className="flex items-center gap-2 text-sm font-medium transition-colors hover:opacity-70"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ArrowLeft className="w-4 h-4" /> Back to results
          </button>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors hover:bg-black/5"
          >
            <X className="w-4 h-4" style={{ color: 'var(--text-tertiary)' }} />
          </button>
        </div>

        {loadingProfile ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-6 h-6 animate-spin" style={{ color: '#3B82F6' }} />
            <span className="ml-3 text-sm" style={{ color: 'var(--text-secondary)' }}>Loading profile...</span>
          </div>
        ) : profileError ? (
          <div className="p-6">
            <div className="flex items-start gap-3 p-4 rounded-xl border" style={{ background: 'rgba(248,113,113,0.06)', borderColor: 'rgba(248,113,113,0.15)' }}>
              <AlertCircle className="w-5 h-5 shrink-0" style={{ color: '#F87171' }} />
              <p className="text-sm" style={{ color: '#F87171' }}>{profileError}</p>
            </div>
          </div>
        ) : p && (
          <div className="p-6 space-y-6">
            {/* Name & title */}
            <div className="flex items-start gap-4">
              <div
                className="w-14 h-14 rounded-xl flex items-center justify-center text-lg font-bold shrink-0"
                style={{ background: 'rgba(59,130,246,0.1)', color: '#3B82F6' }}
              >
                {(p.first_name?.[0] || '').toUpperCase()}{(p.last_name?.[0] || '').toUpperCase()}
              </div>
              <div>
                <h2 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                  {p.first_name} {p.last_name}
                </h2>
                {p.current_title && (
                  <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>{p.current_title}</p>
                )}
                {p.current_company && (
                  <p className="text-sm" style={{ color: 'var(--text-tertiary)' }}>{p.current_company}</p>
                )}
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded" style={{ background: 'var(--bg-secondary)', color: 'var(--text-tertiary)' }}>
                    ID: {p.remote_id}
                  </span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded" style={{ background: 'rgba(59,130,246,0.1)', color: '#3B82F6' }}>
                    {p.provider}
                  </span>
                </div>
              </div>
            </div>

            {/* Contact info grid */}
            <div className="grid grid-cols-2 gap-4">
              <Section title="Contact">
                {(p.email_addresses || []).map((e: any, i: number) => (
                  <InfoRow key={i} icon={Mail} value={e.value} label={e.type} />
                ))}
                {(p.phone_numbers || []).map((ph: any, i: number) => (
                  <InfoRow key={i} icon={Phone} value={ph.value} label={ph.type} />
                ))}
              </Section>

              <Section title="Location">
                {(p.address?.street || p.address?.city) && (
                  <InfoRow
                    icon={MapPin}
                    value={[p.address?.street, p.address?.city, p.address?.state, p.address?.postal_code, p.address?.country].filter(Boolean).join(', ')}
                  />
                )}
                {p.status && <InfoRow icon={CheckCircle2} value={p.status} label="Status" />}
              </Section>
            </div>

            {/* Skills */}
            {p.skills?.length > 0 && (
              <Section title="Skills">
                <div className="flex flex-wrap gap-1.5">
                  {p.skills.map((s: string, i: number) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 rounded-md text-[12px] font-medium"
                      style={{ background: 'var(--bg-secondary)', color: 'var(--text-secondary)', border: '1px solid var(--border-primary)' }}
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </Section>
            )}

            {/* Additional fields from remote_data */}
            {rd && Object.keys(rd).length > 0 && (
              <Section title="Additional Fields">
                <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                  {Object.entries(rd)
                    .filter(([k, v]) => v && typeof v !== 'object' && !['id', 'ID', 'CANDIDATEID'].includes(k))
                    .slice(0, 20)
                    .map(([key, val]) => (
                      <div key={key} className="text-[12px]">
                        <span className="font-medium" style={{ color: 'var(--text-tertiary)' }}>{key}: </span>
                        <span style={{ color: 'var(--text-secondary)' }}>{String(val)}</span>
                      </div>
                    ))
                  }
                </div>
              </Section>
            )}

            {/* Resume section */}
            <div>
              <div className="flex items-center gap-2 mb-3">
                <FileText className="w-4 h-4" style={{ color: '#3B82F6' }} />
                <h3 className="text-[12px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>
                  Resume
                </h3>
              </div>

              {loadingResume ? (
                <div className="flex items-center gap-2 py-6 justify-center rounded-xl border" style={{ borderColor: 'var(--border-primary)', background: 'var(--bg-secondary)' }}>
                  <Loader2 className="w-4 h-4 animate-spin" style={{ color: '#3B82F6' }} />
                  <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>Loading resume...</span>
                </div>
              ) : resumeError ? (
                <div className="p-4 rounded-xl border text-sm" style={{ borderColor: 'rgba(248,113,113,0.15)', color: 'var(--text-secondary)' }}>
                  Resume not available: {resumeError}
                </div>
              ) : resume?.latest?.text ? (
                <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-primary)' }}>
                  <div className="flex items-center justify-between px-4 py-2.5 border-b" style={{ background: 'var(--bg-secondary)', borderColor: 'var(--border-primary)' }}>
                    <div className="flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5" style={{ color: '#3B82F6' }} />
                      <span className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {resume.latest.filename || 'Resume'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      {resume.latest.updated_at && (
                        <span className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                          Updated: {new Date(resume.latest.updated_at).toLocaleDateString()}
                        </span>
                      )}
                      {resume.resumes?.length > 1 && (
                        <span className="text-[11px] px-2 py-0.5 rounded" style={{ background: 'rgba(59,130,246,0.1)', color: '#3B82F6' }}>
                          {resume.resumes.length} versions
                        </span>
                      )}
                    </div>
                  </div>
                  <div
                    className="px-5 py-5 text-[13px] leading-[1.7] whitespace-pre-wrap max-h-[600px] overflow-y-auto"
                    style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                  >
                    {resume.latest.text}
                  </div>
                </div>
              ) : (
                <div className="py-6 text-center rounded-xl border" style={{ borderColor: 'var(--border-primary)', background: 'var(--bg-secondary)' }}>
                  <FileText className="w-6 h-6 mx-auto mb-2" style={{ color: 'var(--text-tertiary)' }} />
                  <p className="text-sm" style={{ color: 'var(--text-tertiary)' }}>No resume on file</p>
                </div>
              )}
            </div>

            {/* Full raw data */}
            <details>
              <summary className="text-[11px] font-bold uppercase tracking-wider cursor-pointer select-none" style={{ color: 'var(--text-tertiary)' }}>
                Full Raw API Response
              </summary>
              <pre
                className="mt-2 p-4 rounded-lg text-[11px] font-mono overflow-x-auto max-h-[400px] overflow-y-auto"
                style={{ background: '#070E1A', color: '#93C5FD' }}
              >
                {JSON.stringify(p, null, 2)}
              </pre>
            </details>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Helper components ────────────────────────────────── */

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-tertiary)' }}>
        {title}
      </h3>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}

function InfoRow({ icon: Icon, value, label }: { icon: any; value: string; label?: string }) {
  if (!value) return null;
  return (
    <div className="flex items-center gap-2 text-[13px]" style={{ color: 'var(--text-secondary)' }}>
      <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-tertiary)' }} />
      <span className="truncate">{value}</span>
      {label && <span className="text-[10px] shrink-0" style={{ color: 'var(--text-tertiary)' }}>({label})</span>}
    </div>
  );
}

/* ─── Cookie Import Dialog ─────────────────────────────── */

function CookieImportDialog({
  connectionId,
  onImported,
  onClose,
}: {
  connectionId: string;
  onImported: () => void;
  onClose: () => void;
}) {
  const [cookieJson, setCookieJson] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleImport = async () => {
    setError(null);
    let cookies: any[];
    try {
      cookies = JSON.parse(cookieJson);
      if (!Array.isArray(cookies)) throw new Error('Must be a JSON array');
    } catch {
      setError('Invalid JSON. Paste the cookie array from your browser.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${BASE_URL}/ats/connections/${connectionId}/import-cookies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cookies }),
      });
      const json = await res.json();
      if (json.data?.success) {
        onImported();
      } else {
        setError(json.error || json.message || 'Import failed');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const bookmarklet = `javascript:void(document.title=JSON.stringify(document.cookie.split('; ').map(c=>{const[n,...v]=c.split('=');return{name:n,value:v.join('='),domain:location.hostname,path:'/'}})))`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60 animate-overlay-in" onClick={onClose} />
      <div className="relative bg-white dark:bg-[#0D1829] rounded-2xl border shadow-2xl max-w-lg w-full mx-4 p-6 animate-fade-in" style={{ borderColor: 'var(--border-primary)' }}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>Import Browser Session</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-black/5"><X className="w-4 h-4" style={{ color: 'var(--text-tertiary)' }} /></button>
        </div>

        <div className="text-[13px] mb-4 space-y-2" style={{ color: 'var(--text-secondary)' }}>
          <p><strong>Step 1:</strong> Log into JobDiva in your browser normally.</p>
          <p><strong>Step 2:</strong> Open DevTools (F12) → Console tab → paste this and press Enter:</p>
          <pre className="p-3 rounded-lg text-[11px] font-mono overflow-x-auto" style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
{`JSON.stringify(
  document.cookie.split('; ').map(c => {
    const [n,...v] = c.split('=');
    return {
      name: n,
      value: v.join('='),
      domain: location.hostname,
      path: '/'
    };
  })
)`}
          </pre>
          <p><strong>Step 3:</strong> Copy the output and paste it below:</p>
        </div>

        {error && (
          <div className="mb-3 p-3 rounded-lg text-[13px] font-medium" style={{ background: 'rgba(248,113,113,0.08)', color: '#F87171' }}>
            {error}
          </div>
        )}

        <textarea
          value={cookieJson}
          onChange={e => setCookieJson(e.target.value)}
          placeholder='[{"name":"JSESSIONID","value":"abc123","domain":"www2.jobdiva.com","path":"/"}]'
          rows={4}
          className="w-full px-4 py-3 rounded-lg text-[12px] font-mono border outline-none mb-3 resize-none focus:ring-2 focus:ring-blue-500/20"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }}
        />

        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>Cancel</button>
          <button
            onClick={handleImport}
            disabled={submitting || !cookieJson.trim()}
            className="px-5 py-2 rounded-lg text-[13px] font-semibold text-white disabled:opacity-40"
            style={{ background: '#3B82F6' }}
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Import Cookies'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── CAPTCHA Dialog ───────────────────────────────────── */

function CaptchaDialog({
  connectionId,
  captchaImage,
  onSolved,
  onClose,
}: {
  connectionId: string;
  captchaImage: string | null;
  onSolved: () => void;
  onClose: () => void;
}) {
  const [solution, setSolution] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [image, setImage] = useState(captchaImage);

  const handleSubmit = async () => {
    if (!solution.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`${BASE_URL}/ats/connections/${connectionId}/captcha`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ solution: solution.trim() }),
      });
      const json = await res.json();
      const data = json.data || json;
      if (data.success) {
        onSolved();
      } else {
        setError(data.message || 'Incorrect CAPTCHA');
        if (data.captcha_image) setImage(data.captcha_image);
        setSolution('');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60 animate-overlay-in" onClick={onClose} />
      <div className="relative bg-white dark:bg-[#0D1829] rounded-2xl border shadow-2xl max-w-md w-full mx-4 p-6 animate-fade-in-scale" style={{ borderColor: 'var(--border-primary)' }}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>CAPTCHA Required</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-black/5"><X className="w-4 h-4" style={{ color: 'var(--text-tertiary)' }} /></button>
        </div>
        <p className="text-[13px] mb-4" style={{ color: 'var(--text-secondary)' }}>
          The ATS is showing a CAPTCHA. Please solve it to continue with browser mode.
        </p>
        {image && (
          <div className="mb-4 rounded-lg overflow-hidden border" style={{ borderColor: 'var(--border-primary)' }}>
            <img src={image} alt="CAPTCHA" className="w-full" />
          </div>
        )}
        {error && (
          <div className="mb-3 p-3 rounded-lg text-[13px] font-medium" style={{ background: 'rgba(248,113,113,0.08)', color: '#F87171' }}>
            {error}
          </div>
        )}
        <div className="flex gap-2">
          <input
            type="text"
            value={solution}
            onChange={e => setSolution(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSubmit()}
            placeholder="Enter CAPTCHA text..."
            autoFocus
            className="flex-1 px-4 py-2.5 rounded-lg text-sm border outline-none focus:ring-2 focus:ring-blue-500/20"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }}
          />
          <button
            onClick={handleSubmit}
            disabled={submitting || !solution.trim()}
            className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-40"
            style={{ background: '#3B82F6' }}
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Submit'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════════ */

export function AtsTest() {
  const [selectedAts, setSelectedAts] = useState<AtsProvider>(ATS_LIST[0]);
  const [mode, setMode] = useState<'api' | 'browser'>('api');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [searchType, setSearchType] = useState<'candidates' | 'jobs' | 'companies'>('candidates');
  const [openProfileId, setOpenProfileId] = useState<string | null>(null);
  const [captcha, setCaptcha] = useState<{ connectionId: string; image: string | null } | null>(null);
  const [browserConnecting, setBrowserConnecting] = useState(false);
  const [showCookieImport, setShowCookieImport] = useState(false);

  const handleSearch = useCallback(async () => {
    if (!query.trim()) return;
    const connId = mode === 'browser' ? (selectedAts.browserConnectionId || selectedAts.connectionId) : selectedAts.connectionId;
    if (!connId) {
      setError(`${selectedAts.name} is not connected yet.`);
      return;
    }

    setLoading(true);
    setError(null);
    setResults([]);
    setDuration(null);
    setOpenProfileId(null);

    const start = performance.now();
    try {
      const params = new URLSearchParams({
        connection_id: connId,
        query: query.trim(),
      });

      const res = await fetch(`${BASE_URL}/ats/${searchType}/search?${params}`);
      const elapsed = Math.round(performance.now() - start);
      setDuration(elapsed);

      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: res.statusText }));
        throw new Error(err.message || `Error ${res.status}`);
      }

      const json = await res.json();
      setResults(json.data || []);
    } catch (err: any) {
      setDuration(Math.round(performance.now() - start));
      setError(err.message || 'Search failed');
    } finally {
      setLoading(false);
    }
  }, [query, selectedAts, searchType]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSearch();
  };

  const handleBrowserConnect = useCallback(async () => {
    const connId = selectedAts.browserConnectionId;
    if (!connId) return;
    setBrowserConnecting(true);
    setError(null);
    try {
      const res = await fetch(`${BASE_URL}/ats/connections/${connId}/test`, { method: 'POST' });
      const json = await res.json();
      const data = json.data || json;
      if (data.captcha_required) {
        setCaptcha({ connectionId: connId, image: data.captcha_image });
      } else if (data.success) {
        setError(null);
      } else {
        setError(`Browser connect failed: ${data.message}`);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBrowserConnecting(false);
    }
  }, [selectedAts]);

  return (
    <div className="flex h-screen" style={{ background: 'var(--bg-primary)' }}>

      {/* ── Left Panel: ATS List ── */}
      <div
        className="w-[260px] shrink-0 border-r flex flex-col h-full overflow-hidden"
        style={{ background: 'var(--bg-secondary)', borderColor: 'var(--border-primary)' }}
      >
        <div className="px-4 py-4 border-b" style={{ borderColor: 'var(--border-primary)' }}>
          <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>ATS Providers</h2>
          <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-tertiary)' }}>Select a provider to test</p>
        </div>
        <div className="flex-1 overflow-y-auto py-2 px-2">
          {ATS_LIST.map((ats) => {
            const isActive = selectedAts.id === ats.id;
            const isLive = ats.status === 'live';
            return (
              <button
                key={ats.id}
                onClick={() => { setSelectedAts(ats); setMode(ats.modes[0]); setResults([]); setError(null); setDuration(null); setOpenProfileId(null); }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-all duration-150 mb-0.5"
                style={{
                  background: isActive ? 'var(--bg-elevated)' : 'transparent',
                  border: isActive ? '1px solid var(--border-primary)' : '1px solid transparent',
                  boxShadow: isActive ? 'var(--shadow-card)' : 'none',
                }}
              >
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0"
                  style={{ background: isLive ? 'rgba(59,130,246,0.1)' : 'var(--bg-tertiary)', color: isLive ? '#3B82F6' : 'var(--text-tertiary)' }}
                >
                  {ats.name.substring(0, 2).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{ats.name}</div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    {isLive ? (
                      <><span className="w-1.5 h-1.5 rounded-full" style={{ background: '#34D399' }} /><span className="text-[10px] font-medium" style={{ color: '#34D399' }}>Connected</span></>
                    ) : (
                      <span className="text-[10px] font-medium" style={{ color: 'var(--text-tertiary)' }}>Coming soon</span>
                    )}
                  </div>
                </div>
                {isActive && <ChevronRight className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-tertiary)' }} />}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Right Panel: Search & Results ── */}
      <div className="flex-1 flex flex-col h-full overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-primary)' }}>
          <div className="flex items-center gap-3">
            <h1 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>{selectedAts.name}</h1>
            {selectedAts.status === 'live' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider" style={{ background: 'rgba(52,211,153,0.1)', color: '#34D399' }}>
                <CheckCircle2 className="w-3 h-3" /> Live
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-lg overflow-hidden border" style={{ borderColor: 'var(--border-primary)' }}>
              {selectedAts.modes.map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className="flex items-center gap-1.5 px-4 py-2 text-[12px] font-semibold uppercase tracking-wide transition-all"
                  style={{ background: mode === m ? '#3B82F6' : 'var(--bg-elevated)', color: mode === m ? '#fff' : 'var(--text-secondary)' }}
                >
                  {m === 'api' ? <Wifi className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
                  {m}
                </button>
              ))}
            </div>
            {mode === 'browser' && selectedAts.browserConnectionId && (
              <>
                <button
                  onClick={handleBrowserConnect}
                  disabled={browserConnecting}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-[12px] font-semibold transition-all hover:opacity-80 disabled:opacity-40"
                  style={{ background: 'rgba(52,211,153,0.1)', color: '#34D399', border: '1px solid rgba(52,211,153,0.2)' }}
                >
                  {browserConnecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
                  {browserConnecting ? 'Connecting...' : 'Auto Login'}
                </button>
                <button
                  onClick={() => setShowCookieImport(true)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-[12px] font-semibold transition-all hover:opacity-80"
                  style={{ background: 'rgba(59,130,246,0.1)', color: '#3B82F6', border: '1px solid rgba(59,130,246,0.2)' }}
                >
                  <Key className="w-3.5 h-3.5" />
                  Import Session
                </button>
              </>
            )}
          </div>
        </div>

        {/* Search controls */}
        <div className="px-6 py-4 border-b" style={{ borderColor: 'var(--border-primary)', background: 'var(--bg-secondary)' }}>
          <div className="flex items-center gap-1 mb-3">
            {(['candidates', 'jobs', 'companies'] as const).map((type) => (
              <button
                key={type}
                onClick={() => { setSearchType(type); setResults([]); setError(null); setOpenProfileId(null); }}
                className="px-3 py-1.5 rounded-md text-[12px] font-semibold capitalize transition-all"
                style={{
                  background: searchType === type ? 'var(--bg-elevated)' : 'transparent',
                  color: searchType === type ? 'var(--text-primary)' : 'var(--text-tertiary)',
                  border: searchType === type ? '1px solid var(--border-primary)' : '1px solid transparent',
                  boxShadow: searchType === type ? 'var(--shadow-card)' : 'none',
                }}
              >
                {type}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: 'var(--text-tertiary)' }} />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  searchType === 'candidates' ? 'Search by name, or skills: "Java and Oracle", "React, Python"' :
                  searchType === 'jobs' ? 'Search jobs (title, code...)' :
                  'Search companies (name...)'
                }
                disabled={selectedAts.status !== 'live'}
                className="w-full pl-10 pr-4 py-2.5 rounded-lg text-sm border outline-none transition-all focus:ring-2 focus:ring-blue-500/20"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }}
              />
            </div>
            <button
              onClick={handleSearch}
              disabled={loading || !query.trim() || selectedAts.status !== 'live'}
              className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white transition-all disabled:opacity-40"
              style={{ background: '#3B82F6' }}
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Search'}
            </button>
          </div>
          {(duration !== null || loading) && (
            <div className="flex items-center gap-3 mt-2 text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
              {loading && <span>Searching {selectedAts.name} via {mode.toUpperCase()}...</span>}
              {!loading && duration !== null && (
                <>
                  <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {duration}ms</span>
                  <span>{results.length} result{results.length !== 1 ? 's' : ''}</span>
                  <span className="uppercase" style={{ color: '#3B82F6' }}>{mode}</span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {/* Empty state */}
          {!loading && !error && results.length === 0 && !duration && (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ background: 'var(--bg-secondary)' }}>
                <Search className="w-7 h-7" style={{ color: 'var(--text-tertiary)' }} />
              </div>
              <h3 className="text-base font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Search {selectedAts.name}</h3>
              <p className="text-sm max-w-sm" style={{ color: 'var(--text-tertiary)' }}>
                {selectedAts.status === 'live'
                  ? 'Enter a name to search, or use "Java and Oracle" for multi-skill queries.'
                  : `${selectedAts.name} connector is not yet available.`}
              </p>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="flex items-start gap-3 p-4 rounded-xl border" style={{ background: 'rgba(248,113,113,0.06)', borderColor: 'rgba(248,113,113,0.15)' }}>
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" style={{ color: '#F87171' }} />
              <div>
                <p className="text-sm font-semibold" style={{ color: '#F87171' }}>Search failed</p>
                <p className="text-[13px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>{error}</p>
              </div>
            </div>
          )}

          {/* No results */}
          {!loading && !error && results.length === 0 && duration !== null && (
            <div className="text-center py-12">
              <p className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>No {searchType} found for "{query}"</p>
            </div>
          )}

          {/* Results list */}
          {results.length > 0 && (
            <div className="space-y-1.5">
              {results.map((item: any) => {
                const displayName = item.first_name
                  ? `${item.first_name} ${item.last_name}`.trim()
                  : item.title || item.name || `ID: ${item.remote_id}`;
                const subtitle = item.current_title || item.status || '';
                const email = item.email_addresses?.[0]?.value || '';
                const phone = item.phone_numbers?.[0]?.value || '';
                const location = [item.address?.city, item.address?.state].filter(Boolean).join(', ');

                return (
                  <div
                    key={item.remote_id}
                    className="flex items-center gap-4 px-4 py-3 rounded-xl border transition-all duration-150 cursor-pointer hover:shadow-md"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)', boxShadow: 'var(--shadow-card)' }}
                    onClick={() => setOpenProfileId(item.remote_id)}
                  >
                    <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'rgba(59,130,246,0.08)' }}>
                      {searchType === 'candidates' ? <User className="w-4 h-4" style={{ color: '#3B82F6' }} /> :
                       searchType === 'jobs' ? <Briefcase className="w-4 h-4" style={{ color: '#3B82F6' }} /> :
                       <Building2 className="w-4 h-4" style={{ color: '#3B82F6' }} />}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div
                        className="text-[14px] font-semibold truncate hover:underline"
                        style={{ color: '#3B82F6' }}
                      >
                        {displayName || 'Unknown'}
                      </div>
                      <div className="flex items-center gap-3 mt-0.5 text-[12px]" style={{ color: 'var(--text-tertiary)' }}>
                        {subtitle && <span className="truncate max-w-[200px]">{subtitle}</span>}
                        {email && <span className="flex items-center gap-1 shrink-0"><Mail className="w-3 h-3" /> {email}</span>}
                        {phone && <span className="flex items-center gap-1 shrink-0"><Phone className="w-3 h-3" /> {phone}</span>}
                        {location && <span className="flex items-center gap-1 shrink-0"><MapPin className="w-3 h-3" /> {location}</span>}
                      </div>
                    </div>

                    <span className="text-[11px] font-mono shrink-0" style={{ color: 'var(--text-tertiary)' }}>
                      {item.remote_id}
                    </span>
                    <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--text-tertiary)' }} />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Profile Detail Panel ── */}
      {openProfileId && (selectedAts.connectionId || selectedAts.browserConnectionId) && (
        <ProfilePanel
          candidateId={openProfileId}
          connectionId={(mode === 'browser' ? selectedAts.browserConnectionId : selectedAts.connectionId) || selectedAts.connectionId || ''}
          onClose={() => setOpenProfileId(null)}
        />
      )}

      {/* Cookie Import Dialog */}
      {showCookieImport && selectedAts.browserConnectionId && (
        <CookieImportDialog
          connectionId={selectedAts.browserConnectionId}
          onImported={() => { setShowCookieImport(false); setError(null); }}
          onClose={() => setShowCookieImport(false)}
        />
      )}

      {/* CAPTCHA Dialog */}
      {captcha && (
        <CaptchaDialog
          connectionId={captcha.connectionId}
          captchaImage={captcha.image}
          onSolved={() => {
            setCaptcha(null);
            setError(null);
          }}
          onClose={() => setCaptcha(null)}
        />
      )}
    </div>
  );
}
