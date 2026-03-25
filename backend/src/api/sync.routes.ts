import type { FastifyInstance } from 'fastify';
import { db, schema } from '../db/index.js';
import { eq, desc } from 'drizzle-orm';

export async function syncRoutes(app: FastifyInstance) {
  // Trigger manual sync
  app.post<{ Body: { connection_id: string; entity_types?: string[] } }>('/trigger', async (request, reply) => {
    const { connection_id, entity_types } = request.body;

    if (!connection_id) {
      return reply.status(400).send({ error: 'connection_id is required' });
    }

    const types = entity_types || ['candidates', 'jobs', 'companies', 'users'];

    // Create sync run records
    const runs = await Promise.all(
      types.map((entityType) =>
        db.insert(schema.syncRuns).values({
          connectionId: connection_id,
          entityType,
          status: 'running',
        }).returning()
      )
    );

    return reply.status(202).send({
      data: {
        message: 'Sync triggered',
        sync_runs: runs.flat(),
      },
    });
  });

  // List sync history
  app.get<{ Querystring: { connection_id?: string; limit?: string } }>('/history', async (request) => {
    const limit = parseInt(request.query.limit || '20', 10);

    let query = db.select().from(schema.syncRuns).orderBy(desc(schema.syncRuns.startedAt)).limit(limit);

    if (request.query.connection_id) {
      query = query.where(eq(schema.syncRuns.connectionId, request.query.connection_id)) as any;
    }

    const runs = await query;
    return { data: runs };
  });
}
