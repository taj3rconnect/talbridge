import { useEffect, useState } from 'react';
import { Plus, TestTube, Trash2, Wifi, WifiOff, Loader2, X } from 'lucide-react';
import { api } from '../lib/api';

interface Connection {
  id: string;
  provider: string;
  accessMode: string;
  displayName: string;
  status: string;
  statusMessage?: string;
  lastSyncAt?: string;
  createdAt: string;
}

const STATUS_STYLES: Record<string, { color: string; bg: string; icon: any }> = {
  connected: { color: 'text-success', bg: 'bg-success/10', icon: Wifi },
  pending: { color: 'text-warning', bg: 'bg-warning/10', icon: Loader2 },
  error: { color: 'text-error', bg: 'bg-error/10', icon: WifiOff },
  disconnected: { color: 'text-error', bg: 'bg-error/10', icon: WifiOff },
};

export function Connections() {
  const [connections, setConnections] = useState<Connection[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const [form, setForm] = useState({ provider: 'jobdiva', access_mode: 'api', display_name: '', client_id: '', username: '', password: '', login_url: 'https://www.jobdiva.com/', organization_id: '' });

  const load = () => {
    api.listConnections().then((r) => { setConnections(r.data || []); setLoading(false); }).catch(() => setLoading(false));
  };
  useEffect(load, []);

  const handleCreate = async () => {
    const credentials: Record<string, string> = form.access_mode === 'api'
      ? { client_id: form.client_id, username: form.username, password: form.password }
      : { login_url: form.login_url, username: form.username, password: form.password };

    await api.createConnection({
      provider: form.provider,
      access_mode: form.access_mode,
      display_name: form.display_name || `${form.provider} (${form.access_mode})`,
      credentials,
      organization_id: form.organization_id || undefined,
    });
    setShowModal(false);
    load();
  };

  const handleTest = async (id: string) => {
    setTesting(id);
    try {
      await api.testConnection(id);
    } catch {}
    setTesting(null);
    load();
  };

  const handleDelete = async (id: string) => {
    await api.deleteConnection(id);
    load();
  };

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>Connections</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>Manage your ATS provider connections</p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover transition-colors"
        >
          <Plus className="w-4 h-4" /> Add Connection
        </button>
      </div>

      {loading ? (
        <div className="text-center py-20" style={{ color: 'var(--text-tertiary)' }}>Loading...</div>
      ) : connections.length === 0 ? (
        <div className="text-center py-20 rounded-xl border" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)' }}>
          <Wifi className="w-10 h-10 mx-auto mb-4" style={{ color: 'var(--text-tertiary)' }} />
          <h3 className="text-lg font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>No connections yet</h3>
          <p className="text-sm mb-6" style={{ color: 'var(--text-secondary)' }}>Add your first ATS connection to get started.</p>
          <button
            onClick={() => setShowModal(true)}
            className="px-4 py-2 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover transition-colors"
          >
            Add Connection
          </button>
        </div>
      ) : (
        <div className="space-y-3 stagger-children">
          {connections.map((conn) => {
            const st = STATUS_STYLES[conn.status] || STATUS_STYLES.pending;
            const StatusIcon = st.icon;
            return (
              <div
                key={conn.id}
                className="flex items-center justify-between p-5 rounded-xl border transition-all hover:shadow-md"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)' }}
              >
                <div className="flex items-center gap-4">
                  <div className={`w-10 h-10 rounded-lg ${st.bg} flex items-center justify-center`}>
                    <StatusIcon className={`w-5 h-5 ${st.color} ${conn.status === 'pending' ? 'animate-spin' : ''}`} />
                  </div>
                  <div>
                    <div className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>{conn.displayName || conn.provider}</div>
                    <div className="flex items-center gap-3 mt-1">
                      <span className="text-xs font-mono px-2 py-0.5 rounded" style={{ background: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }}>
                        {conn.provider}
                      </span>
                      <span className="text-xs" style={{ color: 'var(--text-tertiary)' }}>
                        {conn.accessMode.toUpperCase()}
                      </span>
                      {conn.statusMessage && (
                        <span className="text-xs" style={{ color: 'var(--text-tertiary)' }}>
                          {conn.statusMessage}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleTest(conn.id)}
                    disabled={testing === conn.id}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors hover:bg-accent/5"
                    style={{ borderColor: 'var(--border-primary)', color: 'var(--text-secondary)' }}
                  >
                    {testing === conn.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <TestTube className="w-3 h-3" />}
                    Test
                  </button>
                  <button
                    onClick={() => handleDelete(conn.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors hover:bg-error/5 hover:border-error/30 hover:text-error"
                    style={{ borderColor: 'var(--border-primary)', color: 'var(--text-tertiary)' }}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.5)' }}>
          <div className="w-full max-w-lg rounded-xl border shadow-2xl p-6" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-primary)' }}>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>New Connection</h2>
              <button onClick={() => setShowModal(false)} className="p-1 rounded hover:bg-accent/10"><X className="w-5 h-5" style={{ color: 'var(--text-tertiary)' }} /></button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Provider</label>
                  <select value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ background: 'var(--bg-primary)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }}>
                    <option value="jobdiva">JobDiva</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Access Mode</label>
                  <select value={form.access_mode} onChange={(e) => setForm({ ...form, access_mode: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ background: 'var(--bg-primary)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }}>
                    <option value="api">API</option>
                    <option value="browser">Browser</option>
                    <option value="auto">Auto</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Display Name</label>
                <input value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })}
                  placeholder="e.g., Aptask JobDiva"
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ background: 'var(--bg-primary)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }} />
              </div>

              {form.access_mode === 'api' && (
                <div>
                  <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Client ID</label>
                  <input value={form.client_id} onChange={(e) => setForm({ ...form, client_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ background: 'var(--bg-primary)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }} />
                </div>
              )}

              {form.access_mode === 'browser' && (
                <div>
                  <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Login URL</label>
                  <input value={form.login_url} onChange={(e) => setForm({ ...form, login_url: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ background: 'var(--bg-primary)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }} />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Username</label>
                <input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ background: 'var(--bg-primary)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }} />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>Password</label>
                <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ background: 'var(--bg-primary)', borderColor: 'var(--border-primary)', color: 'var(--text-primary)' }} />
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 rounded-lg border text-sm font-medium"
                style={{ borderColor: 'var(--border-primary)', color: 'var(--text-secondary)' }}>Cancel</button>
              <button onClick={handleCreate} className="px-4 py-2 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover transition-colors">
                Create Connection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
