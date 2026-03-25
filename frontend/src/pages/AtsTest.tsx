import { useState, useCallback, useEffect } from 'react';
import {
  Search, Loader2, User, Mail, Phone, MapPin, Briefcase,
  ChevronRight, ChevronLeft, AlertCircle, Wifi, Globe, CheckCircle2,
  Building2, Clock, X, FileText, ArrowLeft, Key,
  Play, Download, Share2, ExternalLink, Plus, Code2,
  Zap, Shield, Activity, Bell, Settings, MoreVertical,
  Filter, ListFilter, History, CircleCheck, List,
} from 'lucide-react';

/* ─── Types ────────────────────────────────────────────── */

interface AtsProvider {
  id: string;
  name: string;
  icon: string;
  modes: ('api' | 'browser')[];
  connectionId: string | null;
  browserConnectionId?: string | null;
  status: 'live' | 'coming-soon';
}

/* ─── Data ─────────────────────────────────────────────── */

const ATS_LIST: AtsProvider[] = [
  { id: 'jobdiva', name: 'JobDiva', icon: 'JD', modes: ['api', 'browser'], connectionId: '5c862436-9621-496c-a6dd-48e38a00382c', browserConnectionId: 'ee528c50-1ef0-4b9c-a8de-23015e35d876', status: 'live' },
  { id: 'ceipal', name: 'Ceipal', icon: 'CE', modes: ['api', 'browser'], connectionId: null, status: 'coming-soon' },
  { id: 'bullhorn', name: 'Bullhorn', icon: 'BH', modes: ['api'], connectionId: null, status: 'coming-soon' },
  { id: 'greenhouse', name: 'Greenhouse', icon: 'GH', modes: ['api'], connectionId: null, status: 'coming-soon' },
  { id: 'lever', name: 'Lever', icon: 'LV', modes: ['api'], connectionId: null, status: 'coming-soon' },
  { id: 'icims', name: 'iCIMS', icon: 'IC', modes: ['api'], connectionId: null, status: 'coming-soon' },
  { id: 'smartrecruiters', name: 'SmartRecruiters', icon: 'SR', modes: ['api'], connectionId: null, status: 'coming-soon' },
  { id: 'jazzhw', name: 'JazzHR', icon: 'JZ', modes: ['api'], connectionId: null, status: 'coming-soon' },
  { id: 'workday', name: 'Workday', icon: 'WD', modes: ['api', 'browser'], connectionId: null, status: 'coming-soon' },
  { id: 'bamboohr', name: 'BambooHR', icon: 'BB', modes: ['api'], connectionId: null, status: 'coming-soon' },
];

const BASE_URL = import.meta.env.VITE_API_URL || '';

/* ─── M3 Color System ──────────────────────────────────── */

const C = {
  primary: '#005dac',
  primaryContainer: '#1976d2',
  onPrimary: '#ffffff',
  surface: '#f8f9fa',
  surfaceDim: '#d9dadb',
  surfaceContainerLowest: '#ffffff',
  surfaceContainerLow: '#f3f4f5',
  surfaceContainer: '#edeeef',
  surfaceContainerHigh: '#e7e8e9',
  onSurface: '#191c1d',
  onSurfaceVariant: '#414752',
  outline: '#717783',
  outlineVariant: '#c1c6d4',
  sidebar: '#2e3132',
  sidebarText: '#9aa0a6',
  sidebarActive: '#42a5f5',
  secondaryContainer: '#dbe2f9',
  onSecondaryContainer: '#5c6477',
  error: '#ba1a1a',
  success: '#10b981',
};

/* ─── Profile Detail Drawer ───────────────────────────── */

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
  const [rawOpen, setRawOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoadingProfile(true);
    setProfileError(null);
    fetch(`${BASE_URL}/ats/candidates/${candidateId}?connection_id=${connectionId}`)
      .then(r => r.json())
      .then(json => { if (!cancelled) { setProfile(json.data); setLoadingProfile(false); } })
      .catch(err => { if (!cancelled) { setProfileError(err.message); setLoadingProfile(false); } });

    setLoadingResume(true);
    setResumeError(null);
    fetch(`${BASE_URL}/ats/candidates/${candidateId}/resume?connection_id=${connectionId}`)
      .then(r => { if (!r.ok) throw new Error(`${r.status}`); return r.json(); })
      .then(json => { if (!cancelled) { setResume(json.data || null); setLoadingResume(false); } })
      .catch(err => { if (!cancelled) { setResumeError(err.message); setLoadingResume(false); } });

    return () => { cancelled = true; };
  }, [candidateId, connectionId]);

  const p = profile;

  const countryFlag = (country?: string): string => {
    if (!country) return '';
    const c = country.trim().toUpperCase();
    const map: Record<string, string> = {
      US: '\u{1F1FA}\u{1F1F8}', USA: '\u{1F1FA}\u{1F1F8}', 'UNITED STATES': '\u{1F1FA}\u{1F1F8}',
      IN: '\u{1F1EE}\u{1F1F3}', IND: '\u{1F1EE}\u{1F1F3}', INDIA: '\u{1F1EE}\u{1F1F3}',
      GB: '\u{1F1EC}\u{1F1E7}', UK: '\u{1F1EC}\u{1F1E7}', 'UNITED KINGDOM': '\u{1F1EC}\u{1F1E7}',
      CA: '\u{1F1E8}\u{1F1E6}', CANADA: '\u{1F1E8}\u{1F1E6}',
      AU: '\u{1F1E6}\u{1F1FA}', AUSTRALIA: '\u{1F1E6}\u{1F1FA}',
      DE: '\u{1F1E9}\u{1F1EA}', GERMANY: '\u{1F1E9}\u{1F1EA}',
    };
    return map[c] || '\u{1F310}';
  };

  const linkedInUrl = (() => {
    const urls: any[] = p?.urls || p?.remote_data?.urls || [];
    const found = urls.find((u: any) =>
      typeof u === 'string' ? u.includes('linkedin') : u?.value?.includes('linkedin') || u?.url?.includes('linkedin'),
    );
    if (found) return typeof found === 'string' ? found : found.value || found.url;
    return null;
  })();

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Overlay backdrop */}
      <div
        className="absolute inset-0 backdrop-blur-sm"
        onClick={onClose}
        style={{ background: `${C.onSurface}40`, animation: 'fadeInOverlay 0.2s ease' }}
      />

      {/* Drawer */}
      <div
        className="absolute right-0 top-0 w-full max-w-[500px] h-full shadow-2xl flex flex-col"
        style={{ background: C.surfaceContainerLowest, animation: 'slideInRight 0.3s ease' }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-6 py-4 shrink-0"
          style={{ borderBottom: `1px solid ${C.outlineVariant}`, background: C.surface }}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center"
              style={{ background: `${C.primary}12` }}
            >
              <User className="w-[18px] h-[18px]" style={{ color: C.primary }} />
            </div>
            <h2
              className="text-[15px] font-extrabold tracking-tight"
              style={{ color: C.onSurface, fontFamily: "'Manrope', sans-serif" }}
            >
              Candidate Details
            </h2>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center transition-colors hover:bg-black/5"
            style={{ border: `1px solid ${C.outlineVariant}` }}
          >
            <X className="w-4 h-4" style={{ color: C.outline }} />
          </button>
        </div>

        {loadingProfile ? (
          <div className="flex-1 flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin" style={{ color: C.primary }} />
          </div>
        ) : profileError ? (
          <div className="p-6">
            <div className="flex items-start gap-3 p-4 rounded-xl" style={{ background: '#ffdad6' }}>
              <AlertCircle className="w-5 h-5 shrink-0" style={{ color: C.error }} />
              <p className="text-sm" style={{ color: C.error }}>{profileError}</p>
            </div>
          </div>
        ) : p && (
          <>
            <div className="flex-1 overflow-y-auto">
              {/* Profile Section */}
              <div className="px-6 pt-8 pb-6 text-center">
                {/* Avatar with green status dot */}
                <div className="relative inline-block mx-auto mb-5">
                  <div
                    className="w-24 h-24 rounded-full flex items-center justify-center text-2xl font-bold select-none"
                    style={{ background: `${C.primary}15`, color: C.primary }}
                  >
                    {(p.first_name?.[0] || '').toUpperCase()}{(p.last_name?.[0] || '').toUpperCase()}
                  </div>
                  <span
                    className="absolute bottom-1 right-1 w-4 h-4 rounded-full"
                    style={{
                      background: C.success,
                      border: `2.5px solid ${C.surfaceContainerLowest}`,
                      boxShadow: `0 0 0 1px ${C.success}40`,
                    }}
                  />
                </div>
                <h3
                  className="text-2xl font-extrabold tracking-tight"
                  style={{ color: C.onSurface, fontFamily: "'Manrope', sans-serif" }}
                >
                  {p.first_name} {p.last_name}
                </h3>
                {p.current_title && (
                  <p className="text-[14px] mt-1.5 font-semibold" style={{ color: C.primary }}>
                    {p.current_title}
                  </p>
                )}
                {p.skills?.length > 0 && (
                  <div className="flex flex-wrap justify-center gap-2 mt-5">
                    {p.skills.slice(0, 6).map((s: string, i: number) => (
                      <span
                        key={i}
                        className="px-3 py-1.5 rounded-full text-[11px] font-semibold"
                        style={{ background: C.secondaryContainer, color: C.onSecondaryContainer }}
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Contact Section */}
              <div className="px-6 py-5" style={{ borderTop: `1px solid ${C.outlineVariant}30` }}>
                <h4
                  className="text-[11px] font-bold uppercase tracking-[0.1em] mb-4"
                  style={{ color: C.outline }}
                >
                  Contact Information
                </h4>
                <div className="space-y-3">
                  {(p.email_addresses || []).map((e: any, i: number) => (
                    <div
                      key={`email-${i}`}
                      className="flex items-center gap-3 p-3 rounded-xl"
                      style={{ background: C.surfaceContainerLow }}
                    >
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                        style={{ background: C.surfaceContainerLowest, boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}
                      >
                        <Mail className="w-4 h-4" style={{ color: C.outline }} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.08em]" style={{ color: C.outline }}>Email</p>
                        <p className="text-[13px] font-medium truncate" style={{ color: C.onSurface }}>{e.value}</p>
                      </div>
                    </div>
                  ))}
                  {(p.phone_numbers || []).map((ph: any, i: number) => (
                    <div
                      key={`phone-${i}`}
                      className="flex items-center gap-3 p-3 rounded-xl"
                      style={{ background: C.surfaceContainerLow }}
                    >
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                        style={{ background: C.surfaceContainerLowest, boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}
                      >
                        <Phone className="w-4 h-4" style={{ color: C.outline }} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.08em]" style={{ color: C.outline }}>Phone</p>
                        <p className="text-[13px] font-medium truncate" style={{ color: C.onSurface }}>{ph.value}</p>
                      </div>
                    </div>
                  ))}
                  {linkedInUrl && (
                    <div
                      className="flex items-center gap-3 p-3 rounded-xl"
                      style={{ background: C.surfaceContainerLow }}
                    >
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                        style={{ background: C.surfaceContainerLowest, boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}
                      >
                        <ExternalLink className="w-4 h-4" style={{ color: C.outline }} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.08em]" style={{ color: C.outline }}>LinkedIn</p>
                        <a
                          href={linkedInUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[13px] font-medium hover:underline truncate block"
                          style={{ color: C.primary }}
                        >
                          LinkedIn Profile
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Location Section */}
              {(p.address?.city || p.address?.state || p.address?.country) && (
                <div className="px-6 py-5" style={{ borderTop: `1px solid ${C.outlineVariant}30` }}>
                  <h4
                    className="text-[11px] font-bold uppercase tracking-[0.1em] mb-4"
                    style={{ color: C.outline }}
                  >
                    Current Location
                  </h4>
                  {/* Map placeholder */}
                  <div className="relative rounded-xl overflow-hidden mb-4" style={{ height: 140 }}>
                    <div
                      className="absolute inset-0"
                      style={{
                        background: `linear-gradient(135deg, ${C.surfaceContainerHigh} 0%, ${C.surfaceContainer} 50%, ${C.surfaceContainerLow} 100%)`,
                      }}
                    />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <MapPin className="w-8 h-8" style={{ color: C.outline, opacity: 0.3 }} />
                    </div>
                    {/* Gradient overlay at bottom */}
                    <div
                      className="absolute bottom-0 left-0 right-0 h-16"
                      style={{ background: `linear-gradient(to top, ${C.surfaceContainerLowest}, transparent)` }}
                    />
                    {/* City label overlay */}
                    {(p.address?.city || p.address?.state) && (
                      <div className="absolute bottom-3 left-4">
                        <p className="text-[13px] font-bold" style={{ color: C.onSurface }}>
                          {[p.address?.city, p.address?.state].filter(Boolean).join(', ')}
                        </p>
                      </div>
                    )}
                  </div>
                  {/* State / Country split */}
                  <div className="grid grid-cols-2 gap-3">
                    {p.address?.state && (
                      <div
                        className="p-3 rounded-xl"
                        style={{ background: C.surfaceContainerLow }}
                      >
                        <p className="text-[10px] font-semibold uppercase tracking-[0.08em]" style={{ color: C.outline }}>State</p>
                        <p className="text-[13px] font-medium mt-0.5" style={{ color: C.onSurface }}>{p.address.state}</p>
                      </div>
                    )}
                    {p.address?.country && (
                      <div
                        className="p-3 rounded-xl"
                        style={{ background: C.surfaceContainerLow }}
                      >
                        <p className="text-[10px] font-semibold uppercase tracking-[0.08em]" style={{ color: C.outline }}>Country</p>
                        <p className="text-[13px] font-medium mt-0.5" style={{ color: C.onSurface }}>
                          {countryFlag(p.address.country)} {p.address.country}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Raw API Response Section */}
              <div className="px-6 py-5" style={{ borderTop: `1px solid ${C.outlineVariant}30` }}>
                <button
                  onClick={() => setRawOpen(!rawOpen)}
                  className="flex items-center gap-2.5 w-full text-left"
                  style={{ color: C.outline }}
                >
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{ background: C.surfaceContainer }}
                  >
                    <Code2 className="w-4 h-4" style={{ color: C.outline }} />
                  </div>
                  <span className="text-[11px] font-bold uppercase tracking-[0.1em] flex-1">
                    Raw API Response
                  </span>
                  <ChevronRight
                    className="w-4 h-4 transition-transform duration-200"
                    style={{ transform: rawOpen ? 'rotate(90deg)' : 'none' }}
                  />
                </button>
                {rawOpen && (
                  <pre
                    className="mt-4 p-4 rounded-xl text-[11px] font-mono overflow-x-auto max-h-[400px] overflow-y-auto leading-relaxed"
                    style={{ background: C.surfaceContainer, color: C.onSurface }}
                  >
                    {JSON.stringify(p, null, 2)}
                  </pre>
                )}
              </div>
            </div>

            {/* Footer */}
            <div
              className="px-6 py-4 shrink-0 flex items-center gap-3"
              style={{ borderTop: `1px solid ${C.outlineVariant}`, background: C.surface }}
            >
              <button
                className="flex-1 py-3 rounded-xl text-[13px] font-bold text-white flex items-center justify-center gap-2.5 transition-all hover:brightness-110 active:scale-[0.98]"
                style={{ background: C.primary, boxShadow: '0 4px 14px rgba(0,93,172,0.25)' }}
              >
                <Download className="w-4 h-4" />
                Generate PDF Report
              </button>
              <button
                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors hover:bg-black/5"
                style={{ border: `1px solid ${C.outlineVariant}`, background: C.surfaceContainerLowest }}
              >
                <Share2 className="w-4 h-4" style={{ color: C.onSurfaceVariant }} />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ─── Cookie Import Dialog ─────────────────────────────── */

function CookieImportDialog({
  connectionId, onImported, onClose,
}: { connectionId: string; onImported: () => void; onClose: () => void; }) {
  const [cookieJson, setCookieJson] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleImport = async () => {
    setError(null);
    let cookies: any[];
    try {
      cookies = JSON.parse(cookieJson);
      if (!Array.isArray(cookies)) throw new Error('Must be a JSON array');
    } catch { setError('Invalid JSON. Paste the cookie array from your browser.'); return; }

    setSubmitting(true);
    try {
      const res = await fetch(`${BASE_URL}/ats/connections/${connectionId}/import-cookies`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cookies }) });
      const json = await res.json();
      if (json.data?.success) { onImported(); } else { setError(json.error || json.message || 'Import failed'); }
    } catch (err: any) { setError(err.message); }
    finally { setSubmitting(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative rounded-2xl border shadow-2xl max-w-lg w-full mx-4 p-6" style={{ background: C.surfaceContainerLowest, borderColor: `${C.outlineVariant}20` }}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-extrabold tracking-tight" style={{ color: C.onSurface }}>Import Browser Session</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-black/5"><X className="w-4 h-4" style={{ color: C.outline }} /></button>
        </div>
        <div className="text-[13px] mb-4 space-y-2" style={{ color: C.onSurfaceVariant }}>
          <p><strong style={{ color: C.onSurface }}>Step 1:</strong> Log into JobDiva in your browser normally.</p>
          <p><strong style={{ color: C.onSurface }}>Step 2:</strong> Open DevTools (F12) &rarr; Console &rarr; paste this:</p>
          <pre className="p-3 rounded-xl text-[11px] font-mono overflow-x-auto" style={{ background: C.surfaceContainerLow, color: C.onSurface }}>
{`JSON.stringify(
  document.cookie.split('; ').map(c => {
    const [n,...v] = c.split('=');
    return { name: n, value: v.join('='),
      domain: location.hostname, path: '/' };
  })
)`}
          </pre>
          <p><strong style={{ color: C.onSurface }}>Step 3:</strong> Copy the output and paste below:</p>
        </div>
        {error && <div className="mb-3 p-3 rounded-xl text-[13px] font-medium" style={{ background: '#ffdad6', color: C.error }}>{error}</div>}
        <textarea value={cookieJson} onChange={e => setCookieJson(e.target.value)}
          placeholder='[{"name":"JSESSIONID","value":"abc123","domain":"www2.jobdiva.com","path":"/"}]'
          rows={4} className="w-full px-4 py-3 rounded-xl text-[12px] font-mono border outline-none mb-3 resize-none focus:ring-2 focus:ring-blue-500/20"
          style={{ background: C.surface, borderColor: `${C.outlineVariant}40`, color: C.onSurface }} />
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-[13px] font-medium" style={{ color: C.onSurfaceVariant }}>Cancel</button>
          <button onClick={handleImport} disabled={submitting || !cookieJson.trim()}
            className="px-5 py-2 rounded-lg text-[13px] font-bold text-white disabled:opacity-40 transition-all hover:brightness-110"
            style={{ background: C.primary }}>
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Import Cookies'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── CAPTCHA Dialog ───────────────────────────────────── */

function CaptchaDialog({
  connectionId, captchaImage, onSolved, onClose,
}: { connectionId: string; captchaImage: string | null; onSolved: () => void; onClose: () => void; }) {
  const [solution, setSolution] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [image, setImage] = useState(captchaImage);

  const handleSubmit = async () => {
    if (!solution.trim()) return;
    setSubmitting(true); setError(null);
    try {
      const res = await fetch(`${BASE_URL}/ats/connections/${connectionId}/captcha`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ solution: solution.trim() }) });
      const json = await res.json();
      const data = json.data || json;
      if (data.success) { onSolved(); }
      else { setError(data.message || 'Incorrect CAPTCHA'); if (data.captcha_image) setImage(data.captcha_image); setSolution(''); }
    } catch (err: any) { setError(err.message); }
    finally { setSubmitting(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative rounded-2xl border shadow-2xl max-w-md w-full mx-4 p-6" style={{ background: C.surfaceContainerLowest, borderColor: `${C.outlineVariant}20` }}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-extrabold" style={{ color: C.onSurface }}>CAPTCHA Required</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-black/5"><X className="w-4 h-4" style={{ color: C.outline }} /></button>
        </div>
        <p className="text-[13px] mb-4" style={{ color: C.onSurfaceVariant }}>Solve the CAPTCHA to continue with browser mode.</p>
        {image && <div className="mb-4 rounded-xl overflow-hidden border" style={{ borderColor: `${C.outlineVariant}20` }}><img src={image} alt="CAPTCHA" className="w-full" /></div>}
        {error && <div className="mb-3 p-3 rounded-xl text-[13px] font-medium" style={{ background: '#ffdad6', color: C.error }}>{error}</div>}
        <div className="flex gap-2">
          <input type="text" value={solution} onChange={e => setSolution(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSubmit()} placeholder="Enter CAPTCHA text..." autoFocus
            className="flex-1 px-4 py-2.5 rounded-lg text-sm border outline-none focus:ring-2 focus:ring-blue-500/20"
            style={{ background: C.surface, borderColor: `${C.outlineVariant}40`, color: C.onSurface }} />
          <button onClick={handleSubmit} disabled={submitting || !solution.trim()}
            className="px-5 py-2.5 rounded-lg text-sm font-bold text-white disabled:opacity-40"
            style={{ background: C.primary }}>
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Submit'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   MAIN COMPONENT — Material 3 / Stitch Design System
   ═══════════════════════════════════════════════════════════ */

const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  active: { bg: '#d1fae5', text: '#065f46' },
  interviewing: { bg: '#dbeafe', text: C.primary },
  screening: { bg: '#fef3c7', text: '#92400e' },
  new: { bg: C.surfaceContainerHigh, text: C.onSurfaceVariant },
  hired: { bg: '#d1fae5', text: '#065f46' },
};

const AVATAR_COLORS = [
  { bg: `${C.primary}15`, text: C.primary },
  { bg: '#565e7118', text: '#565e71' },
  { bg: '#505d7118', text: '#505d71' },
  { bg: `${C.success}15`, text: C.success },
];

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
  const [showJsonPanel, setShowJsonPanel] = useState(false);
  const [activeTab, setActiveTab] = useState('Dashboard');

  const handleSearch = useCallback(async () => {
    if (!query.trim()) return;
    const connId = mode === 'browser' ? (selectedAts.browserConnectionId || selectedAts.connectionId) : selectedAts.connectionId;
    if (!connId) { setError(`${selectedAts.name} is not connected yet.`); return; }
    setLoading(true); setError(null); setResults([]); setDuration(null); setOpenProfileId(null);
    const start = performance.now();
    try {
      const params = new URLSearchParams({ connection_id: connId, query: query.trim() });
      const res = await fetch(`${BASE_URL}/ats/${searchType}/search?${params}`);
      const elapsed = Math.round(performance.now() - start);
      setDuration(elapsed);
      if (!res.ok) { const err = await res.json().catch(() => ({ message: res.statusText })); throw new Error(err.message || `Error ${res.status}`); }
      const json = await res.json();
      setResults(json.data || []);
    } catch (err: any) { setDuration(Math.round(performance.now() - start)); setError(err.message || 'Search failed'); }
    finally { setLoading(false); }
  }, [query, selectedAts, searchType, mode]);

  const handleKeyDown = (e: React.KeyboardEvent) => { if (e.key === 'Enter') handleSearch(); };

  const handleBrowserConnect = useCallback(async () => {
    const connId = selectedAts.browserConnectionId;
    if (!connId) return;
    setBrowserConnecting(true); setError(null);
    try {
      const res = await fetch(`${BASE_URL}/ats/connections/${connId}/test`, { method: 'POST' });
      const json = await res.json(); const data = json.data || json;
      if (data.captcha_required) { setCaptcha({ connectionId: connId, image: data.captcha_image }); }
      else if (data.success) { setError(null); }
      else { setError(`Browser connect failed: ${data.message}`); }
    } catch (err: any) { setError(err.message); }
    finally { setBrowserConnecting(false); }
  }, [selectedAts]);

  const activeConnId = mode === 'browser' ? (selectedAts.browserConnectionId || selectedAts.connectionId) : selectedAts.connectionId;

  const jsonResponseData = results.length > 0
    ? { status: 200, data: results, count: results.length, provider: selectedAts.name, mode, duration_ms: duration }
    : error ? { status: 400, error, provider: selectedAts.name } : null;

  return (
    <div className="flex min-h-screen overflow-hidden" style={{ fontFamily: "'Manrope', sans-serif", background: C.surface, color: C.onSurface }}>

      {/* ═══ Sidebar ═══ */}
      <aside className="fixed left-0 top-0 h-screen w-64 flex flex-col py-6 z-50" style={{ background: C.sidebar }}>
        {/* Logo */}
        <div className="px-6 mb-8 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center overflow-hidden" style={{ background: C.primaryContainer }}>
            <span className="text-white text-xs font-extrabold">TB</span>
          </div>
          <div>
            <h1 className="text-white font-extrabold text-lg tracking-tight">TalBridge</h1>
            <p className="text-[10px] font-semibold uppercase tracking-[0.15em]" style={{ color: C.sidebarText, opacity: 0.7 }}>
              ATS Providers
            </p>
          </div>
        </div>

        {/* Provider Nav */}
        <nav className="flex-1 overflow-y-auto space-y-1 px-3" style={{ scrollbarWidth: 'none' }}>
          {ATS_LIST.map((ats) => {
            const isActive = selectedAts.id === ats.id;
            return (
              <button
                key={ats.id}
                onClick={() => { setSelectedAts(ats); setMode(ats.modes[0]); setResults([]); setError(null); setDuration(null); setOpenProfileId(null); }}
                className="w-full flex items-center px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] transition-all text-left"
                style={{
                  background: isActive ? `${C.primaryContainer}26` : 'transparent',
                  color: isActive ? C.sidebarActive : C.sidebarText,
                  borderLeft: isActive ? `4px solid ${C.primaryContainer}` : '4px solid transparent',
                  opacity: isActive ? 1 : 0.7,
                  transform: isActive ? 'scale(0.95)' : 'scale(1)',
                }}
                onMouseOver={e => { if (!isActive) { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; e.currentTarget.style.opacity = '1'; } }}
                onMouseOut={e => { if (!isActive) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.opacity = '0.7'; } }}
              >
                {ats.name}
              </button>
            );
          })}
        </nav>

        {/* Add Provider */}
        <div className="px-4 mt-6">
          <button
            className="w-full flex items-center justify-center gap-2 py-3 rounded-lg text-white font-bold text-xs uppercase tracking-wider transition-colors"
            style={{ background: C.primary, boxShadow: '0 4px 14px rgba(0,0,0,0.2)' }}
            onMouseOver={e => e.currentTarget.style.background = '#004786'}
            onMouseOut={e => e.currentTarget.style.background = C.primary}
          >
            <Plus className="w-4 h-4" />
            Add Provider
          </button>
        </div>
      </aside>

      {/* ═══ Main Content ═══ */}
      <main className="ml-64 flex-1 flex flex-col h-screen relative" style={{ background: C.surface }}>

        {/* Top Nav */}
        <header className="h-16 w-full flex items-center justify-between px-8 z-40 shrink-0" style={{ background: C.surface }}>
          <nav className="flex items-center gap-6">
            {['Dashboard', 'Documentation', 'API Keys', 'Logs'].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className="text-sm font-medium tracking-tight transition-colors pb-1"
                style={{
                  color: activeTab === tab ? C.primaryContainer : '#5f6368',
                  borderBottom: activeTab === tab ? `2px solid ${C.primaryContainer}` : '2px solid transparent',
                }}
              >
                {tab}
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-4">
            {/* Mode toggle + browser buttons */}
            {mode === 'browser' && selectedAts.browserConnectionId && (
              <>
                <button onClick={handleBrowserConnect} disabled={browserConnecting}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all disabled:opacity-40"
                  style={{ background: '#d1fae515', color: C.success }}>
                  {browserConnecting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Globe className="w-3 h-3" />}
                  Auto Login
                </button>
                <button onClick={() => setShowCookieImport(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all"
                  style={{ background: `${C.primary}10`, color: C.primary }}>
                  <Key className="w-3 h-3" /> Import Session
                </button>
              </>
            )}
            <button
              onClick={() => setShowJsonPanel(!showJsonPanel)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all"
              style={{
                background: showJsonPanel ? `${C.primary}10` : 'transparent',
                color: showJsonPanel ? C.primary : '#5f6368',
              }}
            >
              <Code2 className="w-3.5 h-3.5" /> JSON
            </button>
            <button className="p-2 rounded-full transition-colors" style={{ color: '#5f6368' }}
              onMouseOver={e => e.currentTarget.style.background = C.surfaceContainerLow}
              onMouseOut={e => e.currentTarget.style.background = 'transparent'}>
              <Bell className="w-5 h-5" />
            </button>
            <button className="p-2 rounded-full transition-colors" style={{ color: '#5f6368' }}
              onMouseOver={e => e.currentTarget.style.background = C.surfaceContainerLow}
              onMouseOut={e => e.currentTarget.style.background = 'transparent'}>
              <Settings className="w-5 h-5" />
            </button>
            <div className="h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold"
              style={{ background: C.surfaceContainerHigh, color: C.onSurfaceVariant, border: `1px solid ${C.outlineVariant}30` }}>
              T
            </div>
          </div>
        </header>

        {/* Dynamic Content */}
        <section className="flex-1 overflow-y-auto p-8 space-y-6" style={{ background: C.surfaceContainerLow }}>

          {/* Page Header */}
          <div className="flex items-end justify-between">
            <div>
              <div className="flex items-center gap-3 mb-1">
                <h2 className="text-3xl font-extrabold tracking-tighter" style={{ color: C.sidebar }}>
                  {selectedAts.name}
                </h2>
                {selectedAts.status === 'live' && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider"
                    style={{ background: '#d1fae5', color: '#065f46' }}>
                    <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: '#10b981' }} />
                    LIVE
                  </span>
                )}
              </div>
              <p className="text-sm font-medium" style={{ color: C.onSurfaceVariant }}>
                {selectedAts.status === 'live'
                  ? `Active synchronization with ${selectedAts.name} ATS instance.`
                  : `${selectedAts.name} connector coming soon.`}
              </p>
            </div>

            {/* API / Browser Toggle */}
            <div className="p-1 rounded-lg flex items-center" style={{ background: C.surfaceContainerHigh, boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
              {selectedAts.modes.map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className="px-4 py-1.5 text-xs font-bold tracking-[0.12em] uppercase transition-all rounded-md"
                  style={{
                    background: mode === m ? C.surfaceContainerLowest : 'transparent',
                    color: mode === m ? C.primary : C.onSurfaceVariant,
                    boxShadow: mode === m ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                  }}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Bento Filter Bar */}
          <div className="grid grid-cols-12 gap-4">
            <div className="col-span-8 p-4 rounded-xl flex items-center gap-3"
              style={{ background: C.surfaceContainerLowest, boxShadow: '0 1px 3px rgba(0,0,0,0.04)', border: `1px solid ${C.outlineVariant}18` }}>
              <Search className="w-5 h-5" style={{ color: C.outline }} />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={`Search ${searchType} by name, skill, or ID...`}
                disabled={selectedAts.status !== 'live'}
                className="bg-transparent border-none focus:ring-0 outline-none text-sm w-full font-medium"
                style={{ color: C.onSurface }}
              />
            </div>
            <div
              className="col-span-2 p-4 rounded-xl flex items-center justify-between cursor-pointer transition-colors"
              style={{ background: C.surfaceContainerLowest, boxShadow: '0 1px 3px rgba(0,0,0,0.04)', border: `1px solid ${C.outlineVariant}18` }}
              onMouseOver={e => e.currentTarget.style.background = C.surfaceContainer}
              onMouseOut={e => e.currentTarget.style.background = C.surfaceContainerLowest}
            >
              <span className="text-xs font-bold uppercase tracking-[0.12em]" style={{ color: C.onSurfaceVariant }}>
                {searchType}
              </span>
              <ChevronRight className="w-4 h-4 rotate-90" style={{ color: C.outline }} />
            </div>
            <button
              onClick={handleSearch}
              disabled={loading || !query.trim() || selectedAts.status !== 'live'}
              className="col-span-2 p-4 rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-40 text-white"
              style={{ background: C.primary, boxShadow: '0 4px 14px rgba(0,93,172,0.2)' }}
              onMouseOver={e => { if (!loading) e.currentTarget.style.filter = 'brightness(1.1)'; }}
              onMouseOut={e => e.currentTarget.style.filter = 'none'}
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ListFilter className="w-4 h-4" />}
              <span className="text-xs font-bold uppercase tracking-wider">
                {loading ? 'Searching' : 'Search'}
              </span>
            </button>
          </div>

          {/* Entity type pills */}
          <div className="flex items-center gap-2">
            {(['candidates', 'jobs', 'companies'] as const).map((type) => (
              <button
                key={type}
                onClick={() => { setSearchType(type); setResults([]); setError(null); setOpenProfileId(null); }}
                className="px-3.5 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider transition-all"
                style={{
                  background: searchType === type ? `${C.primary}12` : C.surfaceContainerLowest,
                  color: searchType === type ? C.primary : C.onSurfaceVariant,
                  border: `1px solid ${searchType === type ? `${C.primary}30` : `${C.outlineVariant}20`}`,
                }}
              >
                {type}
              </button>
            ))}
          </div>

          {/* Error */}
          {error && (
            <div className="flex items-start gap-3 p-5 rounded-xl" style={{ background: '#fef2f2', border: '1px solid #fecaca' }}>
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" style={{ color: C.error }} />
              <div>
                <p className="text-sm font-bold" style={{ color: C.error }}>Search failed</p>
                <p className="text-[13px] mt-0.5" style={{ color: C.onSurfaceVariant }}>{error}</p>
              </div>
            </div>
          )}

          {/* Loading */}
          {loading && (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-6 h-6 animate-spin" style={{ color: C.primary }} />
              <span className="ml-3 text-sm font-medium" style={{ color: C.onSurfaceVariant }}>Searching {selectedAts.name}...</span>
            </div>
          )}

          {/* Empty state */}
          {!loading && !error && results.length === 0 && !duration && (
            <div className="rounded-xl overflow-hidden" style={{ background: C.surfaceContainerLowest, boxShadow: '0 1px 3px rgba(0,0,0,0.04)', border: `1px solid ${C.outlineVariant}18` }}>
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <Search className="w-10 h-10 mb-4" style={{ color: C.outlineVariant }} />
                <h3 className="text-base font-extrabold mb-1 tracking-tight" style={{ color: C.onSurface }}>Search {selectedAts.name}</h3>
                <p className="text-sm max-w-sm" style={{ color: C.onSurfaceVariant }}>
                  {selectedAts.status === 'live'
                    ? 'Enter a name to search, or use "Java and Oracle" for multi-skill queries.'
                    : `${selectedAts.name} connector is not yet available.`}
                </p>
              </div>
            </div>
          )}

          {/* No results */}
          {!loading && !error && results.length === 0 && duration !== null && (
            <div className="text-center py-12">
              <p className="text-sm font-medium" style={{ color: C.onSurfaceVariant }}>No {searchType} found for "{query}"</p>
            </div>
          )}

          {/* ─── Data Table ─── */}
          {results.length > 0 && !loading && (
            <div className="rounded-xl overflow-hidden" style={{ background: C.surfaceContainerLowest, boxShadow: '0 1px 3px rgba(0,0,0,0.04)', border: `1px solid ${C.outlineVariant}18` }}>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr style={{ background: `${C.surfaceContainerLow}80` }}>
                      <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: C.onSurfaceVariant }}>Candidate Name</th>
                      <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: C.onSurfaceVariant }}>Status</th>
                      <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: C.onSurfaceVariant }}>Email Address</th>
                      <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: C.onSurfaceVariant }}>Phone</th>
                      <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: C.onSurfaceVariant }}>Location</th>
                      <th className="px-6 py-4 text-right"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.map((item: any, idx: number) => {
                      const displayName = item.first_name
                        ? `${item.first_name} ${item.last_name}`.trim()
                        : item.title || item.name || `ID: ${item.remote_id}`;
                      const initials = item.first_name
                        ? `${item.first_name[0]}${(item.last_name || '')[0] || ''}`.toUpperCase()
                        : displayName.substring(0, 2).toUpperCase();
                      const email = item.email_addresses?.[0]?.value || '\u2014';
                      const phone = item.phone_numbers?.[0]?.value || '\u2014';
                      const city = item.address?.city ? `${item.address.city}${item.address.state ? ', ' + item.address.state : ''}` : '\u2014';
                      const status = (item.status || 'active').toLowerCase();
                      const statusStyle = STATUS_COLORS[status] || STATUS_COLORS.active;
                      const avatarStyle = AVATAR_COLORS[idx % AVATAR_COLORS.length];

                      return (
                        <tr
                          key={item.remote_id}
                          className="group cursor-pointer transition-colors"
                          style={{ borderTop: `1px solid ${C.surfaceContainerHigh}60` }}
                          onClick={() => setOpenProfileId(item.remote_id)}
                          onMouseOver={(e) => e.currentTarget.style.background = C.surfaceContainerLow}
                          onMouseOut={(e) => e.currentTarget.style.background = 'transparent'}
                        >
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded flex items-center justify-center text-xs font-bold"
                                style={{ background: avatarStyle.bg, color: avatarStyle.text }}>
                                {initials}
                              </div>
                              <span className="text-sm font-bold" style={{ color: C.onSurface }}>{displayName}</span>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <span className="px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider"
                              style={{ background: statusStyle.bg, color: statusStyle.text }}>
                              {status}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-sm font-medium" style={{ color: C.onSurfaceVariant }}>{email}</td>
                          <td className="px-6 py-4 text-sm font-medium" style={{ color: C.onSurfaceVariant }}>{phone}</td>
                          <td className="px-6 py-4 text-sm font-medium" style={{ color: C.onSurfaceVariant }}>{city}</td>
                          <td className="px-6 py-4 text-right">
                            <button
                              className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded"
                              style={{ color: C.outline }}
                              onMouseOver={e => e.currentTarget.style.background = C.surfaceContainerHigh}
                              onMouseOut={e => e.currentTarget.style.background = 'transparent'}
                              onClick={(e) => { e.stopPropagation(); }}
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Table footer / pagination */}
              <div className="p-4 flex items-center justify-between" style={{ background: `${C.surfaceContainerLow}50`, borderTop: `1px solid ${C.outlineVariant}18` }}>
                <span className="text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: C.outline }}>
                  Showing {results.length} of {results.length} {searchType}
                </span>
                {duration !== null && (
                  <span className="text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: C.outline }}>
                    {duration}ms
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Performance Stats Grid */}
          <div className="grid grid-cols-4 gap-4">
            {[
              { label: 'Sync Latency', value: duration !== null ? `${duration}ms` : '—', icon: <Zap className="w-4 h-4" style={{ color: C.success }} /> },
              { label: 'Queue Size', value: '0', icon: <List className="w-4 h-4" style={{ color: C.outline }} /> },
              { label: 'Success Rate', value: error ? '0%' : (results.length > 0 ? '100%' : '99.9%'), icon: <CircleCheck className="w-4 h-4" style={{ color: C.primary }} /> },
              { label: 'Last Update', value: duration !== null ? 'Just now' : '—', icon: <History className="w-4 h-4" style={{ color: C.outline }} /> },
            ].map((stat) => (
              <div key={stat.label} className="p-5 rounded-xl"
                style={{ background: C.surfaceContainerLowest, border: `1px solid ${C.outlineVariant}18`, boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] mb-1" style={{ color: C.outline }}>{stat.label}</p>
                <div className="flex items-center justify-between">
                  <span className="text-2xl font-extrabold tracking-tight" style={{ color: C.sidebar }}>{stat.value}</span>
                  {stat.icon}
                </div>
              </div>
            ))}
          </div>

        </section>
      </main>

      {/* ═══ JSON Panel (overlay on right) ═══ */}
      {showJsonPanel && (
        <div className="fixed right-0 top-0 w-[380px] h-screen z-40 flex flex-col shadow-2xl"
          style={{ background: '#1a1b2e', borderLeft: `1px solid ${C.outlineVariant}20` }}>
          <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            <h3 className="text-[11px] font-bold uppercase tracking-[0.15em]" style={{ color: '#9194a4' }}>JSON Response</h3>
            <button onClick={() => setShowJsonPanel(false)} className="w-6 h-6 rounded flex items-center justify-center hover:bg-white/5">
              <X className="w-3.5 h-3.5" style={{ color: '#6b6985' }} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-5">
            {jsonResponseData ? (
              <pre className="text-[11px] font-mono leading-relaxed whitespace-pre-wrap break-all" style={{ color: '#93c5fd' }}>
                {JSON.stringify(jsonResponseData, null, 2)}
              </pre>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <Code2 className="w-8 h-8 mb-3" style={{ color: '#4b5975' }} />
                <p className="text-[12px]" style={{ color: '#4b5975' }}>Execute a search to see the JSON response</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* FAB */}
      <button
        className="fixed bottom-8 right-8 w-14 h-14 rounded-full text-white flex items-center justify-center transition-transform hover:scale-105 z-50"
        style={{ background: C.primary, boxShadow: '0 8px 24px rgba(0,93,172,0.4)' }}
      >
        <Plus className="w-6 h-6" />
      </button>

      {/* ═══ Dialogs ═══ */}
      {openProfileId && (selectedAts.connectionId || selectedAts.browserConnectionId) && (
        <ProfilePanel candidateId={openProfileId} connectionId={activeConnId || selectedAts.connectionId || ''} onClose={() => setOpenProfileId(null)} />
      )}
      {showCookieImport && selectedAts.browserConnectionId && (
        <CookieImportDialog connectionId={selectedAts.browserConnectionId} onImported={() => { setShowCookieImport(false); setError(null); }} onClose={() => setShowCookieImport(false)} />
      )}
      {captcha && (
        <CaptchaDialog connectionId={captcha.connectionId} captchaImage={captcha.image} onSolved={() => { setCaptcha(null); setError(null); }} onClose={() => setCaptcha(null)} />
      )}
    </div>
  );
}
