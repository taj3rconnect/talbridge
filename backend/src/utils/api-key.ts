import { randomBytes, createHash } from 'crypto';
import { config } from '../config.js';

export function generateApiKey(): { key: string; hash: string; prefix: string } {
  const rawKey = randomBytes(config.apiKey.length).toString('base64url');
  const key = `${config.apiKey.prefix}${rawKey}`;
  const hash = hashApiKey(key);
  const prefix = key.substring(0, 12) + '...';

  return { key, hash, prefix };
}

export function hashApiKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}
