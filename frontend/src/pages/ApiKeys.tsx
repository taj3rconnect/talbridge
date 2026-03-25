import { useEffect, useState } from 'react';
import { Plus, Copy, Trash2, Key, Check, Eye, EyeOff } from 'lucide-react';
import { api } from '../lib/api';

export function ApiKeys() {
  const [keys, setKeys] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [form, setForm] = useState({ name: '', rate_limit: 100 });

  const load = () => {
    api.listApiKeys().then((r) => { setKeys(r.data || []); setLoading(false); }).catch(() => setLoading(false));
  };
  useEffect(load, []);

  const handleCreate = async () => {
    const res = await api.createApiKey(form);
    setNewKey(res.data.key);
    localStorage.setItem('tb_api_key', res.data.key);
    setShowCreate(false);
    load();
  };

  const copyKey = (key: string) => {
    navigator.clipboard.writeText(key);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRevoke = async (id: string) => {
    await api.revokeApiKey(id);
    load();
  };

  const setActiveKey = (prefix: string) => {
    // This would need the actual full key, but for UX we show a prompt
    const fullKey = prompt('Enter the full API key to set as active:');
    if (fullKey) localStorage.setItem('tb_api_key', fullKey);
  };

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>API Keys</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>Manage authentication credentials for the TalBridge API</p>
        </div>
        <button onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover transition-colors">
          <Plus className="w-4 h-4" /> Create Key
        </button>
      </div>

      {/* Newly created key banner */}
      {newKey && (
        <div className="mb-6 p-4 rounded-xl border-2 border-accent/30 bg-accent/5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Your new API key (copy it now — it won't be shown again)</p>
              <code className="text-sm font-mono bg-navy-800 text-navy-200 px-3 py-1.5 rounded">{newKey}</code>
            </div>
            <button onClick={() => { copyKey(newKey); }} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-accent text-white text-sm">
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
        </div>
      )}

      {/* Active key indicator */}
      {localStorage.getItem('tb_api_key') && (
        <div className="mb-6 p-3 rounded-lg border flex items-center gap-3"
          style={{ background: 'var(--bg-tertiary)', borderColor: 'var(--border-primary)' }}>
          <Key className="w-4 h-4 text-success" />
          <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Active key: <code className="text-xs font-mono">{localStorage.getItem('tb_api_key')?.substring(0, 16)}...</code>
          </span>
        </div>
      )}

      {/* Keys table */}
      {loading ? (
        <div className="text-center py-20" style={{ color: 'var(--text-tertiary)' }}>Loading...</div>
      ) : keys.length === 0 ? (
        <div className="text-center py-20 rounded-xl border" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)' }}>
          <Key className="w-10 h-10 mx-auto mb-4" style={{ color: 'var(--text-tertiary)' }} />
          <h3 className="text-lg font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>No API keys</h3>
          <p className="text-sm mb-6" style={{ color: 'var(--text-secondary)' }}>Create your first API key to start using the TalBridge API.</p>
          <button onClick={() => setShowCreate(true)} className="px-4 py-2 rounded-lg bg-accent text-white text-sm font-medium">Create Key</button>
        </div>
      ) : (
        <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-primary)' }}>
          <table className="w-full">
            <thead>
              <tr style={{ background: 'var(--bg-tertiary)' }}>
                {['Name', 'Key', 'Rate Limit', 'Status', 'Last Used', 'Created', ''].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-tertiary)' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {keys.map((key) => (
                <tr key={key.id} className="border-t" style={{ borderColor: 'var(--border-primary)' }}>
                  <td className="px-4 py-3 text-sm font-medium" style={{ color: 'var(--text-primary)' }}>{key.name}</td>
                  <td className="px-4 py-3">
                    <code className="text-xs font-mono px-2 py-1 rounded" style={{ background: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }}>
                      {key.keyPrefix}
                    </code>
                  </td>
                  <td className="px-4 py-3 text-sm" style={{ color: 'var(--text-secondary)' }}>{key.rateLimit}/min</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-medium px-2 py-0.5 rounded ${key.isActive ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>
                      {key.isActive ? 'Active' : 'Revoked'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs" style={{ color: 'var(--text-tertiary)' }}>
                    {key.lastUsedAt ? new Date(key.lastUsedAt).toLocaleDateString() : 'Never'}
                  </td>
                  <td className="px-4 py-3 text-xs" style={{ color: 'var(--text-tertiary)' }}>
                    {new Date(key.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    {key.isActive && (
                      <button onClick={() => handleRevoke(key.id)}
                        className="p-1.5 rounded hover:bg-error/10 transition-colors" title="Revoke key">
                        <Trash2 className="w-3.5 h-3.5 text-error" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.5)' }}>
          <div className="w-full max-w-md rounded-xl border shadow-2xl p-6" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)' }}>
            <h2 className="text-lg font-bold mb-4" style={{ color: 'var(--text-primary)' }}>Create API Key</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Name</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g., Production Key"
                  className="w-full px-3 py-2 rounded-lg border text-sm" style={{ background: 'var(--bg-primary)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }} />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Rate Limit (req/min)</label>
                <input type="number" value={form.rate_limit} onChange={(e) => setForm({ ...form, rate_limit: +e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border text-sm" style={{ background: 'var(--bg-primary)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }} />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-lg border text-sm"
                style={{ borderColor: 'var(--border-primary)', color: 'var(--text-secondary)' }}>Cancel</button>
              <button onClick={handleCreate} disabled={!form.name}
                className="px-4 py-2 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover transition-colors disabled:opacity-50">
                Create
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
