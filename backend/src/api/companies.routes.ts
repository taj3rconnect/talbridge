import type { FastifyInstance } from 'fastify';
import { resolveConnection } from './helpers.js';

export async function companyRoutes(app: FastifyInstance) {
  app.get('/', async (request) => {
    const { credentials, connector, connection } = await resolveConnection(request);
    (request as any).entityType = 'company';
    const params = request.query as any;
    return connector.listCompanies(credentials, connection.id, params);
  });

  app.get('/search', async (request) => {
    const { credentials, connector, connection } = await resolveConnection(request);
    (request as any).entityType = 'company';
    const params = request.query as any;
    return connector.searchCompanies(credentials, connection.id, params);
  });

  app.get<{ Params: { id: string } }>('/:id', async (request) => {
    const { credentials, connector, connection } = await resolveConnection(request);
    (request as any).entityType = 'company';
    const company = await connector.getCompany(credentials, connection.id, request.params.id);
    if (!company) throw Object.assign(new Error('Company not found'), { statusCode: 404 });
    return { data: company };
  });
}
