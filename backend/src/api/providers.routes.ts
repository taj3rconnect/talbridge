import type { FastifyInstance } from 'fastify';
import { db, schema } from '../db/index.js';
import { eq } from 'drizzle-orm';
import { getAvailableProviders } from '../connectors/registry.js';

export async function providerRoutes(app: FastifyInstance) {
  // List all supported providers
  app.get('/', async () => {
    const dbProviders = await db.select().from(schema.providers).where(eq(schema.providers.isActive, true));
    const registeredProviders = getAvailableProviders();

    return {
      data: dbProviders.map((p) => ({
        ...p,
        available_tracks: registeredProviders.find((r) => r.id === p.id)?.tracks || [],
      })),
    };
  });

  // Get single provider details
  app.get<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const [provider] = await db
      .select()
      .from(schema.providers)
      .where(eq(schema.providers.id, request.params.id))
      .limit(1);

    if (!provider) {
      return reply.status(404).send({ error: 'Provider not found' });
    }
    return { data: provider };
  });
}
