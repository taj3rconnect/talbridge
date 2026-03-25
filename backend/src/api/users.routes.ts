import type { FastifyInstance } from 'fastify';
import { resolveConnection } from './helpers.js';

export async function userRoutes(app: FastifyInstance) {
  app.get('/', async (request) => {
    const { credentials, connector, connection } = await resolveConnection(request);
    (request as any).entityType = 'user';
    const params = request.query as any;
    return connector.listUsers(credentials, connection.id, params);
  });

  app.get<{ Params: { id: string } }>('/:id', async (request) => {
    const { credentials, connector, connection } = await resolveConnection(request);
    (request as any).entityType = 'user';
    const user = await connector.getUser(credentials, connection.id, request.params.id);
    if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 });
    return { data: user };
  });
}
