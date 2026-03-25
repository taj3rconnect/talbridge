import type { FastifyInstance } from 'fastify';
import { db, schema } from '../db/index.js';
import { desc, eq, sql, and, gte } from 'drizzle-orm';

export async function usageRoutes(app: FastifyInstance) {
  // Get usage logs
  app.get<{ Querystring: { limit?: string; api_key_id?: string; days?: string } }>('/', async (request) => {
    const limit = parseInt(request.query.limit || '50', 10);
    const days = parseInt(request.query.days || '7', 10);
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const conditions = [gte(schema.usageLogs.createdAt, since)];
    if (request.query.api_key_id) {
      conditions.push(eq(schema.usageLogs.apiKeyId, request.query.api_key_id));
    }

    const logs = await db
      .select()
      .from(schema.usageLogs)
      .where(and(...conditions))
      .orderBy(desc(schema.usageLogs.createdAt))
      .limit(limit);

    return { data: logs };
  });

  // Get usage summary/stats
  app.get('/stats', async (request) => {
    const days = parseInt((request.query as any).days || '7', 10);
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const [stats] = await db
      .select({
        total_requests: sql<number>`count(*)::int`,
        avg_response_time: sql<number>`avg(${schema.usageLogs.responseTimeMs})::int`,
        error_count: sql<number>`count(*) filter (where ${schema.usageLogs.statusCode} >= 400)::int`,
        unique_keys: sql<number>`count(distinct ${schema.usageLogs.apiKeyId})::int`,
      })
      .from(schema.usageLogs)
      .where(gte(schema.usageLogs.createdAt, since));

    // Per-endpoint breakdown
    const endpoints = await db
      .select({
        method: schema.usageLogs.method,
        path: schema.usageLogs.path,
        count: sql<number>`count(*)::int`,
        avg_ms: sql<number>`avg(${schema.usageLogs.responseTimeMs})::int`,
      })
      .from(schema.usageLogs)
      .where(gte(schema.usageLogs.createdAt, since))
      .groupBy(schema.usageLogs.method, schema.usageLogs.path)
      .orderBy(sql`count(*) desc`)
      .limit(20);

    // Daily breakdown
    const daily = await db
      .select({
        date: sql<string>`date(${schema.usageLogs.createdAt})`,
        count: sql<number>`count(*)::int`,
        errors: sql<number>`count(*) filter (where ${schema.usageLogs.statusCode} >= 400)::int`,
      })
      .from(schema.usageLogs)
      .where(gte(schema.usageLogs.createdAt, since))
      .groupBy(sql`date(${schema.usageLogs.createdAt})`)
      .orderBy(sql`date(${schema.usageLogs.createdAt})`);

    return {
      data: {
        period_days: days,
        ...stats,
        endpoints,
        daily,
      },
    };
  });
}
