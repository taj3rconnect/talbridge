import { useEffect, useState } from 'react';
import { Globe, Check, X, Wifi, Monitor } from 'lucide-react';
import { api } from '../lib/api';

const PROVIDER_DATA: Record<string, { color: string; desc: string }> = {
  jobdiva: { color: '#2563EB', desc: 'Enterprise staffing ATS with BI reporting. API + Browser support.' },
  ceipal: { color: '#7C3AED', desc: 'Cloud-based staffing and recruitment platform. API connector planned.' },
  bullhorn: { color: '#FF6B35', desc: 'Market-leading staffing CRM/ATS with OAuth2. Connector planned.' },
  greenhouse: { color: '#3B9C39', desc: 'Modern recruiting platform with webhooks. Connector planned.' },
  lever: { color: '#4B6BFB', desc: 'Talent acquisition suite for growing companies. Connector planned.' },
  icims: { color: '#0078D4', desc: 'Enterprise talent cloud platform. Browser connector planned.' },
  smartrecruiters: { color: '#00B2A9', desc: 'Enterprise hiring success platform. Connector planned.' },
  jazzhr: { color: '#FF4F00', desc: 'Small business recruiting software. Connector planned.' },
};

const CAPABILITIES = [
  'List Candidates', 'Get Candidate', 'Search Candidates',
  'List Jobs', 'Get Job', 'Search Jobs',
  'List Companies', 'Get Company', 'Search Companies',
  'List Users', 'Get User',
  'List Activities', 'Create Activity',
  'List Applications',
  'Passthrough',
  'Incremental Sync',
];

const JD_API_CAPS = [true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true];
const JD_BROWSER_CAPS = [true, true, true, true, true, true, true, false, true, false, false, true, true, false, false, false];

export function Providers() {
  const [providers, setProviders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedProvider, setSelectedProvider] = useState<string>('jobdiva');

  useEffect(() => {
    api.listProviders().then((r) => { setProviders(r.data || []); setLoading(false); }).catch(() => setLoading(false));
  }, []);

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>Providers</h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>Supported ATS providers and their capabilities</p>
      </div>

      {/* Provider Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-10 stagger-children">
        {Object.entries(PROVIDER_DATA).map(([id, data]) => {
          const isLive = providers.some((p) => p.id === id);
          return (
            <button
              key={id}
              onClick={() => setSelectedProvider(id)}
              className={`p-5 rounded-xl border text-left transition-all hover:shadow-md ${
                selectedProvider === id ? 'ring-2 ring-accent' : ''
              }`}
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)' }}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ background: data.color + '15' }}>
                  <Globe className="w-5 h-5" style={{ color: data.color }} />
                </div>
                <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                  isLive ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'
                }`}>
                  {isLive ? 'Live' : 'Planned'}
                </span>
              </div>
              <h3 className="font-semibold capitalize mb-1" style={{ color: 'var(--text-primary)' }}>{id}</h3>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-tertiary)' }}>{data.desc}</p>
              {isLive && (
                <div className="flex items-center gap-2 mt-3">
                  <div className="flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded bg-accent/10 text-accent">
                    <Wifi className="w-2.5 h-2.5" /> API
                  </div>
                  <div className="flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded bg-info/10 text-info">
                    <Monitor className="w-2.5 h-2.5" /> Browser
                  </div>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Capability Matrix */}
      {selectedProvider === 'jobdiva' && (
        <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-primary)' }}>
          <div className="px-5 py-4 border-b" style={{ background: 'var(--bg-tertiary)', borderColor: 'var(--border-primary)' }}>
            <h2 className="font-semibold" style={{ color: 'var(--text-primary)' }}>JobDiva — Capability Matrix</h2>
            <p className="text-xs mt-1" style={{ color: 'var(--text-tertiary)' }}>Comparison of API vs Browser connector capabilities</p>
          </div>
          <table className="w-full">
            <thead>
              <tr style={{ background: 'var(--bg-secondary)' }}>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase" style={{ color: 'var(--text-tertiary)' }}>Capability</th>
                <th className="px-5 py-3 text-center text-xs font-semibold uppercase" style={{ color: 'var(--text-tertiary)' }}>
                  <div className="flex items-center justify-center gap-1"><Wifi className="w-3 h-3" /> API Track</div>
                </th>
                <th className="px-5 py-3 text-center text-xs font-semibold uppercase" style={{ color: 'var(--text-tertiary)' }}>
                  <div className="flex items-center justify-center gap-1"><Monitor className="w-3 h-3" /> Browser Track</div>
                </th>
              </tr>
            </thead>
            <tbody>
              {CAPABILITIES.map((cap, i) => (
                <tr key={cap} className="border-t" style={{ borderColor: 'var(--border-primary)' }}>
                  <td className="px-5 py-2.5 text-sm" style={{ color: 'var(--text-primary)' }}>{cap}</td>
                  <td className="px-5 py-2.5 text-center">
                    {JD_API_CAPS[i] ? <Check className="w-4 h-4 text-success mx-auto" /> : <X className="w-4 h-4 text-error/40 mx-auto" />}
                  </td>
                  <td className="px-5 py-2.5 text-center">
                    {JD_BROWSER_CAPS[i] ? <Check className="w-4 h-4 text-success mx-auto" /> : <X className="w-4 h-4 text-error/40 mx-auto" />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selectedProvider !== 'jobdiva' && (
        <div className="rounded-xl border p-12 text-center" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)' }}>
          <Globe className="w-10 h-10 mx-auto mb-4" style={{ color: 'var(--text-tertiary)' }} />
          <h3 className="text-lg font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>Coming Soon</h3>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            The <span className="capitalize font-medium">{selectedProvider}</span> connector is planned for a future release.
          </p>
        </div>
      )}
    </div>
  );
}
