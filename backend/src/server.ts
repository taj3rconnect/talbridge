import Fastify from 'fastify';
import cors from '@fastify/cors';
import { config } from './config.js';
import { healthRoutes } from './api/health.routes.js';
import { connectionRoutes } from './api/connections.routes.js';
import { candidateRoutes } from './api/candidates.routes.js';
import { jobRoutes } from './api/jobs.routes.js';
import { companyRoutes } from './api/companies.routes.js';
import { userRoutes } from './api/users.routes.js';
import { activityRoutes } from './api/activities.routes.js';
import { applicationRoutes } from './api/applications.routes.js';
import { passthroughRoutes } from './api/passthrough.routes.js';
import { apiKeyRoutes } from './api/api-keys.routes.js';
import { usageRoutes } from './api/usage.routes.js';
import { providerRoutes } from './api/providers.routes.js';
import { syncRoutes } from './api/sync.routes.js';
import { authMiddleware } from './api/middleware/auth.js';
import { usageLogger } from './api/middleware/usage-logger.js';

const app = Fastify({
  logger: {
    level: config.logLevel,
    transport: config.env === 'development' ? { target: 'pino-pretty' } : undefined,
  },
});

async function start() {
  // CORS
  await app.register(cors, { origin: config.cors.origin, credentials: true });

  // Global hooks
  app.addHook('onRequest', authMiddleware);
  app.addHook('onResponse', usageLogger);

  // Routes
  await app.register(healthRoutes, { prefix: '/health' });
  await app.register(providerRoutes, { prefix: '/ats/providers' });
  await app.register(connectionRoutes, { prefix: '/ats/connections' });
  await app.register(candidateRoutes, { prefix: '/ats/candidates' });
  await app.register(jobRoutes, { prefix: '/ats/jobs' });
  await app.register(companyRoutes, { prefix: '/ats/companies' });
  await app.register(userRoutes, { prefix: '/ats/users' });
  await app.register(activityRoutes, { prefix: '/ats/activities' });
  await app.register(applicationRoutes, { prefix: '/ats/applications' });
  await app.register(passthroughRoutes, { prefix: '/ats/passthrough' });
  await app.register(syncRoutes, { prefix: '/ats/sync' });
  await app.register(apiKeyRoutes, { prefix: '/api-keys' });
  await app.register(usageRoutes, { prefix: '/usage' });

  // Error handler
  app.setErrorHandler((error, request, reply) => {
    const statusCode = error.statusCode || 500;
    request.log.error(error);
    reply.status(statusCode).send({
      error: error.name || 'InternalServerError',
      message: error.message,
      statusCode,
    });
  });

  await app.listen({ port: config.port, host: config.host });
  app.log.info(`TalBridge API running on http://${config.host}:${config.port}`);
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

export { app };
