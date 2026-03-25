const BASE_URL = import.meta.env.VITE_API_URL || '';

export async function apiFetch(path: string, options: RequestInit = {}) {
  const apiKey = localStorage.getItem('tb_api_key') || '';
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey ? { 'X-API-Key': apiKey } : {}),
      ...options.headers,
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message || `API error: ${res.status}`);
  }
  return res.json();
}

export const api = {
  health: () => apiFetch('/health'),
  // Connections
  listConnections: () => apiFetch('/ats/connections'),
  createConnection: (data: any) => apiFetch('/ats/connections', { method: 'POST', body: JSON.stringify(data) }),
  testConnection: (id: string) => apiFetch(`/ats/connections/${id}/test`, { method: 'POST' }),
  deleteConnection: (id: string) => apiFetch(`/ats/connections/${id}`, { method: 'DELETE' }),
  // API Keys
  listApiKeys: () => apiFetch('/api-keys'),
  createApiKey: (data: any) => apiFetch('/api-keys', { method: 'POST', body: JSON.stringify(data) }),
  revokeApiKey: (id: string) => apiFetch(`/api-keys/${id}`, { method: 'DELETE' }),
  // Providers
  listProviders: () => apiFetch('/ats/providers'),
  // Usage
  getUsage: (params?: string) => apiFetch(`/usage${params ? `?${params}` : ''}`),
  getUsageStats: (days?: number) => apiFetch(`/usage/stats?days=${days || 7}`),
  // Sync
  syncHistory: (connectionId?: string) => apiFetch(`/ats/sync/history${connectionId ? `?connection_id=${connectionId}` : ''}`),
  triggerSync: (data: any) => apiFetch('/ats/sync/trigger', { method: 'POST', body: JSON.stringify(data) }),
  // Playground - generic
  playgroundRequest: async (method: string, path: string, body?: string, headers?: Record<string, string>) => {
    const apiKey = localStorage.getItem('tb_api_key') || '';
    const start = performance.now();
    const res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { 'X-API-Key': apiKey } : {}),
        ...headers,
      },
      ...(body && method !== 'GET' ? { body } : {}),
    });
    const duration = Math.round(performance.now() - start);
    const responseBody = await res.text();
    let parsed;
    try { parsed = JSON.parse(responseBody); } catch { parsed = responseBody; }
    return { status: res.status, duration, body: parsed, headers: Object.fromEntries(res.headers.entries()) };
  },
};
