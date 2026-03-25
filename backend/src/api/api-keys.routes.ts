import type { FastifyInstance } from 'fastify';
import { db, schema } from '../db/index.js';
import { eq } from 'drizzle-orm';
import { generateApiKey, hashApiKey } from '../utils/api-key.js';

export async function apiKeyRoutes(app: FastifyInstance) {
  // List API keys
  app.get('/', async () => {
    const keys = await db.select({
      id: schema.apiKeys.id,
      name: schema.apiKeys.name,
      keyPrefix: schema.apiKeys.keyPrefix,
      organizationId: schema.apiKeys.organizationId,
      scopes: schema.apiKeys.scopes,
      rateLimit: schema.apiKeys.rateLimit,
      isActive: schema.apiKeys.isActive,
      lastUsedAt: schema.apiKeys.lastUsedAt,
      expiresAt: schema.apiKeys.expiresAt,
      createdAt: schema.apiKeys.createdAt,
    }).from(schema.apiKeys);

    return { data: keys };
  });

  // Create API key
  app.post<{
    Body: {
      name: string;
      organization_id?: string;
      scopes?: string[];
      rate_limit?: number;
      expires_at?: string;
    };
  }>('/', async (request, reply) => {
    const { name, organization_id, scopes, rate_limit, expires_at } = request.body;

    if (!name) {
      return reply.status(400).send({ error: 'Bad Request', message: 'name is required' });
    }

    const { key, hash, prefix } = generateApiKey();

    const [apiKey] = await db.insert(schema.apiKeys).values({
      name,
      keyHash: hash,
      keyPrefix: prefix,
      organizationId: organization_id || null,
      scopes: scopes || [],
      rateLimit: rate_limit || 100,
      expiresAt: expires_at ? new Date(expires_at) : null,
    }).returning();

    // Return the full key ONLY on creation
    return reply.status(201).send({
      data: {
        ...apiKey,
        key, // Only shown once
      },
    });
  });

  // Revoke API key
  app.delete<{ Params: { id: string } }>('/:id', async (request, reply) => {
    await db.update(schema.apiKeys).set({ isActive: false, updatedAt: new Date() })
      .where(eq(schema.apiKeys.id, request.params.id));
    return reply.status(204).send();
  });

  // Update API key
  app.patch<{
    Params: { id: string };
    Body: { name?: string; scopes?: string[]; rate_limit?: number; is_active?: boolean };
  }>('/:id', async (request, reply) => {
    const updates: Record<string, any> = { updatedAt: new Date() };
    if (request.body.name) updates.name = request.body.name;
    if (request.body.scopes) updates.scopes = request.body.scopes;
    if (request.body.rate_limit) updates.rateLimit = request.body.rate_limit;
    if (request.body.is_active !== undefined) updates.isActive = request.body.is_active;

    const [updated] = await db.update(schema.apiKeys).set(updates)
      .where(eq(schema.apiKeys.id, request.params.id))
      .returning();

    if (!updated) return reply.status(404).send({ error: 'Not found' });
    return { data: updated };
  });
}
