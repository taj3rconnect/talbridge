import type { FastifyRequest } from 'fastify';
import { db, schema } from '../db/index.js';
import { eq } from 'drizzle-orm';
import { decryptCredentials } from '../utils/encryption.js';
import { getConnector } from '../connectors/registry.js';
import type { AtsConnector } from '../core/connector.interface.js';

export interface ResolvedConnection {
  connection: typeof schema.atsConnections.$inferSelect;
  credentials: Record<string, string>;
  connector: AtsConnector;
}

export async function resolveConnection(request: FastifyRequest): Promise<ResolvedConnection> {
  const connectionId = (request.query as any).connection_id || (request.headers['x-connection-id'] as string);

  if (!connectionId) {
    throw Object.assign(new Error('connection_id query param or X-Connection-Id header required'), { statusCode: 400 });
  }

  const [connection] = await db
    .select()
    .from(schema.atsConnections)
    .where(eq(schema.atsConnections.id, connectionId))
    .limit(1);

  if (!connection) {
    throw Object.assign(new Error(`Connection ${connectionId} not found`), { statusCode: 404 });
  }

  const credentials = decryptCredentials(connection.credentials);
  const connector = getConnector(connection.provider, connection.accessMode);

  // Tag request for usage logging
  (request as any).provider = connection.provider;

  return { connection, credentials, connector };
}
