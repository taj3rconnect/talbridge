import type { FastifyRequest, FastifyReply } from 'fastify';
import { db, schema } from '../../db/index.js';

export async function usageLogger(request: FastifyRequest, reply: FastifyReply) {
  // Skip health checks
  if (request.url.startsWith('/health')) return;

  try {
    await db.insert(schema.usageLogs).values({
      apiKeyId: (request as any).apiKeyId || null,
      organizationId: (request as any).organizationId || null,
      method: request.method,
      path: request.url,
      statusCode: reply.statusCode,
      responseTimeMs: Math.round(reply.elapsedTime),
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || null,
      provider: (request as any).provider || null,
      entityType: (request as any).entityType || null,
    });
  } catch (err) {
    request.log.error(err, 'Failed to log usage');
  }
}
