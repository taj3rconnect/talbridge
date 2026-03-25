import type { FastifyInstance } from 'fastify';
import { resolveConnection } from './helpers.js';

export async function applicationRoutes(app: FastifyInstance) {
  app.get('/', async (request) => {
    const { credentials, connector, connection } = await resolveConnection(request);
    (request as any).entityType = 'application';
    const params = request.query as any;
    return connector.listApplications(credentials, connection.id, params);
  });

  app.get<{ Params: { id: string } }>('/:id', async (request) => {
    const { credentials, connector, connection } = await resolveConnection(request);
    (request as any).entityType = 'application';
    const application = await connector.getApplication(credentials, connection.id, request.params.id);
    if (!application) throw Object.assign(new Error('Application not found'), { statusCode: 404 });
    return { data: application };
  });
}
