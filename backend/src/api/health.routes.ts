import type { FastifyInstance } from 'fastify';
import { db } from '../db/index.js';
import { redis } from '../utils/redis.js';
import { sql } from 'drizzle-orm';

export async function healthRoutes(app: FastifyInstance) {
  app.get('/', async () => {
    let dbOk = false;
    let redisOk = false;

    try {
      await db.execute(sql`SELECT 1`);
      dbOk = true;
    } catch {}

    try {
      await redis.ping();
      redisOk = true;
    } catch {}

    return {
      status: dbOk && redisOk ? 'healthy' : 'degraded',
      version: '0.1.0',
      uptime: process.uptime(),
      services: { database: dbOk ? 'up' : 'down', redis: redisOk ? 'up' : 'down' },
      timestamp: new Date().toISOString(),
    };
  });
}
