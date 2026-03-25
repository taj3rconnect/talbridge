import type { FastifyInstance } from 'fastify';
import { resolveConnection } from './helpers.js';
import type { PassthroughRequest } from '../core/types.js';

export async function passthroughRoutes(app: FastifyInstance) {
  app.post('/', async (request) => {
    const { credentials, connector, connection } = await resolveConnection(request);
    (request as any).entityType = 'passthrough';
    const passthroughReq = request.body as PassthroughRequest;
    const result = await connector.passthrough(credentials, connection.id, passthroughReq);
    return { data: result };
  });
}
