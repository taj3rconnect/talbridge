import { useState, useEffect } from 'react';
import { Play, Save, Clock, Copy, Check, ChevronDown, Plus, Trash2, BookOpen } from 'lucide-react';
import { api } from '../lib/api';

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
const METHOD_COLORS: Record<string, string> = {
  GET: 'bg-success/15 text-success', POST: 'bg-accent/15 text-accent',
  PUT: 'bg-warning/15 text-warning', PATCH: 'bg-info/15 text-info', DELETE: 'bg-error/15 text-error',
};

const PRESETS = [
  { name: 'Health Check', method: 'GET', path: '/health', body: '' },
  { name: 'List Providers', method: 'GET', path: '/ats/providers', body: '' },
  { name: 'List Connections', method: 'GET', path: '/ats/connections', body: '' },
  { name: 'List API Keys', method: 'GET', path: '/api-keys', body: '' },
  { name: 'Search Candidates', method: 'GET', path: '/ats/candidates/search?connection_id=CONN_ID&skills=Python', body: '' },
  { name: 'List Jobs', method: 'GET', path: '/ats/jobs?connection_id=CONN_ID', body: '' },
  { name: 'Search Companies', method: 'GET', path: '/ats/companies/search?connection_id=CONN_ID&query=Aptask', body: '' },
  { name: 'List Users', method: 'GET', path: '/ats/users?connection_id=CONN_ID', body: '' },
  { name: 'Create Connection', method: 'POST', path: '/ats/connections', body: JSON.stringify({ provider: 'jobdiva', access_mode: 'api', display_name: 'My JobDiva', credentials: { client_id: '', username: '', password: '' } }, null, 2) },
  { name: 'Test Connection', method: 'POST', path: '/ats/connections/CONN_ID/test', body: '' },
  { name: 'Create API Key', method: 'POST', path: '/api-keys', body: JSON.stringify({ name: 'Test Key', rate_limit: 100 }, null, 2) },
  { name: 'Passthrough Request', method: 'POST', path: '/ats/passthrough?connection_id=CONN_ID', body: JSON.stringify({ method: 'GET', path: '/bi/UsersList', params: { onlyInternalUsers: 'true' } }, null, 2) },
  { name: 'Create Activity', method: 'POST', path: '/ats/activities?connection_id=CONN_ID', body: JSON.stringify({ type: 'NOTE', candidate_id: '12345', body: 'Test note from TalBridge' }, null, 2) },
  { name: 'Usage Stats', method: 'GET', path: '/usage/stats?days=7', body: '' },
  { name: 'Trigger Sync', method: 'POST', path: '/ats/sync/trigger', body: JSON.stringify({ connection_id: 'CONN_ID', entity_types: ['candidates', 'jobs'] }, null, 2) },
];

interface HeaderPair { key: string; value: string; }

export function Playground() {
  const [method, setMethod] = useState<string>('GET');
  const [path, setPath] = useState('/health');
  const [body, setBody] = useState('');
  const [headers, setHeaders] = useState<HeaderPair[]>([]);
  const [response, setResponse] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showPresets, setShowPresets] = useState(false);
  const [connections, setConnections] = useState<any[]>([]);

  useEffect(() => {
    api.listConnections().then((r) => setConnections(r.data || [])).catch(() => {});
  }, []);

  const execute = async () => {
    setLoading(true);
    setResponse(null);
    try {
      const headerMap: Record<string, string> = {};
      headers.forEach((h) => { if (h.key) headerMap[h.key] = h.value; });
      const result = await api.playgroundRequest(method, path, body || undefined, headerMap);
      setResponse(result);
    } catch (err: any) {
      setResponse({ status: 0, duration: 0, body: { error: err.message }, headers: {} });
    }
    setLoading(false);
  };

  const loadPreset = (preset: typeof PRESETS[0]) => {
    setMethod(preset.method);
    setPath(preset.path);
    setBody(preset.body);
    setShowPresets(false);
  };

  const copyResponse = () => {
    navigator.clipboard.writeText(JSON.stringify(response?.body, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const replaceConnId = (connId: string) => {
    setPath(path.replace('CONN_ID', connId));
    setBody(body.replace('CONN_ID', connId));
  };

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>API Playground</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>Test TalBridge API endpoints interactively</p>
        </div>
        <div className="relative">
          <button onClick={() => setShowPresets(!showPresets)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium"
            style={{ borderColor: 'var(--border-primary)', color: 'var(--text-secondary)' }}>
            <BookOpen className="w-4 h-4" /> Presets <ChevronDown className="w-3 h-3" />
          </button>
          {showPresets && (
            <div className="absolute right-0 top-full mt-2 w-72 rounded-xl border shadow-xl z-50 max-h-96 overflow-y-auto"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)' }}>
              {PRESETS.map((p) => (
                <button key={p.name} onClick={() => loadPreset(p)}
                  className="flex items-center gap-3 w-full px-4 py-2.5 text-left text-sm hover:bg-accent/5 transition-colors"
                  style={{ color: 'var(--text-primary)' }}>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${METHOD_COLORS[p.method]}`}>{p.method}</span>
                  <span className="truncate">{p.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Connection Quick-Select */}
      {connections.length > 0 && path.includes('CONN_ID') && (
        <div className="mb-4 p-3 rounded-lg border flex items-center gap-3 flex-wrap"
          style={{ background: 'var(--bg-tertiary)', borderColor: 'var(--border-primary)' }}>
          <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>Replace CONN_ID:</span>
          {connections.map((c: any) => (
            <button key={c.id} onClick={() => replaceConnId(c.id)}
              className="px-2 py-1 rounded text-xs font-mono border hover:border-accent transition-colors"
              style={{ borderColor: 'var(--border-primary)', color: 'var(--text-secondary)' }}>
              {c.displayName || c.provider} ({c.id.substring(0, 8)})
            </button>
          ))}
        </div>
      )}

      {/* Request Bar */}
      <div className="flex items-center gap-2 mb-4">
        <select value={method} onChange={(e) => setMethod(e.target.value)}
          className={`px-3 py-2.5 rounded-lg font-mono text-sm font-bold border-0 ${METHOD_COLORS[method]}`}
          style={{ minWidth: '90px' }}>
          {METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <input value={path} onChange={(e) => setPath(e.target.value)} placeholder="/ats/candidates?connection_id=..."
          className="flex-1 px-4 py-2.5 rounded-lg border text-sm font-mono"
          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }}
          onKeyDown={(e) => e.key === 'Enter' && execute()} />
        <button onClick={execute} disabled={loading}
          className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-accent text-white text-sm font-semibold hover:bg-accent-hover transition-colors disabled:opacity-50">
          {loading ? <Clock className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          Send
        </button>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        {/* Request Panel */}
        <div>
          {/* Headers */}
          <div className="rounded-xl border mb-4" style={{ borderColor: 'var(--border-primary)', background: 'var(--bg-elevated)' }}>
            <div className="flex items-center justify-between px-4 py-2.5 border-b" style={{ borderColor: 'var(--border-primary)' }}>
              <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>Headers</span>
              <button onClick={() => setHeaders([...headers, { key: '', value: '' }])} className="p-1 rounded hover:bg-accent/10">
                <Plus className="w-3.5 h-3.5 text-accent" />
              </button>
            </div>
            <div className="p-3 space-y-2">
              <div className="flex items-center gap-2 text-xs font-mono" style={{ color: 'var(--text-tertiary)' }}>
                <span className="w-1/3">X-API-Key</span>
                <span className="flex-1">{localStorage.getItem('tb_api_key')?.substring(0, 20) || '(not set)'}...</span>
              </div>
              {headers.map((h, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input value={h.key} onChange={(e) => { const n = [...headers]; n[i].key = e.target.value; setHeaders(n); }}
                    placeholder="Key" className="w-1/3 px-2 py-1.5 rounded border text-xs font-mono"
                    style={{ background: 'var(--bg-primary)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }} />
                  <input value={h.value} onChange={(e) => { const n = [...headers]; n[i].value = e.target.value; setHeaders(n); }}
                    placeholder="Value" className="flex-1 px-2 py-1.5 rounded border text-xs font-mono"
                    style={{ background: 'var(--bg-primary)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }} />
                  <button onClick={() => setHeaders(headers.filter((_, j) => j !== i))} className="p-1 hover:text-error"><Trash2 className="w-3 h-3" /></button>
                </div>
              ))}
            </div>
          </div>

          {/* Body */}
          {method !== 'GET' && (
            <div className="rounded-xl border" style={{ borderColor: 'var(--border-primary)', background: 'var(--bg-elevated)' }}>
              <div className="px-4 py-2.5 border-b" style={{ borderColor: 'var(--border-primary)' }}>
                <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>Request Body (JSON)</span>
              </div>
              <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={12} placeholder="{}"
                className="w-full p-4 text-sm font-mono resize-none border-0 bg-transparent"
                style={{ color: 'var(--text-primary)', outline: 'none' }} />
            </div>
          )}
        </div>

        {/* Response Panel */}
        <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-primary)', background: 'var(--bg-elevated)' }}>
          <div className="flex items-center justify-between px-4 py-2.5 border-b" style={{ borderColor: 'var(--border-primary)' }}>
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>Response</span>
              {response && (
                <>
                  <span className={`px-2 py-0.5 rounded text-xs font-mono font-bold ${response.status >= 400 ? 'bg-error/10 text-error' : 'bg-success/10 text-success'}`}>
                    {response.status}
                  </span>
                  <span className="text-xs font-mono" style={{ color: 'var(--text-tertiary)' }}>{response.duration}ms</span>
                </>
              )}
            </div>
            {response && (
              <button onClick={copyResponse} className="p-1.5 rounded hover:bg-accent/10">
                {copied ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" style={{ color: 'var(--text-tertiary)' }} />}
              </button>
            )}
          </div>
          <pre className="p-4 text-xs font-mono overflow-auto max-h-[500px] leading-relaxed" style={{ color: 'var(--text-primary)' }}>
            {response ? JSON.stringify(response.body, null, 2) : (
              <span style={{ color: 'var(--text-tertiary)' }}>Click "Send" to execute the request</span>
            )}
          </pre>
        </div>
      </div>
    </div>
  );
}
