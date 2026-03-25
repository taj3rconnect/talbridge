import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Moon, Sun, Zap, FlaskConical } from 'lucide-react';

export function Landing() {
  const [dark, setDark] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => { const f = () => setScrolled(scrollY > 40); addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f); }, []);

  const d = dark;
  const bg = d ? '#0f172a' : '#f7f9fb';
  const bgAlt = d ? '#1e293b' : '#f2f4f6';
  const cardBg = d ? '#1e293b' : '#ffffff';
  const text = d ? '#f1f5f9' : '#191c1e';
  const sub = d ? '#94a3b8' : '#434656';
  const muted = d ? '#64748b' : '#737688';
  const accent = d ? '#3b82f6' : '#003ec7';
  const accentBg = d ? '#1e3a5f' : '#dde1ff';
  const accentText = d ? '#93c5fd' : '#001452';
  const darkBg = d ? '#1e293b' : '#2d3133';
  const border = d ? '#334155' : '#e2e8f0';

  return (
    <div style={{ background: bg, color: text, fontFamily: "'Inter', sans-serif" }}>
      <style>{`h1,h2,h3{font-family:'Manrope',sans-serif}`}</style>

      {/* ━━━ NAV ━━━ */}
      <nav className="fixed top-0 w-full z-50 transition-all" style={{
        background: d ? (scrolled ? 'rgba(15,23,42,0.9)' : 'transparent') : (scrolled ? 'rgba(255,255,255,0.85)' : 'transparent'),
        backdropFilter: scrolled ? 'blur(12px)' : 'none',
        boxShadow: scrolled && !d ? '0 1px 3px rgba(0,0,0,0.05)' : 'none',
      }}>
        <div className="flex justify-between items-center px-6 py-4 max-w-7xl mx-auto">
          <Link to="/" className="text-xl font-bold tracking-tighter" style={{ color: text }}>TalBridge</Link>
          <div className="hidden md:flex items-center gap-8">
            {[['Features', '#features'], ['API Docs', '/docs'], ['Pricing', '#'], ['Dashboard', '/dashboard'], ['Test', '/test']].map(([l, h]) => (
              h.startsWith('#')
                ? <a key={l} href={h} className="font-bold text-sm tracking-tight transition-colors hover:opacity-70" style={{ color: sub }}>{l}</a>
                : <Link key={l} to={h} className="font-bold text-sm tracking-tight transition-colors hover:opacity-70" style={{ color: sub }}>{l}</Link>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => setDark(!d)} className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: d ? '#334155' : '#f1f5f9' }}>
              {d ? <Sun className="w-4 h-4" style={{ color: '#fbbf24' }} /> : <Moon className="w-4 h-4" style={{ color: '#64748b' }} />}
            </button>
            <Link to="/dashboard" className="px-5 py-2 rounded font-bold text-sm text-white transition active:scale-95" style={{ background: accent }}>Get Started</Link>
          </div>
        </div>
      </nav>

      <main>
        {/* ━━━ HERO — Split layout with code block ━━━ */}
        <section className="pt-32 pb-20 px-6 max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row items-center gap-16">
            <div className="w-full md:w-1/2">
              <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-widest mb-6 inline-block" style={{ background: accentBg, color: accentText }}>
                Infrastructure for Hiring
              </span>
              <h1 className="text-6xl md:text-7xl font-extrabold leading-[1.1] tracking-tighter mb-8" style={{ color: text }}>
                One API for every ATS
              </h1>
              <p className="text-lg leading-relaxed mb-10 max-w-xl" style={{ color: sub }}>
                Normalize candidates, jobs, and applications from 100+ Applicant Tracking Systems into a single, unified data model. Build your integration once, scale forever.
              </p>
              <div className="flex flex-wrap gap-4">
                <Link to="/dashboard" className="px-8 py-4 rounded-lg font-bold shadow-lg transition-all active:scale-95 hover:opacity-90 text-white" style={{ background: d ? '#2563eb' : '#0052ff' }}>
                  Start API Integration
                </Link>
                <Link to="/docs" className="px-8 py-4 rounded-lg font-bold transition-all active:scale-95" style={{ background: d ? '#334155' : '#e0e3e5', color: text }}>
                  View Documentation
                </Link>
              </div>
            </div>
            <div className="w-full md:w-1/2 relative">
              <div className="absolute -inset-4 rounded-3xl blur-2xl -z-10" style={{ background: `linear-gradient(135deg, ${accent}15, transparent)` }} />
              <div className="rounded-xl p-6 shadow-2xl overflow-hidden" style={{ background: darkBg }}>
                <div className="flex gap-2 mb-4">
                  <div className="w-3 h-3 rounded-full" style={{ background: '#ef4444' }} />
                  <div className="w-3 h-3 rounded-full" style={{ background: '#eab308' }} />
                  <div className="w-3 h-3 rounded-full" style={{ background: '#22c55e' }} />
                </div>
                <pre className="text-sm font-mono" style={{ color: d ? '#e2e8f0' : '#eff1f3' }}>
                  <code>{`\n`}<span style={{ color: d ? '#93c5fd' : '#b7c4ff' }}>GET</span>{` /v1/candidates/normalize\n{\n  `}<span style={{ color: d ? '#86efac' : '#b7c4ff' }}>"provider"</span>{`: `}<span style={{ color: d ? '#fca5a5' : '#ffb4a1' }}>"greenhouse"</span>{`,\n  `}<span style={{ color: d ? '#86efac' : '#b7c4ff' }}>"sync_realtime"</span>{`: `}<span style={{ color: d ? '#fca5a5' : '#ffb4a1' }}>true</span>{`,\n  `}<span style={{ color: d ? '#86efac' : '#b7c4ff' }}>"schema"</span>{`: `}<span style={{ color: d ? '#fca5a5' : '#ffb4a1' }}>"talbridge_v2"</span>{`\n}\n\n`}<span style={{ color: '#64748b' }}>// Response: Unified JSON Schema</span></code>
                </pre>
              </div>
            </div>
          </div>
        </section>

        {/* ━━━ PROVIDER LOGOS ━━━ */}
        <section className="py-16" style={{ background: bgAlt }}>
          <div className="max-w-7xl mx-auto px-6">
            <p className="text-center text-xs font-bold uppercase tracking-[0.2em] mb-12" style={{ color: muted }}>
              Trusted Integrations with Leading ATS Providers
            </p>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-8 items-center justify-items-center" style={{ opacity: 0.6 }}>
              {['JobDiva', 'Bullhorn', 'Greenhouse', 'Lever', 'iCIMS', 'SmartRecruiters'].map(n => (
                <span key={n} className="text-2xl font-black tracking-tighter" style={{ color: text }}>{n}</span>
              ))}
            </div>
          </div>
        </section>

        {/* ━━━ FEATURES — 3 cards with bottom border accent ━━━ */}
        <section id="features" className="py-24 px-6 max-w-7xl mx-auto">
          <h2 className="text-4xl font-bold tracking-tight mb-16 text-center" style={{ color: text }}>Built for Enterprise Scalability</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              ['schema', 'Single Unified Schema', 'Map complex data structures from any provider into one consistent, well-documented JSON format.'],
              ['sync', 'Real-time Synchronization', 'Webhooks and polling architecture that keep your data fresh without overwhelming the source APIs.'],
              ['security', 'Enterprise-Grade Reliability', '99.99% uptime SLA with bank-level encryption and full SOC2 Type II compliance standards.'],
            ].map(([icon, title, desc]) => (
              <div key={title} className="p-8 rounded-xl shadow-sm transition-all duration-300 hover:shadow-md" style={{
                background: cardBg,
                borderBottom: `4px solid ${d ? '#1e3a5f' : 'rgba(0,62,199,0.15)'}`,
              }}>
                <div className="w-12 h-12 rounded-lg flex items-center justify-center mb-6 text-xl" style={{ background: accentBg, color: accent }}>
                  {icon === 'schema' ? '⚙' : icon === 'sync' ? '↻' : '🛡'}
                </div>
                <h3 className="text-xl font-bold mb-4" style={{ color: text }}>{title}</h3>
                <p className="leading-relaxed" style={{ color: sub }}>{desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ━━━ HOW IT WORKS — Asymmetric sticky layout ━━━ */}
        <section className="py-24" style={{ background: bgAlt }}>
          <div className="max-w-7xl mx-auto px-6">
            <div className="flex flex-col md:flex-row gap-20 items-start">
              <div className="w-full md:w-1/3 md:sticky md:top-32">
                <h2 className="text-5xl font-bold tracking-tighter leading-tight mb-6" style={{ color: text }}>
                  Ship native integrations in hours, not months.
                </h2>
                <p style={{ color: sub }}>We handle the edge cases, the rate limits, and the API versioning so you don't have to.</p>
              </div>
              <div className="w-full md:w-2/3 space-y-8">
                {[
                  ['01', 'Connect', 'Authenticate with any ATS using our OAuth flow or API keys. We manage the secure storage of credentials.'],
                  ['02', 'Normalize', 'Data is instantly translated into the TalBridge standard. No more custom parsers for every new customer.'],
                  ['03', 'Ship', 'Consume the clean data via our API or sync it directly to your database with our pre-built connectors.'],
                ].map(([n, title, desc]) => (
                  <div key={n} className="group flex gap-8 items-start p-8 rounded-xl shadow-sm transition-transform hover:-translate-y-1" style={{ background: cardBg }}>
                    <div className="text-6xl font-black leading-none" style={{ color: d ? '#1e3a5f' : accentBg }}>{n}</div>
                    <div>
                      <h3 className="text-2xl font-bold mb-3" style={{ color: text }}>{title}</h3>
                      <p className="leading-relaxed" style={{ color: sub }}>{desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ━━━ DARK CTA ━━━ */}
        <section className="max-w-7xl mx-auto px-6 py-24">
          <div className="rounded-3xl p-12 md:p-20 text-center relative overflow-hidden" style={{ background: darkBg }}>
            <div className="absolute top-0 right-0 w-64 h-64 rounded-full blur-[120px] opacity-20 -mr-32 -mt-32" style={{ background: accent }} />
            <div className="relative z-10">
              <h2 className="text-4xl md:text-5xl font-bold text-white mb-8">Ready to ship faster?</h2>
              <p className="text-lg mb-10 max-w-2xl mx-auto" style={{ color: '#94a3b8' }}>
                Join hundreds of high-growth companies using TalBridge to power their hiring infrastructure.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Link to="/dashboard" className="px-10 py-4 rounded-lg font-bold text-lg text-white transition-all hover:scale-105" style={{ background: accent }}>
                  Get Started Free
                </Link>
                <Link to="/test" className="px-10 py-4 rounded-lg font-bold text-lg transition-all hover:opacity-80 flex items-center justify-center gap-2" style={{ border: `1px solid ${d ? '#475569' : '#64748b'}`, color: '#e2e8f0' }}>
                  <FlaskConical className="w-4 h-4" /> ATS Test
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ━━━ FOOTER ━━━ */}
      <footer className="w-full py-12 px-6" style={{ background: d ? '#0b0f1a' : '#f8fafc', borderTop: `1px solid ${border}` }}>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 max-w-7xl mx-auto">
          <div>
            <div className="text-lg font-bold mb-4" style={{ color: text }}>TalBridge</div>
            <p className="text-sm" style={{ color: muted }}>Architectural Precision in API Integration.</p>
          </div>
          {[
            { t: 'Product', links: [['Dashboard', '/dashboard'], ['Providers', '/providers'], ['ATS Test', '/test']] },
            { t: 'Resources', links: [['API Docs', '/docs'], ['Playground', '/playground'], ['API Keys', '/api-keys']] },
            { t: 'Legal', links: [['Privacy', '#'], ['Terms', '#']] },
          ].map(({ t: title, links }) => (
            <div key={title} className="flex flex-col gap-4">
              <div className="font-bold text-sm" style={{ color: text }}>{title}</div>
              {links.map(([l, h]) => <Link key={l} to={h} className="text-sm transition hover:opacity-70" style={{ color: muted }}>{l}</Link>)}
            </div>
          ))}
        </div>
        <div className="max-w-7xl mx-auto mt-12 pt-8" style={{ borderTop: `1px solid ${border}` }}>
          <p className="text-sm" style={{ color: muted }}>&copy; 2026 TalBridge. Unified ATS API Platform.</p>
        </div>
      </footer>
    </div>
  );
}
