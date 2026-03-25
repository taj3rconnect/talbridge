import { useState } from 'react';
import { ChevronRight, ChevronDown, Copy, Check, ExternalLink, Zap, Lock, Book } from 'lucide-react';

const ENDPOINTS = [
  {
    category: 'Authentication',
    description: 'All API requests require an API key passed via X-API-Key header.',
    endpoints: [
      { method: 'POST', path: '/api-keys', desc: 'Create a new API key', body: '{ "name": "My Key", "rate_limit": 100 }',
        response: '{ "data": { "id": "uuid", "name": "My Key", "key": "tb_xxxxx...", "keyPrefix": "tb_xxxxx..." } }' },
      { method: 'GET', path: '/api-keys', desc: 'List all API keys' },
      { method: 'DELETE', path: '/api-keys/:id', desc: 'Revoke an API key' },
    ],
  },
  {
    category: 'Connections',
    description: 'Manage ATS provider connections. Each connection represents a link to one ATS instance.',
    endpoints: [
      { method: 'POST', path: '/ats/connections', desc: 'Create a new ATS connection',
        body: '{\n  "provider": "jobdiva",\n  "access_mode": "api",\n  "display_name": "My JobDiva",\n  "credentials": {\n    "client_id": "abc",\n    "username": "user@example.com",\n    "password": "secret"\n  }\n}',
        response: '{ "data": { "id": "uuid", "provider": "jobdiva", "status": "pending" } }' },
      { method: 'GET', path: '/ats/connections', desc: 'List all connections' },
      { method: 'GET', path: '/ats/connections/:id', desc: 'Get connection details' },
      { method: 'PATCH', path: '/ats/connections/:id', desc: 'Update a connection' },
      { method: 'DELETE', path: '/ats/connections/:id', desc: 'Delete a connection' },
      { method: 'POST', path: '/ats/connections/:id/test', desc: 'Test connection health',
        response: '{ "data": { "success": true, "message": "Connected to JobDiva API", "provider": "jobdiva" } }' },
    ],
  },
  {
    category: 'Candidates',
    description: 'Search and retrieve candidate/applicant data from connected ATS providers.',
    endpoints: [
      { method: 'GET', path: '/ats/candidates?connection_id=ID', desc: 'List candidates',
        params: 'connection_id (required), page, per_page, modified_after',
        response: '{ "data": [{ "remote_id": "123", "first_name": "John", "last_name": "Doe", "email_addresses": [...], "skills": [...] }], "pagination": { "page": 1, "has_next": true } }' },
      { method: 'GET', path: '/ats/candidates/search?connection_id=ID', desc: 'Search candidates',
        params: 'connection_id (required), query, skills, location, title, status' },
      { method: 'GET', path: '/ats/candidates/:id?connection_id=ID', desc: 'Get candidate by remote ID' },
    ],
  },
  {
    category: 'Jobs',
    description: 'Search and retrieve job/requisition data from connected ATS providers.',
    endpoints: [
      { method: 'GET', path: '/ats/jobs?connection_id=ID', desc: 'List jobs',
        params: 'connection_id (required), status, modified_after, page, per_page' },
      { method: 'GET', path: '/ats/jobs/search?connection_id=ID', desc: 'Search jobs',
        params: 'connection_id (required), query, code, location, status' },
      { method: 'GET', path: '/ats/jobs/:id?connection_id=ID', desc: 'Get job by remote ID' },
    ],
  },
  {
    category: 'Companies',
    description: 'Search and retrieve company/client data from connected ATS providers.',
    endpoints: [
      { method: 'GET', path: '/ats/companies?connection_id=ID', desc: 'List companies' },
      { method: 'GET', path: '/ats/companies/search?connection_id=ID', desc: 'Search companies',
        params: 'connection_id (required), query, name' },
      { method: 'GET', path: '/ats/companies/:id?connection_id=ID', desc: 'Get company details' },
    ],
  },
  {
    category: 'Users',
    description: 'Retrieve recruiter/user data from connected ATS providers.',
    endpoints: [
      { method: 'GET', path: '/ats/users?connection_id=ID', desc: 'List users/recruiters' },
      { method: 'GET', path: '/ats/users/:id?connection_id=ID', desc: 'Get user by remote ID' },
    ],
  },
  {
    category: 'Activities',
    description: 'Manage notes, calls, and other activities on candidates/jobs.',
    endpoints: [
      { method: 'GET', path: '/ats/activities?connection_id=ID', desc: 'List activities' },
      { method: 'POST', path: '/ats/activities?connection_id=ID', desc: 'Create an activity (note)',
        body: '{\n  "type": "NOTE",\n  "candidate_id": "12345",\n  "body": "Spoke with candidate about position"\n}' },
    ],
  },
  {
    category: 'Applications',
    description: 'Retrieve submittal/application data from connected ATS providers.',
    endpoints: [
      { method: 'GET', path: '/ats/applications?connection_id=ID', desc: 'List applications',
        params: 'connection_id (required), candidate_id, job_id, status, modified_after' },
      { method: 'GET', path: '/ats/applications/:id?connection_id=ID', desc: 'Get application details' },
    ],
  },
  {
    category: 'Passthrough',
    description: 'Send raw requests directly to the underlying ATS API. For provider-specific features not covered by the unified model.',
    endpoints: [
      { method: 'POST', path: '/ats/passthrough?connection_id=ID', desc: 'Forward raw request to ATS',
        body: '{\n  "method": "GET",\n  "path": "/bi/UsersList",\n  "params": { "onlyInternalUsers": "true" }\n}',
        response: '{ "data": { "status": 200, "body": { ... } } }' },
    ],
  },
  {
    category: 'Sync',
    description: 'Trigger and monitor data synchronization from ATS providers.',
    endpoints: [
      { method: 'POST', path: '/ats/sync/trigger', desc: 'Trigger manual sync',
        body: '{ "connection_id": "uuid", "entity_types": ["candidates", "jobs"] }' },
      { method: 'GET', path: '/ats/sync/history', desc: 'Get sync run history',
        params: 'connection_id, limit' },
    ],
  },
  {
    category: 'Providers',
    description: 'List supported ATS providers and their capabilities.',
    endpoints: [
      { method: 'GET', path: '/ats/providers', desc: 'List all supported providers (no auth required)' },
      { method: 'GET', path: '/ats/providers/:id', desc: 'Get provider details and credential fields' },
    ],
  },
  {
    category: 'Usage',
    description: 'Monitor API usage, request logs, and performance metrics.',
    endpoints: [
      { method: 'GET', path: '/usage', desc: 'Get recent request logs', params: 'limit, api_key_id, days' },
      { method: 'GET', path: '/usage/stats', desc: 'Get usage statistics', params: 'days (default: 7)' },
    ],
  },
];

const METHOD_COLORS: Record<string, string> = {
  GET: 'bg-success/15 text-success', POST: 'bg-accent/15 text-accent',
  PUT: 'bg-warning/15 text-warning', PATCH: 'bg-info/15 text-info', DELETE: 'bg-error/15 text-error',
};

function codeExamples(method: string, path: string, body?: string) {
  const apiKey = 'tb_your_api_key_here';
  const base = 'http://localhost:8016';
  const cleanPath = path.replace('?connection_id=ID', '?connection_id=YOUR_CONNECTION_ID');
  return {
    curl: `curl -X ${method} "${base}${cleanPath}" \\
  -H "X-API-Key: ${apiKey}" \\
  -H "Content-Type: application/json"${body ? ` \\
  -d '${body.replace(/\n/g, '').replace(/\s+/g, ' ')}'` : ''}`,
    javascript: `const response = await fetch("${base}${cleanPath}", {
  method: "${method}",
  headers: {
    "X-API-Key": "${apiKey}",
    "Content-Type": "application/json"
  }${body ? `,\n  body: JSON.stringify(${body})` : ''}
});
const data = await response.json();`,
    python: `import requests

response = requests.${method.toLowerCase()}(
    "${base}${cleanPath}",
    headers={"X-API-Key": "${apiKey}"}${body ? `,\n    json=${body.replace(/"/g, "'").replace(/\n/g, '\n    ')}` : ''}
)
data = response.json()`,
  };
}

export function Docs() {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ Authentication: true, Connections: true });
  const [codeLang, setCodeLang] = useState<'curl' | 'javascript' | 'python'>('curl');
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const toggle = (cat: string) => setExpanded((p) => ({ ...p, [cat]: !p[cat] }));

  const copyCode = (code: string, id: string) => {
    navigator.clipboard.writeText(code);
    setCopiedPath(id);
    setTimeout(() => setCopiedPath(null), 2000);
  };

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <div className="mb-10">
        <h1 className="text-3xl font-bold mb-2" style={{ color: 'var(--text-primary)' }}>API Documentation</h1>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          Complete reference for the TalBridge Unified ATS API
        </p>
      </div>

      {/* Quick Start */}
      <div className="rounded-xl border p-6 mb-8" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)' }}>
        <div className="flex items-center gap-2 mb-4">
          <Zap className="w-5 h-5 text-accent" />
          <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>Quick Start</h2>
        </div>
        <ol className="space-y-3 text-sm" style={{ color: 'var(--text-secondary)' }}>
          <li className="flex gap-3">
            <span className="w-6 h-6 rounded-full bg-accent text-white text-xs flex items-center justify-center flex-shrink-0 font-bold">1</span>
            <span>Create an API key via <code className="text-xs px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-tertiary)' }}>POST /api-keys</code></span>
          </li>
          <li className="flex gap-3">
            <span className="w-6 h-6 rounded-full bg-accent text-white text-xs flex items-center justify-center flex-shrink-0 font-bold">2</span>
            <span>Create a connection via <code className="text-xs px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-tertiary)' }}>POST /ats/connections</code> with your ATS credentials</span>
          </li>
          <li className="flex gap-3">
            <span className="w-6 h-6 rounded-full bg-accent text-white text-xs flex items-center justify-center flex-shrink-0 font-bold">3</span>
            <span>Test the connection via <code className="text-xs px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-tertiary)' }}>POST /ats/connections/:id/test</code></span>
          </li>
          <li className="flex gap-3">
            <span className="w-6 h-6 rounded-full bg-accent text-white text-xs flex items-center justify-center flex-shrink-0 font-bold">4</span>
            <span>Query unified data: <code className="text-xs px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-tertiary)' }}>GET /ats/candidates?connection_id=ID</code></span>
          </li>
        </ol>
      </div>

      {/* Auth Info */}
      <div className="rounded-xl border p-6 mb-8" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)' }}>
        <div className="flex items-center gap-2 mb-3">
          <Lock className="w-4 h-4 text-accent" />
          <h3 className="font-semibold" style={{ color: 'var(--text-primary)' }}>Authentication</h3>
        </div>
        <p className="text-sm mb-3" style={{ color: 'var(--text-secondary)' }}>
          Pass your API key in the <code className="text-xs px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-tertiary)' }}>X-API-Key</code> header with every request.
          The <code className="text-xs px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-tertiary)' }}>X-Connection-Id</code> header or <code className="text-xs px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-tertiary)' }}>connection_id</code> query param specifies which ATS connection to use.
        </p>
        <pre className="p-4 rounded-lg text-xs font-mono" style={{ background: '#0F172A', color: '#E2E8F0' }}>
{`curl -H "X-API-Key: tb_your_key" \\
     -H "Content-Type: application/json" \\
     http://localhost:8016/ats/candidates?connection_id=YOUR_ID`}
        </pre>
      </div>

      {/* Language selector */}
      <div className="flex items-center gap-2 mb-6">
        <Book className="w-4 h-4" style={{ color: 'var(--text-tertiary)' }} />
        <span className="text-xs font-medium" style={{ color: 'var(--text-tertiary)' }}>Code examples:</span>
        {(['curl', 'javascript', 'python'] as const).map((lang) => (
          <button key={lang} onClick={() => setCodeLang(lang)}
            className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
              codeLang === lang ? 'bg-accent text-white' : ''
            }`}
            style={codeLang !== lang ? { color: 'var(--text-secondary)', background: 'var(--bg-tertiary)' } : {}}>
            {lang.charAt(0).toUpperCase() + lang.slice(1)}
          </button>
        ))}
      </div>

      {/* Endpoint sections */}
      <div className="space-y-4">
        {ENDPOINTS.map((section) => (
          <div key={section.category} className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-primary)' }}>
            <button onClick={() => toggle(section.category)}
              className="w-full flex items-center justify-between px-5 py-4 text-left transition-colors"
              style={{ background: 'var(--bg-elevated)' }}
              onMouseOver={(e) => (e.currentTarget.style.background = 'var(--bg-tertiary)')}
              onMouseOut={(e) => (e.currentTarget.style.background = 'var(--bg-elevated)')}>
              <div>
                <h3 className="font-semibold" style={{ color: 'var(--text-primary)' }}>{section.category}</h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-tertiary)' }}>{section.description}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono px-2 py-0.5 rounded" style={{ background: 'var(--bg-tertiary)', color: 'var(--text-tertiary)' }}>
                  {section.endpoints.length} endpoints
                </span>
                {expanded[section.category] ? <ChevronDown className="w-4 h-4" style={{ color: 'var(--text-tertiary)' }} /> : <ChevronRight className="w-4 h-4" style={{ color: 'var(--text-tertiary)' }} />}
              </div>
            </button>

            {expanded[section.category] && (
              <div className="border-t" style={{ borderColor: 'var(--border-primary)' }}>
                {section.endpoints.map((ep, i) => {
                  const examples = codeExamples(ep.method, ep.path, ep.body);
                  const epId = `${section.category}-${i}`;
                  return (
                    <div key={i} className="px-5 py-4 border-t first:border-t-0" style={{ borderColor: 'var(--border-primary)' }}>
                      <div className="flex items-center gap-3 mb-2">
                        <span className={`px-2 py-0.5 rounded text-xs font-mono font-bold ${METHOD_COLORS[ep.method]}`}>{ep.method}</span>
                        <code className="text-sm font-mono" style={{ color: 'var(--text-primary)' }}>{ep.path}</code>
                      </div>
                      <p className="text-sm mb-3" style={{ color: 'var(--text-secondary)' }}>{ep.desc}</p>
                      {ep.params && (
                        <p className="text-xs mb-3" style={{ color: 'var(--text-tertiary)' }}>
                          <strong>Params:</strong> {ep.params}
                        </p>
                      )}
                      {ep.response && (
                        <div className="mb-3">
                          <span className="text-xs font-medium" style={{ color: 'var(--text-tertiary)' }}>Response:</span>
                          <pre className="mt-1 p-3 rounded-lg text-xs font-mono overflow-x-auto" style={{ background: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }}>
                            {ep.response}
                          </pre>
                        </div>
                      )}
                      <div className="relative">
                        <button onClick={() => copyCode(examples[codeLang], epId)}
                          className="absolute top-2 right-2 p-1.5 rounded hover:bg-white/10 z-10">
                          {copiedPath === epId ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
                        </button>
                        <pre className="p-3 rounded-lg text-xs font-mono overflow-x-auto leading-relaxed" style={{ background: '#0F172A', color: '#E2E8F0' }}>
                          {examples[codeLang]}
                        </pre>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
