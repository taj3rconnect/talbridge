import type { FastifyInstance } from 'fastify';
import { resolveConnection } from './helpers.js';

export async function activityRoutes(app: FastifyInstance) {
  app.get('/', async (request) => {
    const { credentials, connector, connection } = await resolveConnection(request);
    (request as any).entityType = 'activity';
    const params = request.query as any;
    return connector.listActivities(credentials, connection.id, params);
  });

  app.post('/', async (request, reply) => {
    const { credentials, connector, connection } = await resolveConnection(request);
    (request as any).entityType = 'activity';
    const activity = await connector.createActivity(credentials, connection.id, request.body as any);
    return reply.status(201).send({ data: activity });
  });
}
