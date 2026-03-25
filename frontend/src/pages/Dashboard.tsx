import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Link2, Key, Activity, AlertTriangle, ArrowUpRight, Zap, RefreshCw, ChevronRight } from 'lucide-react';
import { api } from '../lib/api';

interface Stats {
  connections: number;
  apiKeys: number;
  totalRequests: number;
  errorRate: number;
  avgResponseTime: number;
}

export function Dashboard() {
  const [stats, setStats] = useState<Stats>({ connections: 0, apiKeys: 0, totalRequests: 0, errorRate: 0, avgResponseTime: 0 });
  const [recentLogs, setRecentLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    Promise.all([
      api.listConnections().catch(() => ({ data: [] })),
      api.listApiKeys().catch(() => ({ data: [] })),
      api.getUsageStats(7).catch(() => ({ data: { total_requests: 0, error_count: 0, avg_response_time: 0 } })),
      api.getUsage('limit=10').catch(() => ({ data: [] })),
    ]).then(([conns, keys, usage, logs]) => {
      setStats({
        connections: conns.data?.length || 0,
        apiKeys: keys.data?.length || 0,
        totalRequests: usage.data?.total_requests || 0,
        errorRate: usage.data?.total_requests ? Math.round((usage.data.error_count / usage.data.total_requests) * 100) : 0,
        avgResponseTime: usage.data?.avg_response_time || 0,
      });
      setRecentLogs(logs.data || []);
      setLoading(false);
    });
  };

  useEffect(() => { load(); }, []);

  const STAT_CARDS = [
    { label: 'Connections', value: stats.connections, icon: Link2, accent: '#3B82F6' },
    { label: 'API Keys', value: stats.apiKeys, icon: Key, accent: '#34D399' },
    { label: 'Requests (7d)', value: stats.totalRequests.toLocaleString(), icon: Activity, accent: '#22D3EE' },
    { label: 'Error Rate', value: `${stats.errorRate}%`, icon: AlertTriangle, accent: stats.errorRate > 5 ? '#F87171' : '#34D399' },
  ];

  const QUICK_ACTIONS = [
    { to: '/connections', label: 'Add Connection', desc: 'Connect a new ATS', icon: Link2 },
    { to: '/api-keys', label: 'Create API Key', desc: 'Generate credentials', icon: Key },
    { to: '/playground', label: 'Test API', desc: 'Try endpoints live', icon: Zap },
    { to: '/docs', label: 'View Docs', desc: 'API documentation', icon: ArrowUpRight },
  ];

  const methodColor = (m: string) =>
    m === 'GET' ? '#34D399' : m === 'POST' ? '#3B82F6' : m === 'DELETE' ? '#F87171' : '#FBBF24';

  return (
    <div className="p-8 max-w-[1100px] mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>Dashboard</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-tertiary)' }}>Overview of your TalBridge instance</p>
        </div>
        <button
          onClick={load}
          className="flex items-center gap-2 px-3.5 py-2 rounded-lg border text-[13px] font-medium transition-all hover:shadow-md"
          style={{ borderColor: 'var(--border-primary)', color: 'var(--text-secondary)', background: 'var(--bg-elevated)', boxShadow: 'var(--shadow-card)' }}
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
        {STAT_CARDS.map(({ label, value, icon: Icon, accent }) => (
          <div
            key={label}
            className="relative p-5 rounded-xl border transition-all duration-200 hover:shadow-lg overflow-hidden"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)', boxShadow: 'var(--shadow-card)' }}
          >
            {/* Accent glow */}
            <div className="absolute -top-8 -right-8 w-20 h-20 rounded-full opacity-[0.07]" style={{ background: accent }} />
            <div className="flex items-center justify-between mb-3 relative">
              <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>{label}</span>
              <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: `${accent}15` }}>
                <Icon className="w-3.5 h-3.5" style={{ color: accent }} />
              </div>
            </div>
            <div className="text-2xl font-extrabold tracking-tight relative" style={{ color: 'var(--text-primary)' }}>
              {loading ? <span className="inline-block w-8 h-6 rounded" style={{ background: 'var(--bg-tertiary)' }} /> : value}
            </div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-5 gap-4">
        {/* Quick Actions */}
        <div
          className="lg:col-span-2 rounded-xl border p-5"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)', boxShadow: 'var(--shadow-card)' }}
        >
          <h2 className="text-[11px] font-semibold uppercase tracking-wider mb-4" style={{ color: 'var(--text-tertiary)' }}>Quick Actions</h2>
          <div className="space-y-1">
            {QUICK_ACTIONS.map(({ to, label, desc, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                className="group flex items-center gap-3 p-3 rounded-lg transition-all duration-200"
                style={{ color: 'var(--text-primary)' }}
                onMouseOver={(e) => (e.currentTarget.style.background = 'var(--bg-tertiary)')}
                onMouseOut={(e) => (e.currentTarget.style.background = 'transparent')}
              >
                <div className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors" style={{ background: 'var(--glow-accent)' }}>
                  <Icon className="w-4 h-4 text-accent" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-semibold">{label}</div>
                  <div className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>{desc}</div>
                </div>
                <ChevronRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-60 transition-opacity" style={{ color: 'var(--text-tertiary)' }} />
              </Link>
            ))}
          </div>
        </div>

        {/* Recent Activity */}
        <div
          className="lg:col-span-3 rounded-xl border p-5"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)', boxShadow: 'var(--shadow-card)' }}
        >
          <h2 className="text-[11px] font-semibold uppercase tracking-wider mb-4" style={{ color: 'var(--text-tertiary)' }}>Recent Requests</h2>
          {loading ? (
            <div className="space-y-2">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="h-8 rounded-lg animate-pulse" style={{ background: 'var(--bg-tertiary)' }} />
              ))}
            </div>
          ) : recentLogs.length === 0 ? (
            <div className="text-center py-10">
              <Activity className="w-7 h-7 mx-auto mb-3" style={{ color: 'var(--text-tertiary)' }} />
              <p className="text-sm font-medium" style={{ color: 'var(--text-tertiary)' }}>No requests yet</p>
              <p className="text-xs mt-1" style={{ color: 'var(--text-tertiary)' }}>Try the API Playground to get started</p>
            </div>
          ) : (
            <div className="space-y-1">
              {recentLogs.slice(0, 8).map((log: any, i: number) => (
                <div
                  key={i}
                  className="flex items-center justify-between py-2 px-3 rounded-lg text-[13px]"
                  style={{ background: i % 2 === 0 ? 'var(--bg-secondary)' : 'transparent' }}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase"
                      style={{ color: methodColor(log.method), background: `${methodColor(log.method)}12` }}
                    >
                      {log.method}
                    </span>
                    <span className="font-mono text-xs truncate max-w-[280px]" style={{ color: 'var(--text-primary)' }}>{log.path}</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-xs font-mono font-semibold" style={{ color: log.statusCode >= 400 ? '#F87171' : '#34D399' }}>
                      {log.statusCode}
                    </span>
                    <span className="text-[11px] font-mono" style={{ color: 'var(--text-tertiary)' }}>{log.responseTimeMs}ms</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
