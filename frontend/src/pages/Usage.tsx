import { useEffect, useState } from 'react';
import { BarChart3, Clock, AlertTriangle, Activity, Filter, RefreshCw } from 'lucide-react';
import { api } from '../lib/api';

export function Usage() {
  const [stats, setStats] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [days, setDays] = useState(7);
  const [filter, setFilter] = useState({ method: '', status: '' });

  const load = () => {
    setLoading(true);
    Promise.all([
      api.getUsageStats(days).catch(() => ({ data: {} })),
      api.getUsage(`days=${days}&limit=100`).catch(() => ({ data: [] })),
    ]).then(([s, l]) => {
      setStats(s.data || {});
      setLogs(l.data || []);
      setLoading(false);
    });
  };

  useEffect(load, [days]);

  const filteredLogs = logs.filter((l: any) => {
    if (filter.method && l.method !== filter.method) return false;
    if (filter.status === 'error' && l.statusCode < 400) return false;
    if (filter.status === 'success' && l.statusCode >= 400) return false;
    return true;
  });

  const maxDailyCount = Math.max(...(stats?.daily?.map((d: any) => d.count) || [1]));

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>Usage & Logs</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>Monitor API usage and request logs</p>
        </div>
        <div className="flex items-center gap-3">
          <select value={days} onChange={(e) => setDays(+e.target.value)}
            className="px-3 py-2 rounded-lg border text-sm"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }}>
            <option value={1}>Last 24h</option>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
          </select>
          <button onClick={load} className="p-2 rounded-lg border" style={{ borderColor: 'var(--border-primary)' }}>
            <RefreshCw className="w-4 h-4" style={{ color: 'var(--text-secondary)' }} />
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8 stagger-children">
        {[
          { label: 'Total Requests', value: stats?.total_requests?.toLocaleString() || '0', icon: Activity, color: 'text-accent', bg: 'bg-accent/10' },
          { label: 'Avg Response Time', value: `${stats?.avg_response_time || 0}ms`, icon: Clock, color: 'text-info', bg: 'bg-info/10' },
          { label: 'Error Count', value: stats?.error_count?.toLocaleString() || '0', icon: AlertTriangle, color: 'text-error', bg: 'bg-error/10' },
          { label: 'Unique API Keys', value: stats?.unique_keys?.toLocaleString() || '0', icon: BarChart3, color: 'text-success', bg: 'bg-success/10' },
        ].map(({ label, value, icon: Icon, color, bg }) => (
          <div key={label} className="p-5 rounded-xl border" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)' }}>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>{label}</span>
              <div className={`w-8 h-8 rounded-lg ${bg} flex items-center justify-center`}>
                <Icon className={`w-4 h-4 ${color}`} />
              </div>
            </div>
            <div className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>{loading ? '—' : value}</div>
          </div>
        ))}
      </div>

      {/* Daily Chart */}
      {stats?.daily?.length > 0 && (
        <div className="rounded-xl border p-6 mb-8" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)' }}>
          <h3 className="text-sm font-semibold uppercase tracking-wider mb-4" style={{ color: 'var(--text-tertiary)' }}>Daily Requests</h3>
          <div className="flex items-end gap-1 h-32">
            {stats.daily.map((d: any, i: number) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-1">
                <div
                  className="w-full rounded-t bg-accent/80 hover:bg-accent transition-colors min-h-[2px]"
                  style={{ height: `${(d.count / maxDailyCount) * 100}%` }}
                  title={`${d.date}: ${d.count} requests, ${d.errors} errors`}
                />
                {d.errors > 0 && (
                  <div className="w-full rounded bg-error/60" style={{ height: `${(d.errors / maxDailyCount) * 100}%`, minHeight: '2px' }} />
                )}
                <span className="text-[9px] font-mono" style={{ color: 'var(--text-tertiary)' }}>
                  {d.date?.split('-').slice(1).join('/')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Endpoint Breakdown */}
      {stats?.endpoints?.length > 0 && (
        <div className="rounded-xl border p-6 mb-8" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)' }}>
          <h3 className="text-sm font-semibold uppercase tracking-wider mb-4" style={{ color: 'var(--text-tertiary)' }}>Top Endpoints</h3>
          <div className="space-y-2">
            {stats.endpoints.slice(0, 10).map((ep: any, i: number) => (
              <div key={i} className="flex items-center justify-between py-2">
                <div className="flex items-center gap-3">
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                    ep.method === 'GET' ? 'bg-success/15 text-success' : 'bg-accent/15 text-accent'
                  }`}>{ep.method}</span>
                  <span className="text-sm font-mono truncate max-w-[400px]" style={{ color: 'var(--text-primary)' }}>{ep.path}</span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-xs font-mono" style={{ color: 'var(--text-secondary)' }}>{ep.count} calls</span>
                  <span className="text-xs font-mono" style={{ color: 'var(--text-tertiary)' }}>{ep.avg_ms}ms avg</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex items-center gap-3 mb-4">
        <Filter className="w-4 h-4" style={{ color: 'var(--text-tertiary)' }} />
        <select value={filter.method} onChange={(e) => setFilter({ ...filter, method: e.target.value })}
          className="px-2 py-1.5 rounded border text-xs"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }}>
          <option value="">All methods</option>
          <option value="GET">GET</option>
          <option value="POST">POST</option>
          <option value="DELETE">DELETE</option>
        </select>
        <select value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value })}
          className="px-2 py-1.5 rounded border text-xs"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }}>
          <option value="">All statuses</option>
          <option value="success">Success (2xx)</option>
          <option value="error">Errors (4xx/5xx)</option>
        </select>
        <span className="text-xs" style={{ color: 'var(--text-tertiary)' }}>{filteredLogs.length} results</span>
      </div>

      {/* Request Log Table */}
      <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-primary)' }}>
        <table className="w-full">
          <thead>
            <tr style={{ background: 'var(--bg-tertiary)' }}>
              {['Method', 'Path', 'Status', 'Time', 'Provider', 'Timestamp'].map((h) => (
                <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredLogs.slice(0, 50).map((log: any, i: number) => (
              <tr key={i} className="border-t" style={{ borderColor: 'var(--border-primary)' }}>
                <td className="px-4 py-2.5">
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                    log.method === 'GET' ? 'bg-success/15 text-success' :
                    log.method === 'POST' ? 'bg-accent/15 text-accent' :
                    log.method === 'DELETE' ? 'bg-error/15 text-error' : 'bg-warning/15 text-warning'
                  }`}>{log.method}</span>
                </td>
                <td className="px-4 py-2.5 text-xs font-mono truncate max-w-[300px]" style={{ color: 'var(--text-primary)' }}>{log.path}</td>
                <td className="px-4 py-2.5">
                  <span className={`text-xs font-mono font-bold ${log.statusCode >= 400 ? 'text-error' : 'text-success'}`}>{log.statusCode}</span>
                </td>
                <td className="px-4 py-2.5 text-xs font-mono" style={{ color: 'var(--text-tertiary)' }}>{log.responseTimeMs}ms</td>
                <td className="px-4 py-2.5 text-xs" style={{ color: 'var(--text-secondary)' }}>{log.provider || '—'}</td>
                <td className="px-4 py-2.5 text-xs" style={{ color: 'var(--text-tertiary)' }}>{log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {filteredLogs.length === 0 && (
          <div className="py-12 text-center text-sm" style={{ color: 'var(--text-tertiary)' }}>No logs found</div>
        )}
      </div>
    </div>
  );
}
