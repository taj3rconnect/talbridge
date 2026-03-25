import axios from 'axios';
import { redis } from '../../utils/redis.js';

const JD_API_BASE = 'https://api.jobdiva.com/apiv2';
const TOKEN_TTL = 86400; // 24 hours

export async function getJobDivaToken(
  credentials: Record<string, string>,
  connectionId: string,
): Promise<string> {
  const cacheKey = `ats:token:${connectionId}`;

  // Check cache
  const cached = await redis.get(cacheKey);
  if (cached) return cached;

  // Login
  const { data } = await axios.post(`${JD_API_BASE}/v2/login`, {
    clientId: credentials.client_id,
    userName: credentials.username,
    password: credentials.password,
  });

  const token = typeof data === 'string' ? data : data.token || data;

  if (!token || token === '') {
    throw new Error('JobDiva login returned empty token — check credentials');
  }

  // Cache token
  await redis.set(cacheKey, token, 'EX', TOKEN_TTL);

  return token;
}

export async function clearJobDivaToken(connectionId: string): Promise<void> {
  await redis.del(`ats:token:${connectionId}`);
}

export function getAuthHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

export { JD_API_BASE };
