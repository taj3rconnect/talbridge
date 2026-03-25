import 'dotenv/config';

export const config = {
  port: parseInt(process.env.PORT || '8016', 10),
  host: process.env.HOST || '0.0.0.0',

  database: {
    url: process.env.DATABASE_URL || 'postgres://talbridge:talbridge@localhost:5439/talbridge',
  },

  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6387',
  },

  encryption: {
    key: process.env.ENCRYPTION_KEY || 'talbridge-dev-encryption-key-32b!',
  },

  cors: {
    origin: (process.env.CORS_ORIGIN || 'http://localhost:3016').split(',').map(s => s.trim()),
  },

  // API key settings
  apiKey: {
    prefix: 'tb_',
    length: 48,
  },

  // Browser pool settings
  browser: {
    maxConcurrent: parseInt(process.env.BROWSER_MAX_CONCURRENT || '5', 10),
    sessionTtl: parseInt(process.env.BROWSER_SESSION_TTL || '1800', 10), // 30 min
    headless: process.env.BROWSER_HEADLESS !== 'false',
  },

  // Rate limiting
  rateLimit: {
    max: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
    timeWindow: process.env.RATE_LIMIT_WINDOW || '1 minute',
  },

  env: process.env.NODE_ENV || 'development',
  logLevel: process.env.LOG_LEVEL || 'info',
} as const;
