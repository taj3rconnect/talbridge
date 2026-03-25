import type { FastifyInstance } from 'fastify';
import { db, schema } from '../db/index.js';
import { eq, and } from 'drizzle-orm';
import { encryptCredentials, decryptCredentials } from '../utils/encryption.js';
import { getConnector } from '../connectors/registry.js';

export async function connectionRoutes(app: FastifyInstance) {
  // List connections
  app.get('/', async (request) => {
    const orgId = (request as any).organizationId;
    const where = orgId
      ? eq(schema.atsConnections.organizationId, orgId)
      : undefined;

    const connections = await db
      .select({
        id: schema.atsConnections.id,
        organizationId: schema.atsConnections.organizationId,
        provider: schema.atsConnections.provider,
        accessMode: schema.atsConnections.accessMode,
        displayName: schema.atsConnections.displayName,
        status: schema.atsConnections.status,
        statusMessage: schema.atsConnections.statusMessage,
        lastSyncAt: schema.atsConnections.lastSyncAt,
        settings: schema.atsConnections.settings,
        createdAt: schema.atsConnections.createdAt,
      })
      .from(schema.atsConnections)
      .where(where || undefined);

    return { data: connections };
  });

  // Get single connection
  app.get<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const [connection] = await db
      .select({
        id: schema.atsConnections.id,
        organizationId: schema.atsConnections.organizationId,
        provider: schema.atsConnections.provider,
        accessMode: schema.atsConnections.accessMode,
        displayName: schema.atsConnections.displayName,
        status: schema.atsConnections.status,
        statusMessage: schema.atsConnections.statusMessage,
        lastSyncAt: schema.atsConnections.lastSyncAt,
        fieldMappings: schema.atsConnections.fieldMappings,
        settings: schema.atsConnections.settings,
        createdAt: schema.atsConnections.createdAt,
      })
      .from(schema.atsConnections)
      .where(eq(schema.atsConnections.id, request.params.id))
      .limit(1);

    if (!connection) {
      return reply.status(404).send({ error: 'Not found', message: 'Connection not found' });
    }
    return { data: connection };
  });

  // Create connection
  app.post<{
    Body: {
      provider: string;
      access_mode?: string;
      display_name?: string;
      credentials: Record<string, string>;
      organization_id?: string;
      settings?: Record<string, unknown>;
    };
  }>('/', async (request, reply) => {
    const { provider, access_mode, display_name, credentials, organization_id, settings } = request.body;

    if (!provider || !credentials) {
      return reply.status(400).send({ error: 'Bad Request', message: 'provider and credentials are required' });
    }

    const orgId = organization_id || (request as any).organizationId;

    const [connection] = await db.insert(schema.atsConnections).values({
      organizationId: orgId,
      provider,
      accessMode: access_mode || 'api',
      displayName: display_name || provider,
      credentials: encryptCredentials(credentials),
      status: 'pending',
      settings: settings || {},
    }).returning();

    return reply.status(201).send({ data: connection });
  });

  // Update connection
  app.patch<{
    Params: { id: string };
    Body: {
      display_name?: string;
      credentials?: Record<string, string>;
      access_mode?: string;
      field_mappings?: Record<string, string>;
      settings?: Record<string, unknown>;
    };
  }>('/:id', async (request, reply) => {
    const updates: Record<string, any> = { updatedAt: new Date() };

    if (request.body.display_name) updates.displayName = request.body.display_name;
    if (request.body.access_mode) updates.accessMode = request.body.access_mode;
    if (request.body.credentials) updates.credentials = encryptCredentials(request.body.credentials);
    if (request.body.field_mappings) updates.fieldMappings = request.body.field_mappings;
    if (request.body.settings) updates.settings = request.body.settings;

    const [updated] = await db
      .update(schema.atsConnections)
      .set(updates)
      .where(eq(schema.atsConnections.id, request.params.id))
      .returning();

    if (!updated) {
      return reply.status(404).send({ error: 'Not found' });
    }
    return { data: updated };
  });

  // Delete connection
  app.delete<{ Params: { id: string } }>('/:id', async (request, reply) => {
    await db.delete(schema.atsConnections).where(eq(schema.atsConnections.id, request.params.id));
    return reply.status(204).send();
  });

  // Test connection
  app.post<{ Params: { id: string } }>('/:id/test', async (request, reply) => {
    const [connection] = await db
      .select()
      .from(schema.atsConnections)
      .where(eq(schema.atsConnections.id, request.params.id))
      .limit(1);

    if (!connection) {
      return reply.status(404).send({ error: 'Not found' });
    }

    try {
      const credentials = decryptCredentials(connection.credentials);
      const connector = getConnector(connection.provider, connection.accessMode);
      const result = await connector.testConnection(credentials, connection.id);

      await db.update(schema.atsConnections).set({
        status: result.success ? 'connected' : (result.message === 'CAPTCHA_REQUIRED' ? 'pending' : 'error'),
        statusMessage: result.message,
        updatedAt: new Date(),
      }).where(eq(schema.atsConnections.id, connection.id));

      // If CAPTCHA required, include the screenshot
      if (result.message === 'CAPTCHA_REQUIRED') {
        const { JobDivaBrowserSession } = await import('../connectors/jobdiva-browser/browser/session.js');
        const session = new JobDivaBrowserSession(connection.id);
        const screenshot = await session.getCaptchaScreenshot();
        return {
          data: {
            ...result,
            captcha_required: true,
            captcha_image: screenshot ? `data:image/png;base64,${screenshot}` : null,
          },
        };
      }

      return { data: result };
    } catch (err: any) {
      // Handle CAPTCHA error from login flow
      if (err.captcha) {
        const { JobDivaBrowserSession } = await import('../connectors/jobdiva-browser/browser/session.js');
        const session = new JobDivaBrowserSession(connection.id);
        const screenshot = await session.getCaptchaScreenshot();

        await db.update(schema.atsConnections).set({
          status: 'pending',
          statusMessage: 'CAPTCHA_REQUIRED',
          updatedAt: new Date(),
        }).where(eq(schema.atsConnections.id, connection.id));

        return {
          data: {
            success: false,
            message: 'CAPTCHA_REQUIRED',
            captcha_required: true,
            captcha_image: screenshot ? `data:image/png;base64,${screenshot}` : null,
            provider: connection.provider,
          },
        };
      }

      await db.update(schema.atsConnections).set({
        status: 'error',
        statusMessage: err.message,
        updatedAt: new Date(),
      }).where(eq(schema.atsConnections.id, connection.id));

      return reply.status(400).send({
        error: 'Connection test failed',
        message: err.message,
      });
    }
  });

  // Submit CAPTCHA solution for browser connections
  app.post<{ Params: { id: string }; Body: { solution: string } }>('/:id/captcha', async (request, reply) => {
    const [connection] = await db
      .select()
      .from(schema.atsConnections)
      .where(eq(schema.atsConnections.id, request.params.id))
      .limit(1);

    if (!connection) {
      return reply.status(404).send({ error: 'Not found' });
    }

    if (connection.accessMode !== 'browser') {
      return reply.status(400).send({ error: 'CAPTCHA only applies to browser connections' });
    }

    try {
      const { JobDivaBrowserSession } = await import('../connectors/jobdiva-browser/browser/session.js');
      const session = new JobDivaBrowserSession(connection.id);
      const result = await session.submitCaptcha(request.body.solution);

      if (result.success) {
        await db.update(schema.atsConnections).set({
          status: 'connected',
          statusMessage: result.message,
          updatedAt: new Date(),
        }).where(eq(schema.atsConnections.id, connection.id));
      }

      // If still failing, return fresh screenshot
      if (!result.success) {
        const screenshot = await session.getCaptchaScreenshot();
        return {
          data: {
            ...result,
            captcha_required: true,
            captcha_image: screenshot ? `data:image/png;base64,${screenshot}` : null,
          },
        };
      }

      return { data: result };
    } catch (err: any) {
      return reply.status(500).send({ error: 'CAPTCHA submission failed', message: err.message });
    }
  });

  // Import cookies from user's browser session
  app.post<{ Params: { id: string }; Body: { cookies: any[] } }>('/:id/import-cookies', async (request, reply) => {
    const [connection] = await db
      .select()
      .from(schema.atsConnections)
      .where(eq(schema.atsConnections.id, request.params.id))
      .limit(1);

    if (!connection) {
      return reply.status(404).send({ error: 'Not found' });
    }

    const { cookies } = request.body;
    if (!cookies || !Array.isArray(cookies)) {
      return reply.status(400).send({ error: 'cookies array is required' });
    }

    try {
      const { redis } = await import('../utils/redis.js');
      const { config } = await import('../config.js');
      const cookieKey = `ats:browser:cookies:${connection.id}`;
      await redis.set(cookieKey, JSON.stringify(cookies), 'EX', config.browser.sessionTtl);

      await db.update(schema.atsConnections).set({
        status: 'connected',
        statusMessage: `Browser session imported (${cookies.length} cookies)`,
        updatedAt: new Date(),
      }).where(eq(schema.atsConnections.id, connection.id));

      return { data: { success: true, message: `Imported ${cookies.length} cookies. Browser session ready.` } };
    } catch (err: any) {
      return reply.status(500).send({ error: err.message });
    }
  });

  // Get CAPTCHA screenshot for a browser connection
  app.get<{ Params: { id: string } }>('/:id/captcha', async (request, reply) => {
    try {
      const { JobDivaBrowserSession } = await import('../connectors/jobdiva-browser/browser/session.js');
      const session = new JobDivaBrowserSession(request.params.id);
      const screenshot = await session.getCaptchaScreenshot();
      if (!screenshot) {
        return reply.status(404).send({ error: 'No CAPTCHA pending' });
      }
      return { data: { captcha_image: `data:image/png;base64,${screenshot}` } };
    } catch (err: any) {
      return reply.status(500).send({ error: err.message });
    }
  });
}
