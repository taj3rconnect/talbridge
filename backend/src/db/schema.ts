import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  jsonb,
  boolean,
  integer,
  bigint,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// ─── API Keys ────────────────────────────────────────────
export const apiKeys = pgTable('api_keys', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  keyHash: varchar('key_hash', { length: 255 }).notNull().unique(),
  keyPrefix: varchar('key_prefix', { length: 20 }).notNull(), // tb_xxxx... (first 12 chars for display)
  organizationId: uuid('organization_id').references(() => organizations.id),
  scopes: jsonb('scopes').$type<string[]>().default([]),
  rateLimit: integer('rate_limit').default(100), // requests per minute
  isActive: boolean('is_active').default(true).notNull(),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// ─── Organizations (tenants/customers) ───────────────────
export const organizations = pgTable('organizations', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  slug: varchar('slug', { length: 100 }).notNull().unique(),
  settings: jsonb('settings').$type<Record<string, unknown>>().default({}),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// ─── ATS Connections ─────────────────────────────────────
export const atsConnections = pgTable('ats_connections', {
  id: uuid('id').defaultRandom().primaryKey(),
  organizationId: uuid('organization_id').references(() => organizations.id).notNull(),
  provider: varchar('provider', { length: 50 }).notNull(), // 'jobdiva', 'ceipal', 'bullhorn'
  accessMode: varchar('access_mode', { length: 20 }).notNull().default('api'), // 'api' | 'browser' | 'auto'
  displayName: varchar('display_name', { length: 255 }),
  credentials: text('credentials').notNull(), // AES-256-GCM encrypted JSON
  status: varchar('status', { length: 20 }).notNull().default('pending'), // pending, connected, error, disconnected
  statusMessage: text('status_message'),
  lastSyncAt: timestamp('last_sync_at', { withTimezone: true }),
  syncCursor: jsonb('sync_cursor').$type<Record<string, string>>().default({}),
  fieldMappings: jsonb('field_mappings').$type<Record<string, string>>().default({}),
  settings: jsonb('settings').$type<Record<string, unknown>>().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index('idx_connections_org').on(table.organizationId),
  index('idx_connections_provider').on(table.provider),
]);

// ─── Cached ATS Entities ─────────────────────────────────
export const atsEntities = pgTable('ats_entities', {
  id: uuid('id').defaultRandom().primaryKey(),
  connectionId: uuid('connection_id').references(() => atsConnections.id, { onDelete: 'cascade' }).notNull(),
  entityType: varchar('entity_type', { length: 50 }).notNull(), // 'candidate', 'job', 'application', etc.
  remoteId: varchar('remote_id', { length: 255 }).notNull(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  remoteData: jsonb('remote_data').$type<Record<string, unknown>>(),
  hash: varchar('hash', { length: 64 }), // SHA-256 of data for change detection
  lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex('idx_entities_unique').on(table.connectionId, table.entityType, table.remoteId),
  index('idx_entities_type').on(table.connectionId, table.entityType),
]);

// ─── Sync Runs ───────────────────────────────────────────
export const syncRuns = pgTable('sync_runs', {
  id: uuid('id').defaultRandom().primaryKey(),
  connectionId: uuid('connection_id').references(() => atsConnections.id, { onDelete: 'cascade' }).notNull(),
  entityType: varchar('entity_type', { length: 50 }).notNull(),
  status: varchar('status', { length: 20 }).notNull().default('running'), // running, completed, failed
  recordsProcessed: integer('records_processed').default(0),
  recordsCreated: integer('records_created').default(0),
  recordsUpdated: integer('records_updated').default(0),
  recordsFailed: integer('records_failed').default(0),
  errorMessage: text('error_message'),
  startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  durationMs: integer('duration_ms'),
}, (table) => [
  index('idx_sync_runs_connection').on(table.connectionId),
]);

// ─── Usage Logs ──────────────────────────────────────────
export const usageLogs = pgTable('usage_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  apiKeyId: uuid('api_key_id').references(() => apiKeys.id),
  organizationId: uuid('organization_id').references(() => organizations.id),
  method: varchar('method', { length: 10 }).notNull(),
  path: varchar('path', { length: 500 }).notNull(),
  statusCode: integer('status_code'),
  provider: varchar('provider', { length: 50 }),
  entityType: varchar('entity_type', { length: 50 }),
  responseTimeMs: integer('response_time_ms'),
  requestBody: jsonb('request_body'),
  errorMessage: text('error_message'),
  ipAddress: varchar('ip_address', { length: 45 }),
  userAgent: text('user_agent'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index('idx_usage_org').on(table.organizationId),
  index('idx_usage_created').on(table.createdAt),
  index('idx_usage_api_key').on(table.apiKeyId),
]);

// ─── Providers metadata ──────────────────────────────────
export const providers = pgTable('providers', {
  id: varchar('id', { length: 50 }).primaryKey(), // 'jobdiva', 'ceipal', etc.
  displayName: varchar('display_name', { length: 100 }).notNull(),
  logoUrl: varchar('logo_url', { length: 500 }),
  website: varchar('website', { length: 500 }),
  category: varchar('category', { length: 50 }), // 'ats', 'hris', 'crm'
  tracks: jsonb('tracks').$type<Record<string, { credential_fields: Array<{ key: string; label: string; type: string; required: boolean; default?: string }> }>>().notNull(),
  defaultTrack: varchar('default_track', { length: 20 }).default('api'),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});
