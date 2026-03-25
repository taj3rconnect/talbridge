import type { FastifyInstance } from 'fastify';
import { resolveConnection } from './helpers.js';

export async function jobRoutes(app: FastifyInstance) {
  app.get('/', async (request) => {
    const { credentials, connector, connection } = await resolveConnection(request);
    (request as any).entityType = 'job';
    const params = request.query as any;
    return connector.listJobs(credentials, connection.id, params);
  });

  app.get('/search', async (request) => {
    const { credentials, connector, connection } = await resolveConnection(request);
    (request as any).entityType = 'job';
    const params = request.query as any;
    return connector.searchJobs(credentials, connection.id, params);
  });

  app.get<{ Params: { id: string } }>('/:id', async (request) => {
    const { credentials, connector, connection } = await resolveConnection(request);
    (request as any).entityType = 'job';
    const job = await connector.getJob(credentials, connection.id, request.params.id);
    if (!job) throw Object.assign(new Error('Job not found'), { statusCode: 404 });
    return { data: job };
  });
}
