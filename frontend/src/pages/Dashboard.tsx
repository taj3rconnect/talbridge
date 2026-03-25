import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search, Bell, Settings, Plus, Server, BarChart3, Cloud,
  TrendingDown, ChevronLeft, ChevronRight, ArrowUpRight,
  Activity, HelpCircle, Layers,
} from 'lucide-react';

/* ─── Color Tokens (Google Stitch / M3) ────────────── */
const C = {
  primary: '#003ec7',
  primaryContainer: '#0052ff',
  surface: '#f7f9fb',
  surfaceLowest: '#ffffff',
  surfaceLow: '#f2f4f6',
  surfaceContainer: '#eceef0',
  surfaceHigh: '#e6e8ea',
  onSurface: '#191c1e',
  onSurfaceVariant: '#434656',
  outline: '#737688',
  outlineVariant: '#c3c5d9',
  error: '#ba1a1a',
  secondary: '#4459a8',
  primaryFixed: '#dde1ff',
  secondaryFixed: '#dde1ff',
  sidebarBg: '#f8f9fb',
};

/* ─── Font helpers ─────────────────────────────────── */
const fontHeading = "'Manrope', 'DM Sans', system-ui, sans-serif";
const fontBody = "'Inter', 'DM Sans', system-ui, sans-serif";
const fontMono = "'IBM Plex Mono', 'Menlo', monospace";

/* ─── Types ────────────────────────────────────────── */
type TabKey = 'dashboard' | 'documentation' | 'api-keys' | 'logs';
type EnvKey = 'production' | 'staging' | 'sandbox' | 'analytics';

const TABS: { key: TabKey; label: string; route?: string }[] = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'documentation', label: 'Documentation', route: '/docs' },
  { key: 'api-keys', label: 'API Keys', route: '/api-keys' },
  { key: 'logs', label: 'Logs', route: '/usage' },
];

const ENV_ITEMS: { key: EnvKey; label: string; icon: React.ReactNode }[] = [
  { key: 'production', label: 'Production', icon: <Cloud className="w-4 h-4" /> },
  { key: 'staging', label: 'Staging', icon: <Server className="w-4 h-4" /> },
  { key: 'sandbox', label: 'Sandbox', icon: <Layers className="w-4 h-4" /> },
  { key: 'analytics', label: 'Analytics', icon: <BarChart3 className="w-4 h-4" /> },
];

/* ─── Static demo data ─────────────────────────────── */
const DEMO_LOGS = [
  { status: 200, method: 'GET', endpoint: '/v1/candidates', provider: 'JobDiva', latency: 124, time: '2:34:12 PM', isError: false },
  { status: 200, method: 'POST', endpoint: '/v1/applications', provider: 'Bullhorn', latency: 231, time: '2:33:58 PM', isError: false },
  { status: 200, method: 'GET', endpoint: '/v1/jobs?limit=50', provider: 'Greenhouse', latency: 98, time: '2:33:41 PM', isError: false },
  { status: 500, method: 'POST', endpoint: '/v1/candidates/sync', provider: 'Lever', latency: 4521, time: '2:33:22 PM', isError: true },
  { status: 200, method: 'PATCH', endpoint: '/v1/candidates/8f2a', provider: 'iCIMS', latency: 187, time: '2:33:05 PM', isError: false },
  { status: 200, method: 'GET', endpoint: '/v1/jobs/analytics', provider: 'Workday', latency: 156, time: '2:32:48 PM', isError: false },
  { status: 200, method: 'GET', endpoint: '/v1/connections', provider: 'TalBridge', latency: 42, time: '2:32:31 PM', isError: false },
  { status: 200, method: 'POST', endpoint: '/v1/webhooks/register', provider: 'SmartRecruiters', latency: 312, time: '2:32:14 PM', isError: false },
  { status: 429, method: 'GET', endpoint: '/v1/candidates?page=12', provider: 'JobDiva', latency: 11, time: '2:31:58 PM', isError: true },
  { status: 200, method: 'GET', endpoint: '/v1/jobs/search', provider: 'Greenhouse', latency: 203, time: '2:31:41 PM', isError: false },
];

const SPARKLINE_BARS = [65, 58, 72, 68, 80, 92, 85, 78, 88, 95, 82, 90];

/* ─── Avatars for Active Conns card ────────────────── */
const AVATAR_COLORS = ['#003ec7', '#4459a8', '#6b7eff', '#0052ff'];

export function Dashboard() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [activeEnv, setActiveEnv] = useState<EnvKey>('production');
  const [methodFilter, setMethodFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const handleTabClick = (tab: TabKey) => {
    if (tab === 'dashboard') {
      setActiveTab('dashboard');
    } else {
      const route = TABS.find(t => t.key === tab)?.route;
      if (route) navigate(route);
    }
  };

  const filteredLogs = DEMO_LOGS.filter(l => {
    if (methodFilter && l.method !== methodFilter) return false;
    if (searchQuery && !l.endpoint.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  const methodBadgeStyle = (m: string): React.CSSProperties => {
    if (m === 'GET') return { background: C.primaryFixed, color: C.primary, border: 'none' };
    if (m === 'POST') return { background: C.secondaryFixed, color: C.secondary, border: 'none' };
    // PATCH, PUT, DELETE = outline variant
    return { background: 'transparent', color: C.onSurfaceVariant, border: `1px solid ${C.outlineVariant}` };
  };

  const statusDotColor = (status: number) => status >= 400 ? C.error : '#16a34a';
  const statusGlow = (status: number) => status >= 400
    ? '0 0 6px rgba(186,26,26,0.5)'
    : '0 0 6px rgba(22,163,74,0.4)';

  return (
    <div className="flex flex-col min-h-screen" style={{ background: C.surface }}>
      {/* ══════════ TOP NAVBAR ══════════ */}
      <header
        className="fixed top-0 left-[240px] right-0 z-30 flex items-center justify-between px-6 h-16"
        style={{
          background: 'rgba(255,255,255,0.80)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          borderBottom: `1px solid ${C.outlineVariant}`,
        }}
      >
        {/* Left: brand + tabs */}
        <div className="flex items-center gap-8 h-full">
          <span
            className="text-[18px] font-extrabold tracking-tight"
            style={{ color: C.onSurface, fontFamily: fontHeading }}
          >
            TalBridge
          </span>

          <nav className="flex items-center gap-1 h-full">
            {TABS.map(tab => (
              <button
                key={tab.key}
                onClick={() => handleTabClick(tab.key)}
                className="relative h-full flex items-center px-3 text-[13px] font-semibold transition-colors"
                style={{
                  color: activeTab === tab.key ? C.primary : C.outline,
                  fontFamily: fontHeading,
                }}
              >
                {tab.label}
                {activeTab === tab.key && (
                  <span
                    className="absolute bottom-0 left-3 right-3 h-[2.5px] rounded-t-full"
                    style={{ background: C.primary }}
                  />
                )}
              </button>
            ))}
          </nav>
        </div>

        {/* Right: search + icons + avatar */}
        <div className="flex items-center gap-4">
          <div className="relative">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4"
              style={{ color: C.outline }}
            />
            <input
              type="text"
              placeholder="Search..."
              className="pl-9 pr-4 py-2 rounded-xl text-[13px] w-52 outline-none"
              style={{
                background: C.surfaceLow,
                color: C.onSurface,
                border: `1px solid ${C.outlineVariant}`,
                fontFamily: fontBody,
              }}
            />
          </div>
          <button
            className="w-9 h-9 rounded-xl flex items-center justify-center transition-colors hover:bg-[#eceef0]"
            title="Notifications"
          >
            <Bell className="w-[18px] h-[18px]" style={{ color: C.onSurfaceVariant }} />
          </button>
          <button
            className="w-9 h-9 rounded-xl flex items-center justify-center transition-colors hover:bg-[#eceef0]"
            title="Settings"
          >
            <Settings className="w-[18px] h-[18px]" style={{ color: C.onSurfaceVariant }} />
          </button>
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center text-[12px] font-bold cursor-pointer"
            style={{ background: C.primaryContainer, color: '#fff' }}
          >
            T
          </div>
        </div>
      </header>

      {/* ══════════ BODY: sidebar + main ══════════ */}
      <div className="flex flex-1 pt-16">
        {/* ──── LEFT SIDEBAR (Environments) ──── */}
        <aside
          className="w-[264px] shrink-0 flex flex-col border-r"
          style={{
            background: C.sidebarBg,
            borderColor: C.outlineVariant,
            minHeight: 'calc(100vh - 64px)',
          }}
        >
          {/* Header */}
          <div className="px-6 pt-7 pb-2">
            <h3
              className="text-[11px] font-bold uppercase tracking-[0.12em]"
              style={{ color: C.outline, fontFamily: fontHeading }}
            >
              Environments
            </h3>
            <p
              className="text-[12px] mt-0.5"
              style={{ color: C.outline, fontFamily: fontBody }}
            >
              Manage API Scopes
            </p>
          </div>

          {/* Env nav items */}
          <div className="px-3 pt-3 space-y-1 flex-1">
            {ENV_ITEMS.map(({ key, label, icon }) => {
              const isActive = activeEnv === key;
              return (
                <button
                  key={key}
                  onClick={() => setActiveEnv(key)}
                  className="flex items-center gap-3 w-full px-4 py-2.5 rounded-xl text-[13px] font-medium transition-all duration-150"
                  style={{
                    background: isActive ? C.surfaceLowest : 'transparent',
                    color: isActive ? C.onSurface : C.onSurfaceVariant,
                    boxShadow: isActive ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                    fontFamily: fontBody,
                  }}
                >
                  <span style={{ color: isActive ? C.primary : C.outline }}>{icon}</span>
                  {label}
                </button>
              );
            })}

            {/* Create New Key */}
            <div className="pt-5">
              <Link
                to="/api-keys"
                className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl text-[13px] font-semibold transition-all duration-200 hover:opacity-90"
                style={{
                  background: C.primary,
                  color: '#fff',
                  fontFamily: fontBody,
                }}
              >
                <Plus className="w-4 h-4" />
                Create New Key
              </Link>
            </div>
          </div>

          {/* Footer links */}
          <div className="px-3 pb-6 space-y-1">
            <a
              href="#"
              className="flex items-center gap-3 px-4 py-2 rounded-xl text-[13px] font-medium transition-colors hover:bg-[#eceef0]"
              style={{ color: C.onSurfaceVariant, fontFamily: fontBody }}
            >
              <HelpCircle className="w-4 h-4" style={{ color: C.outline }} />
              Support
            </a>
            <a
              href="#"
              className="flex items-center gap-3 px-4 py-2 rounded-xl text-[13px] font-medium transition-colors hover:bg-[#eceef0]"
              style={{ color: C.onSurfaceVariant, fontFamily: fontBody }}
            >
              <Activity className="w-4 h-4" style={{ color: C.outline }} />
              Status
            </a>
          </div>
        </aside>

        {/* ──── MAIN CONTENT ──── */}
        <div className="flex-1 min-w-0 overflow-y-auto" style={{ background: C.surface }}>
          <div className="max-w-[1120px] mx-auto px-8 py-8">
            {/* ── Section Header ── */}
            <div className="mb-8">
              <h1
                className="text-3xl font-extrabold tracking-tight"
                style={{ color: C.onSurface, fontFamily: fontHeading }}
              >
                Usage Overview
              </h1>
              <p
                className="text-[14px] mt-1.5 max-w-2xl leading-relaxed"
                style={{ color: C.onSurfaceVariant, fontFamily: fontBody }}
              >
                Real-time infrastructure health and request volume across your unified hiring API endpoints.
              </p>
            </div>

            {/* ── 4-Column Stats Grid ── */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
              {/* Total Requests */}
              <div
                className="rounded-2xl p-5 relative overflow-hidden"
                style={{ background: C.surfaceLowest, border: `1px solid ${C.outlineVariant}` }}
              >
                <div className="flex items-center justify-between mb-1">
                  <span
                    className="text-[11px] font-bold uppercase tracking-[0.08em]"
                    style={{ color: C.outline, fontFamily: fontBody }}
                  >
                    Total Requests
                  </span>
                  <span
                    className="text-[10px] font-bold px-2 py-0.5 rounded-md"
                    style={{ background: '#dcfce7', color: '#16a34a' }}
                  >
                    +12%
                  </span>
                </div>
                <div
                  className="text-[32px] font-extrabold tracking-tight mt-1"
                  style={{ color: C.onSurface, fontFamily: fontHeading }}
                >
                  1,429,082
                </div>
                {/* Sparkline bars */}
                <div className="flex items-end gap-[3px] h-9 mt-3">
                  {SPARKLINE_BARS.map((v, i) => (
                    <div
                      key={i}
                      className="flex-1 rounded-sm"
                      style={{
                        height: `${v}%`,
                        background: i === SPARKLINE_BARS.length - 1
                          ? C.primaryContainer
                          : `${C.primaryContainer}44`,
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* Avg Latency */}
              <div
                className="rounded-2xl p-5"
                style={{ background: C.surfaceLowest, border: `1px solid ${C.outlineVariant}` }}
              >
                <span
                  className="text-[11px] font-bold uppercase tracking-[0.08em]"
                  style={{ color: C.outline, fontFamily: fontBody }}
                >
                  Avg. Latency
                </span>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <span
                    className="text-[32px] font-extrabold tracking-tight"
                    style={{ color: C.onSurface, fontFamily: fontHeading }}
                  >
                    185
                  </span>
                  <span
                    className="text-[14px] font-medium"
                    style={{ color: C.outline, fontFamily: fontBody }}
                  >
                    ms
                  </span>
                </div>
                {/* Progress bar */}
                <div className="mt-4">
                  <div className="flex items-center justify-between mb-1.5">
                    <span
                      className="text-[11px] font-medium"
                      style={{ color: C.onSurfaceVariant, fontFamily: fontBody }}
                    >
                      Optimal
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full" style={{ background: C.surfaceContainer }}>
                    <div
                      className="h-full rounded-full"
                      style={{ width: '37%', background: '#16a34a' }}
                    />
                  </div>
                </div>
              </div>

              {/* Error Rate */}
              <div
                className="rounded-2xl p-5"
                style={{ background: C.surfaceLowest, border: `1px solid ${C.outlineVariant}` }}
              >
                <span
                  className="text-[11px] font-bold uppercase tracking-[0.08em]"
                  style={{ color: C.outline, fontFamily: fontBody }}
                >
                  Error Rate
                </span>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <span
                    className="text-[32px] font-extrabold tracking-tight"
                    style={{ color: C.onSurface, fontFamily: fontHeading }}
                  >
                    0.04
                  </span>
                  <span
                    className="text-[14px] font-medium"
                    style={{ color: C.outline, fontFamily: fontBody }}
                  >
                    %
                  </span>
                </div>
                {/* Trending down indicator */}
                <div className="flex items-center gap-1.5 mt-4">
                  <TrendingDown className="w-4 h-4" style={{ color: '#16a34a' }} />
                  <span
                    className="text-[12px] font-medium"
                    style={{ color: '#16a34a', fontFamily: fontBody }}
                  >
                    Trending down
                  </span>
                </div>
              </div>

              {/* Active Conns */}
              <div
                className="rounded-2xl p-5"
                style={{ background: C.surfaceLowest, border: `1px solid ${C.outlineVariant}` }}
              >
                <span
                  className="text-[11px] font-bold uppercase tracking-[0.08em]"
                  style={{ color: C.outline, fontFamily: fontBody }}
                >
                  Active Conns
                </span>
                <div
                  className="text-[32px] font-extrabold tracking-tight mt-1"
                  style={{ color: C.onSurface, fontFamily: fontHeading }}
                >
                  4,812
                </div>
                {/* Stacked avatar circles */}
                <div className="flex items-center mt-4 -space-x-2">
                  {AVATAR_COLORS.map((color, i) => (
                    <div
                      key={i}
                      className="w-7 h-7 rounded-full border-2 border-white flex items-center justify-center text-[9px] font-bold"
                      style={{ background: color, color: '#fff', zIndex: 4 - i }}
                    >
                      {['J', 'B', 'G', 'L'][i]}
                    </div>
                  ))}
                  <div
                    className="w-7 h-7 rounded-full border-2 border-white flex items-center justify-center text-[9px] font-bold"
                    style={{ background: C.surfaceContainer, color: C.onSurfaceVariant, zIndex: 0 }}
                  >
                    +8
                  </div>
                </div>
              </div>
            </div>

            {/* ── API Logs Section ── */}
            <div
              className="rounded-2xl overflow-hidden"
              style={{ background: C.surfaceLowest, border: `1px solid ${C.outlineVariant}` }}
            >
              {/* Logs header */}
              <div
                className="flex items-center justify-between px-6 py-4 border-b"
                style={{ borderColor: C.outlineVariant }}
              >
                <div>
                  <h2
                    className="text-[16px] font-bold"
                    style={{ color: C.onSurface, fontFamily: fontHeading }}
                  >
                    API Logs
                  </h2>
                  <p
                    className="text-[12px] mt-0.5"
                    style={{ color: C.outline, fontFamily: fontBody }}
                  >
                    Live feed &middot; global request activity
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <select
                    value={methodFilter}
                    onChange={e => setMethodFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl text-[12px] font-medium outline-none cursor-pointer"
                    style={{
                      background: C.surfaceLow,
                      color: C.onSurfaceVariant,
                      border: `1px solid ${C.outlineVariant}`,
                      fontFamily: fontBody,
                    }}
                  >
                    <option value="">All Methods</option>
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                    <option value="PATCH">PATCH</option>
                    <option value="DELETE">DELETE</option>
                  </select>
                  <div className="relative">
                    <Search
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5"
                      style={{ color: C.outline }}
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      placeholder="Search endpoints..."
                      className="pl-8 pr-4 py-2 rounded-xl text-[12px] w-52 outline-none"
                      style={{
                        background: C.surfaceLow,
                        color: C.onSurface,
                        border: `1px solid ${C.outlineVariant}`,
                        fontFamily: fontBody,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Table header */}
              <div
                className="grid items-center px-6 py-2.5 border-b text-[10px] font-bold uppercase tracking-[0.1em]"
                style={{
                  gridTemplateColumns: '80px 72px 1fr 120px 80px 100px',
                  gap: '16px',
                  borderColor: C.outlineVariant,
                  color: C.outline,
                  background: C.surfaceLow,
                  fontFamily: fontBody,
                }}
              >
                <span>Status</span>
                <span>Method</span>
                <span>Endpoint</span>
                <span>Provider</span>
                <span>Latency</span>
                <span>Timestamp</span>
              </div>

              {/* Table rows */}
              <div>
                {filteredLogs.map((log, i) => (
                  <div
                    key={i}
                    className="grid items-center px-6 py-3 border-b transition-colors hover:bg-[#f2f4f6]"
                    style={{
                      gridTemplateColumns: '80px 72px 1fr 120px 80px 100px',
                      gap: '16px',
                      borderColor: C.outlineVariant,
                      background: log.isError ? 'rgba(186,26,26,0.04)' : 'transparent',
                    }}
                  >
                    {/* Status dot + code */}
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{
                          background: statusDotColor(log.status),
                          boxShadow: statusGlow(log.status),
                        }}
                      />
                      <span
                        className="text-[12px] font-semibold tabular-nums"
                        style={{
                          color: log.status >= 400 ? C.error : C.onSurface,
                          fontFamily: fontMono,
                        }}
                      >
                        {log.status}
                      </span>
                    </div>

                    {/* Method badge */}
                    <span
                      className="text-[10px] font-bold uppercase px-2 py-1 rounded-md text-center inline-block w-fit"
                      style={{
                        ...methodBadgeStyle(log.method),
                        fontFamily: fontMono,
                      }}
                    >
                      {log.method}
                    </span>

                    {/* Endpoint */}
                    <span
                      className="text-[12px] truncate"
                      style={{ color: C.onSurface, fontFamily: fontMono }}
                    >
                      {log.endpoint}
                    </span>

                    {/* Provider */}
                    <span
                      className="text-[12px] font-medium truncate"
                      style={{ color: C.onSurfaceVariant, fontFamily: fontBody }}
                    >
                      {log.provider}
                    </span>

                    {/* Latency */}
                    <span
                      className="text-[12px] tabular-nums"
                      style={{
                        color: log.latency > 1000 ? C.error : C.outline,
                        fontFamily: fontMono,
                      }}
                    >
                      {log.latency}ms
                    </span>

                    {/* Timestamp */}
                    <span
                      className="text-[12px]"
                      style={{ color: C.outline, fontFamily: fontMono }}
                    >
                      {log.time}
                    </span>
                  </div>
                ))}
              </div>

              {/* Pagination footer */}
              <div
                className="flex items-center justify-between px-6 py-3 border-t"
                style={{ borderColor: C.outlineVariant }}
              >
                <span
                  className="text-[12px]"
                  style={{ color: C.outline, fontFamily: fontBody }}
                >
                  Showing {filteredLogs.length} of {DEMO_LOGS.length} requests
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[#eceef0] disabled:opacity-30"
                    style={{ border: `1px solid ${C.outlineVariant}` }}
                  >
                    <ChevronLeft className="w-4 h-4" style={{ color: C.onSurfaceVariant }} />
                  </button>
                  {[1, 2, 3].map(p => (
                    <button
                      key={p}
                      onClick={() => setCurrentPage(p)}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[12px] font-semibold transition-colors"
                      style={{
                        background: currentPage === p ? C.primary : 'transparent',
                        color: currentPage === p ? '#fff' : C.onSurfaceVariant,
                        border: currentPage === p ? 'none' : `1px solid ${C.outlineVariant}`,
                        fontFamily: fontBody,
                      }}
                    >
                      {p}
                    </button>
                  ))}
                  <button
                    onClick={() => setCurrentPage(p => Math.min(3, p + 1))}
                    disabled={currentPage === 3}
                    className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[#eceef0] disabled:opacity-30"
                    style={{ border: `1px solid ${C.outlineVariant}` }}
                  >
                    <ChevronRight className="w-4 h-4" style={{ color: C.onSurfaceVariant }} />
                  </button>
                  <Link
                    to="/usage"
                    className="ml-3 text-[12px] font-medium flex items-center gap-1 hover:underline"
                    style={{ color: C.primary, fontFamily: fontBody }}
                  >
                    View all <ArrowUpRight className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            </div>

            {/* ── Footer ── */}
            <footer
              className="mt-10 pt-5 border-t flex items-center justify-between"
              style={{ borderColor: C.outlineVariant }}
            >
              <span
                className="text-[12px]"
                style={{ color: C.outline, fontFamily: fontBody }}
              >
                &copy; 2026 TalBridge API. All rights reserved.
              </span>
              <div className="flex items-center gap-5">
                {['Privacy', 'Terms', 'Security'].map(link => (
                  <a
                    key={link}
                    href="#"
                    className="text-[12px] hover:underline"
                    style={{ color: C.outline, fontFamily: fontBody }}
                  >
                    {link}
                  </a>
                ))}
              </div>
            </footer>
          </div>
        </div>
      </div>
    </div>
  );
}
