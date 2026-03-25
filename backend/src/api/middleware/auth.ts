import type { FastifyRequest, FastifyReply } from 'fastify';
import { db, schema } from '../../db/index.js';
import { eq, and } from 'drizzle-orm';
import { hashApiKey } from '../../utils/api-key.js';

// Routes that don't require authentication
const PUBLIC_PATHS = ['/health', '/ats/providers'];

export async function authMiddleware(request: FastifyRequest, reply: FastifyReply) {
  // Skip auth for public paths
  if (PUBLIC_PATHS.some(p => request.url.startsWith(p))) return;

  // In development, allow requests without API key
  if (process.env.NODE_ENV === 'development' && !request.headers['x-api-key']) {
    (request as any).apiKeyId = null;
    (request as any).organizationId = null;
    return;
  }

  const apiKey = request.headers['x-api-key'] as string;
  if (!apiKey) {
    return reply.status(401).send({ error: 'Unauthorized', message: 'Missing X-API-Key header' });
  }

  const keyHash = hashApiKey(apiKey);
  const [key] = await db
    .select()
    .from(schema.apiKeys)
    .where(and(eq(schema.apiKeys.keyHash, keyHash), eq(schema.apiKeys.isActive, true)))
    .limit(1);

  if (!key) {
    return reply.status(401).send({ error: 'Unauthorized', message: 'Invalid API key' });
  }

  if (key.expiresAt && key.expiresAt < new Date()) {
    return reply.status(401).send({ error: 'Unauthorized', message: 'API key expired' });
  }

  // Update last used
  await db.update(schema.apiKeys).set({ lastUsedAt: new Date() }).where(eq(schema.apiKeys.id, key.id));

  // Attach to request
  (request as any).apiKeyId = key.id;
  (request as any).organizationId = key.organizationId;
}
