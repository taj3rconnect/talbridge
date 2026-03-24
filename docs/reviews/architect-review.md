# Senior System Architect Review: TalBridge PRD v1.0

**Reviewer:** Senior System Architect (Fortune 100 perspective)
**Date:** 2026-03-24
**PRD Version:** 1.0 (Draft)
**Review Scope:** Full architectural review -- data flow, security, scalability, resilience, production readiness

---

## Overall Assessment

This is a well-conceived product with a clear problem statement and a defensible market position. The "unified API over fragmented providers" pattern is proven (Plaid for banking, Twilio for communications, Merge.dev for HR), and applying it to the ATS staffing vertical with self-hosted deployment and browser-based connectors as differentiators is strategically sound. The PRD demonstrates genuine domain expertise -- the data model covers staffing-specific entities (submittals, spread data, billing records) that generic competitors miss, and the dual-track connector approach (API + browser fallback) addresses a real gap in the market.

The Phase 1 scope is appropriately constrained. Building the foundation (auth, logging, one connector) before scaling horizontally to more connectors is the correct sequencing. I have seen too many integration platforms try to launch with 10 connectors and ship none of them well. The decision to start with JobDiva -- the ATS the team already has deep integration experience with -- reduces risk considerably.

However, there are meaningful architectural gaps that will cause pain if not addressed before production deployment. The most critical concerns are: (1) the lack of any authentication on the admin dashboard combined with full CRUD over credentials and API keys, (2) missing idempotency guarantees on write operations, (3) the usage log table design that will become a serious performance problem within weeks of real traffic, (4) insufficient credential lifecycle management, and (5) the passthrough endpoint being a wide-open proxy to external APIs. None of these are fatal -- they are all solvable within Phase 1 scope -- but they require deliberate attention during implementation.

---

## Architecture Strengths

**1. Connector abstraction is well-layered.** The three-tier approach (interface contract, registry, per-provider implementation) with a clear file structure (auth.ts, mapper.ts, types.ts, connector.ts per provider) is clean. The capabilities declaration pattern means the core API can introspect what a connector supports without try/catch guesswork. The passthrough endpoint as an escape hatch is pragmatic and avoids the "lowest common denominator" trap that kills many unified APIs.

**2. Security fundamentals are solid for Phase 1.** SHA-256 hashed API keys with prefix+hint display, AES-256-GCM for credential encryption with IV+authTag+ciphertext stored as BYTEA, sensitive header redaction in logs -- these are the right primitives. Many startups store API keys in plaintext or use reversible encoding. This PRD gets it right.

**3. The data model separates concerns correctly.** Keeping `ats_entities` (cached ATS data) separate from `api_usage_logs` (telemetry) separate from `ats_connections` (configuration) means each can be optimized independently. The JSONB columns for `data`, `remote_data`, `config`, and `field_mappings` provide the flexibility needed when every ATS has a different shape, while the relational columns (`customer_id`, `provider`, `status`) preserve queryability for the common operations.

**4. Technology choices are defensible.** Fastify over Express for an API gateway is correct -- the schema validation is built-in, the plugin architecture is mature, and the performance ceiling is meaningfully higher. Raw `node-postgres` over an ORM is the right call for a system where you need precise control over query plans, especially for the usage log queries. PostgreSQL 16 with JSONB is the right fit for this workload (structured metadata + flexible entity data).

**5. The request lifecycle is well-documented.** The 6-step flow (auth, log start, route, connector, response, log end) with fire-and-forget for non-critical writes is the correct pattern for an API gateway. Most PRDs at this stage hand-wave the data flow; this one specifies it step by step.

**6. Async log writes.** The fire-and-forget pattern for usage logs and `last_used_at` updates is correct. Blocking the API response on telemetry writes is a mistake I have seen cause p99 latency spikes at multiple companies. Good instinct here.

---

## Architecture Weaknesses

**1. Admin dashboard with zero authentication is a critical liability.** The PRD says "internal network only" but provides no enforcement mechanism. There is no IP allowlist, no middleware check, no network policy. In Docker Compose, both the admin and customer API routes live on the same Fastify server on port 8016. Unless there is a reverse proxy or firewall rule that strips `/admin/*` routes from the public interface, anyone who can reach port 8016 can create customers, generate API keys, view all usage logs, and read encrypted credentials (which they could decrypt if they also obtain the encryption key). Even for "Phase 1 internal use," this is unacceptable for a system handling ATS credentials. At minimum: basic auth on admin routes, or a separate admin server on a different port.

**2. No idempotency model for write operations.** The API supports `POST /v1/activities`, `POST /v1/candidates` (create), `PATCH /v1/jobs` (update), and `POST /v1/connections`. None of these mention idempotency keys. In a network where retries happen (and the PRD explicitly calls for retry with exponential backoff), duplicate creates are inevitable. A staffing company accidentally creating duplicate candidate notes or duplicate submittals in the ATS is a real operational problem. This needs an `Idempotency-Key` header or equivalent mechanism.

**3. Usage log table will become a bottleneck quickly.** The `api_usage_logs` table stores every request with JSONB columns for headers, query params, and request body. At 50 concurrent customers making even modest API calls (100 requests/day each), that is 5,000 rows/day, 150,000/month. The four indexes (on customer_id+created_at, api_key_id+created_at, created_at, path+created_at) will slow inserts as the table grows. The PRD acknowledges partitioning is needed but defers it to Phase 2. This is a mistake -- table partitioning by month should be implemented from day one. Retrofitting partitioning on a table with data is significantly more complex than starting with it.

**4. No connection pooling strategy documented.** The PRD specifies raw `node-postgres` but says nothing about connection pool sizing, idle timeout, or max connections. A Fastify server handling 50 concurrent customers, each request requiring a DB lookup (auth) + potential DB write (log) + potential Redis call (token cache), needs a well-tuned pool. The default `pg.Pool` settings (10 max connections) will cause connection starvation under load.

**5. The `access_token` column in `ats_connections` is stored in plaintext.** The PRD carefully encrypts the credentials (`credentials_enc` with AES-256-GCM) but stores `access_token` as a plain column. A JobDiva bearer token valid for 24 hours is a live credential. If the database is compromised, the attacker gets immediate access to every connected ATS. The `access_token` should either be encrypted in the DB or stored only in Redis (which is the ephemeral cache it already lives in).

**6. No rate limiting in Phase 1 is a risk.** The PRD lists rate limiting as out of scope for Phase 1, but the error codes include `RATE_LIMITED` (429). Without rate limiting, a single misbehaving customer (or a bug in their integration) can exhaust JobDiva's API rate limits, causing failures for all customers sharing the same ATS provider. At minimum, implement per-connection rate limiting to respect the ATS provider's limits, even if per-customer rate limiting is deferred.

---

## System Design Deep Dive

### Data Flow and Request Lifecycle

The 6-step lifecycle is logically sound, but there are gaps:

**Race condition on connection resolution.** Step 3 auto-selects "the single active connection" if no `connection_id` is provided. If a customer creates a second connection between when they started sending requests and when they read the error message, previously working requests will start failing with `MULTIPLE_CONNECTIONS`. This is a bad developer experience. Better approach: if the customer has exactly one connection, cache that resolution. If they add a second, continue defaulting to the first one (the one that has been in use) rather than immediately breaking. Or require `connection_id` from the start and skip the auto-resolution entirely.

**Missing timeout on ATS calls.** Step 4 calls the ATS API but the PRD does not specify a timeout. JobDiva's API occasionally hangs for 30+ seconds. Without an explicit timeout (I would recommend 10-15 seconds for list operations, 5 seconds for single gets), a hung ATS call will hold open the Fastify request handler, the database connection (if one is held), and the Redis connection. Under load, this cascades into connection pool exhaustion. The 3-second SLA for live passthrough calls implies a timeout must exist, but it is not specified.

**Credential decryption happens on every request.** Step 3 decrypts `credentials_enc` on every API call to pass credentials to the connector. This is computationally cheap for AES-256-GCM (microseconds), but it means the decrypted credentials exist in process memory for the duration of every request. For an API gateway processing hundreds of concurrent requests, that means dozens of copies of plaintext ATS credentials in memory at any time. Consider decrypting once per authentication cycle and caching the decrypted credentials in Redis (encrypted at a different layer) or in an in-process LRU cache with short TTL.

**No circuit breaker detail.** The PRD mentions "circuit breaker pattern" in NFR-3 but provides no specification: What are the thresholds (5 failures in 60 seconds)? What is the half-open interval? Is it per-provider or per-connection? A circuit breaker that trips too aggressively will block legitimate requests; one that trips too slowly will let cascading failures through. This needs to be specified.

**Log write failure is silent.** The fire-and-forget pattern for usage logs means that if PostgreSQL is down or slow, log writes will fail silently. This is acceptable for individual requests, but there should be a mechanism to detect sustained log write failures (e.g., a counter in Redis that triggers an alert). Losing telemetry data silently for hours is a compliance and billing problem.

### Database Design

**Schema is generally sound but has specific issues:**

**The `UNIQUE(customer_id, provider)` constraint on `ats_connections` is too restrictive.** Open Question #1 in the PRD asks whether a customer should be allowed multiple connections to the same provider. The answer is unambiguously yes. Staffing companies routinely have multiple JobDiva accounts for different divisions, brands, or acquisitions. This constraint should be removed in favor of `UNIQUE(customer_id, provider, name)` or dropped entirely (enforce uniqueness at the application layer with clear naming).

**The `ats_entities` table needs a TTL or staleness indicator.** The `synced_at` timestamp exists but there is no mechanism to expire or invalidate stale data. If a sync fails repeatedly, the `ats_entities` table will serve increasingly stale data with no indication to the consumer. Add a `stale_after` computed column or a `freshness_window` in the connection config, and include a `data_freshness` field in the API response `meta` block.

**Missing indexes on `ats_entities`.** The PRD specifies indexes for `api_usage_logs` but not for `ats_entities`. The table will be queried by `(connection_id, entity_type)` for list operations and `(connection_id, entity_type, remote_id)` for get operations. The unique constraint covers the latter, but a partial index on `entity_type` for the list case would help. Also missing: an index on `synced_at` for identifying stale records.

**JSONB indexing strategy is unspecified.** The `data` column in `ats_entities` will be queried for search operations (search candidates by skill, search jobs by status). Without GIN indexes on the JSONB columns, these queries will be sequential scans. The PRD should specify which JSONB paths need indexes, or document that all search operations are pass-through to the ATS API (never hitting the local cache).

**No soft-delete on `ats_connections`.** The PRD specifies soft-delete for API keys (`is_active` flag) but hard-delete for connections (`DELETE /v1/connections/{id}`). Hard-deleting a connection orphans the `ats_entities` and `ats_sync_runs` records that reference it via `connection_id` FK. Either cascade the delete (losing sync history) or soft-delete connections.

**Usage log data types need bounds.** The `request_body` and `request_headers` are JSONB columns. The PRD says request bodies are "truncated at 10KB" but does not specify enforcement. A malicious or buggy client sending a 100MB request body that gets logged before truncation can cause memory pressure. Truncation must happen before the JSONB parse, not after.

### Connector Pattern

**The interface is well-designed but slightly too monolithic.** Having every connector implement `listCandidates`, `getCandidates`, `searchCandidates`, `listJobs`, `getJob`, `searchJobs`, ... (approximately 25+ methods for 10 entities) means that a new connector for an ATS that only supports candidates and jobs still must stub out 15+ methods. This is boilerplate-heavy and error-prone.

**Recommendation:** Split the interface into entity-specific mixins or use a generic `operation(entity, action, params)` dispatcher with the capabilities object determining what is valid. The connector then implements `execute(entity: string, operation: string, params: object)` and the capabilities matrix drives routing. This is how Merge.dev and Apideck structure their internals, and it scales much better to 90+ connectors.

**The mapper pattern will become a maintenance burden.** Each connector has a `mapper.ts` that converts between ATS-native fields and unified fields. With 10 entities and potentially 50+ fields per entity, each mapper is hundreds of lines of manual field-by-field transformation. At 90 connectors, that is 90 mapper files to maintain. Consider a declarative field mapping configuration (JSON/YAML) that a generic mapper engine processes, with code-level overrides only for complex transformations (e.g., splitting a comma-separated skills string into an array). This also enables the "custom field mapping UI" mentioned in Phase 5 without rewriting the mapper architecture.

**The passthrough endpoint needs better scoping.** Currently, `POST /v1/passthrough` accepts any `method` and `path` and forwards them to the ATS. This means a customer can call `DELETE` on ATS endpoints through TalBridge. If a customer's API key is compromised, the attacker can use passthrough to delete data in the ATS. Consider: (a) restricting passthrough to GET-only by default, (b) requiring an explicit "passthrough_write_enabled" flag on the connection, or (c) maintaining a per-provider allowlist of passthrough paths.

**No connector versioning.** When JobDiva changes their API (which the risk matrix acknowledges), the connector needs to be updated. But if multiple customers are on different JobDiva API versions (e.g., some are on v1, some on v2), the single `JobDivaConnector` cannot serve both. The connector should accept a `version` parameter from the connection config, or the registry should support `jobdiva-v1` and `jobdiva-v2` as distinct providers.

### Security Architecture

**The fundamentals are solid. The gaps are in operational security:**

**No encryption key rotation plan.** The AES-256-GCM encryption key is a single environment variable. If this key is compromised (or if policy requires periodic rotation), there is no documented mechanism to re-encrypt all credentials with a new key. This needs a key versioning scheme: store the key version alongside the ciphertext (e.g., prepend a version byte to the BYTEA), and support decrypting with old keys while encrypting with the current key. This is not Phase 2 -- this is a data format decision that must be baked in from day one, because changing the storage format after data exists is a migration nightmare.

**SHA-256 for API key hashing is adequate but not optimal.** SHA-256 is fast, which means brute-forcing is fast. An API key with `tb_live_` prefix followed by 32 alphanumeric characters has approximately 190 bits of entropy, so brute-forcing the hash is computationally infeasible regardless of the hash function. SHA-256 is acceptable here. However, if key length is ever shortened (e.g., to improve usability), switch to bcrypt or Argon2. Document this design decision.

**No HTTPS enforcement.** The PRD describes HTTP communication between services and to the API. There is no mention of TLS termination. If the Cloudflared tunnel handles TLS (as implied by the infrastructure), that is fine for external traffic, but internal traffic between the React frontend and the Fastify backend (the `/api proxy` in the architecture diagram) would be plaintext. Credentials sent via `POST /v1/connections` (containing ATS passwords) travel in the clear over this hop. Either terminate TLS at Fastify or document that the tunnel provides end-to-end encryption.

**Admin API exposes encrypted credentials in the connection object.** The `GET /v1/connections` endpoint (or admin equivalent) presumably returns connection details. The `credentials_enc` BYTEA column must never be serialized in any API response, even as base64. It should be explicitly excluded from all query `SELECT` clauses and all serialization paths.

**No audit trail for admin actions.** Creating customers, generating API keys, revoking keys, creating connections -- these are high-privilege operations with no audit log. The `api_usage_logs` table only tracks customer-facing `/v1/` requests. A separate `admin_audit_log` table should record who (IP address at minimum, user identity in Phase 2) performed what admin action and when.

### Caching Strategy

**Token caching in Redis is correct but incomplete:**

**Cache key design is not specified.** The PRD says tokens are cached at `ats:token:{connection_id}`. This is fine for a single-server deployment, but if the API server scales horizontally (NFR-4 says "horizontally scalable"), all instances share the same Redis. The key design should account for: (a) token type (authentication vs. refresh), (b) race conditions when multiple requests simultaneously detect token expiry and attempt refresh. Use a Redis lock (SETNX with expiry) to ensure only one instance refreshes the token.

**No caching for capabilities or provider metadata.** The `/v1/providers` endpoint returns static data (the capabilities matrix). This should be cached aggressively (in-process, not even Redis) since it will be called frequently by clients bootstrapping their integration. Similarly, the customer resolution from API key hash should be cached in-process (LRU with short TTL) to avoid hitting PostgreSQL on every request.

**No caching for entity data.** The `ats_entities` table is described as "cached ATS data" but the request lifecycle always calls the live ATS API. Is `ats_entities` a read-through cache? A write-behind cache? A sync-only store? The PRD is ambiguous. If the table exists to serve `modified_after` queries via incremental sync, that is one pattern. If it exists to serve list queries without hitting the ATS, that is another. The serving path needs to be explicit: do list/search operations hit the ATS directly, or do they read from `ats_entities`? This has major implications for freshness, consistency, and ATS rate limit consumption.

**Redis failure mode is unspecified.** If Redis is unavailable, what happens? Token caching fails, which means every request triggers a fresh ATS authentication. Rate limiting fails, which means no throttling. The system should degrade gracefully: fall back to in-process token caching (short TTL), and either fail-open or fail-closed on rate limiting (document the choice).

### Error Handling and Resilience

**The error code table is comprehensive and well-structured.** The distinction between `PROVIDER_ERROR` (ATS returned an error), `CONNECTION_FAILED` (network issue), and `AUTH_EXPIRED` (token issue) gives consumers actionable information. The `provider_error` field wrapping the raw ATS error is the right choice.

**Gaps in resilience:**

**No dead letter queue for failed log writes.** Fire-and-forget means lost data on failure. If the system is eventually used for billing (Phase 4), missing usage records mean revenue leakage. Implement a simple fallback: on DB write failure, write the log entry to a local file or Redis list for later replay.

**Retry strategy is underspecified.** "Retry with exponential backoff on 429/503" -- but how many retries? What is the maximum backoff? Is there jitter? What about 500 errors? What about TCP connection timeouts (distinct from HTTP errors)? I recommend: 3 retries max, initial delay 500ms, exponential with full jitter, max delay 5 seconds, retry on 429/500/502/503 and TCP connection errors, do not retry on 400/401/403/404/501.

**No request timeout at the gateway level.** The PRD specifies `< 3s for live ATS passthrough calls` as a target but not as an enforced timeout. Fastify supports `connectionTimeout` and `requestTimeout` but these need explicit configuration. Set a hard 15-second timeout on all customer-facing requests, with the ability to configure per-endpoint timeouts (search operations may need more time than get-by-ID).

**No graceful degradation strategy.** When JobDiva is down, what does TalBridge do? Return an error? Return stale cached data from `ats_entities`? The behavior should be configurable per connection: `degradation_mode: 'error' | 'stale_cache' | 'partial'`. This is especially important for the staffing use case where a recruiter needs to see candidate data even if the ATS is temporarily unreachable.

### Observability

**Structured JSON logging with Pino and request IDs is a good start. The gaps:**

**No distributed tracing.** When a request flows through TalBridge to JobDiva and back, there is no correlation between the TalBridge request ID and the JobDiva request. If a customer reports slowness, the team cannot trace the request end-to-end. Implement OpenTelemetry (or at minimum, propagate a trace ID in outbound requests to the ATS when the ATS supports it).

**No health check detail.** The PRD mentions a health check endpoint but does not specify what it checks. A good health check for this system verifies: (a) PostgreSQL connectivity, (b) Redis connectivity, (c) basic query execution (not just TCP connect). Separate the liveness probe (is the process alive?) from the readiness probe (can it serve traffic?).

**No metrics export.** The admin dashboard shows stats computed from the usage log table. This is fine for a dashboard, but it means every stats query is an aggregation query over a large table. For operational monitoring, export Prometheus-compatible metrics (request count, latency histogram, error rate, connection pool utilization, ATS response times by provider) from the application process. This is cheap to implement with `fastify-metrics` and pays dividends immediately.

**No alerting foundation.** The PRD lists monitoring and alerting as out of scope (Phase 4), but there should be a mechanism for critical alerts in Phase 1. At minimum: a log line at ERROR level with a specific pattern when (a) all connections to a provider are failing, (b) the circuit breaker trips, (c) the encryption key fails to decrypt a credential, (d) the usage log write queue backs up. These can be picked up by any log aggregator for alerting.

---

## Integration Pattern Concerns

Having worked with hundreds of third-party APIs and specifically with ATS providers in the staffing industry, here are the problems TalBridge will hit:

**1. Pagination is provider-specific and incompatible.** JobDiva uses offset-based pagination for some endpoints and cursor-based (fromDate/toDate range) for others. Bullhorn uses a `start` parameter. Greenhouse uses Link header-based cursor pagination. The unified API specifies page-based pagination (`page` + `page_size`), but translating this to cursor-based providers requires maintaining server-side cursor state. This is not addressed in the PRD.

**2. JobDiva's "search" and "list" are fundamentally different operations.** `quickJobSearch` returns minimal fields (ID + title). `bi/OpenJobsList` returns different fields. `bi/JobDetail` returns the full record but only for one job. To implement `listJobs` with full field coverage, the connector will need to make N+1 calls (list, then get-detail for each result). This will be slow and rate-limit-consuming. The PRD does not acknowledge this impedance mismatch.

**3. ATS rate limits are shared across all TalBridge customers using the same ATS.** If Customers A, B, and C all connect to JobDiva (different accounts), they share JobDiva's API infrastructure. If Customer A hammers TalBridge with rapid requests, they can cause rate limiting that affects B and C. TalBridge needs per-provider rate limiting, not just per-customer.

**4. Field mapping is lossy in both directions.** The unified model normalizes `HOMEPHONE` to `phone_numbers[0]`, but what if the candidate has `HOMEPHONE`, `CELLPHONE`, and `WORKPHONE`? The PRD's candidate model uses `phone_numbers[]` (good), but the field mapping examples only show `HOMEPHONE`. The mapping must handle all phone fields, and more importantly, must handle the reverse mapping for create/update operations. This round-trip fidelity is the hardest problem in unified APIs and is barely addressed.

**5. JobDiva's date format is non-standard.** The PRD's passthrough example uses `fromDate: "03/01/2026"` (MM/DD/YYYY). The unified API uses ISO 8601. Every connector must handle date format conversion, timezone conversion (some ATS store dates in the customer's local timezone, others in UTC), and missing/null dates. This is a significant source of bugs -- it should be a shared utility, not left to each connector.

**6. Incremental sync relies on "modified_after" but ATS providers define "modified" differently.** In JobDiva, updating a candidate's note might not change the candidate's `LASTMODIFIED` timestamp. In Bullhorn, accessing a record can change its modified date. The sync will either miss changes or re-process unchanged records, depending on the provider. The PRD should document this limitation and provide a "full resync" mechanism as a fallback.

**7. Binary file handling (resumes) needs special treatment.** The `POST /v1/candidates/{remote_id}/resume` endpoint accepts `multipart/form-data`. The response references `https://cdn.talbridge.io/resumes/...`. But TalBridge is self-hosted -- there is no CDN. Where are uploaded resumes stored? Are they proxied from the ATS? Cached locally? Stored in PostgreSQL as BYTEA? This is completely unspecified and it matters because resumes contain PII.

---

## Production Readiness Gaps

These must be addressed before production deployment, even for internal Aptask use:

1. **Admin route protection.** At minimum, add basic HTTP authentication (username/password from env vars) to all `/admin/*` routes. A single middleware, 20 lines of code, prevents catastrophic unauthorized access.

2. **Usage log table partitioning.** Implement `PARTITION BY RANGE (created_at)` with monthly partitions from day one. Create partitions for the next 3 months at startup and add a cron job (or startup check) to create future partitions. This is 50 lines of SQL and prevents a painful migration later.

3. **Connection pool configuration.** Document and configure PostgreSQL connection pool settings: min 5, max 20, idle timeout 30 seconds. Set these via environment variables.

4. **Request timeout enforcement.** Set Fastify `requestTimeout` to 15 seconds. Set per-connector HTTP client timeouts to 10 seconds. Ensure timeouts are logged with the connection and provider context.

5. **Encryption key versioning.** Prepend a 1-byte version identifier to the encrypted credential BYTEA. Start with version 1. This costs nothing now and saves a painful migration later.

6. **Redis connection failure handling.** Implement fallback behavior: in-process Map with TTL for token caching, fail-open for rate limiting (if implemented). Log Redis failures at WARN level.

7. **Database migrations framework.** The PRD mentions a `migrations` entry in the database but does not specify a migration tool. Use `node-pg-migrate` or `dbmate` and store migrations in version control. Never run raw DDL in production.

8. **Secret management.** The encryption key and database password come from environment variables. For Docker Compose, these will be in a `.env` file. Ensure `.env` is in `.gitignore`, document the required variables, and provide a `.env.example` with dummy values.

9. **Backup and recovery.** No mention of database backup. For a system storing encrypted ATS credentials and usage telemetry, daily PostgreSQL backups are essential. Add `pg_dump` to a cron job or use a Docker sidecar.

10. **Graceful shutdown.** Fastify supports graceful shutdown (drain in-flight requests before terminating), but it must be configured. Without it, `docker compose restart` will drop in-flight requests. This matters for the "zero-downtime deploys" goal in NFR-6.

---

## Specific Recommendations

1. **Add basic auth to admin routes immediately.** Use a middleware that checks `Authorization: Basic <base64(user:pass)>` where the credentials come from `ADMIN_USER` and `ADMIN_PASSWORD` environment variables. This blocks unauthorized access without adding OAuth complexity.

2. **Implement usage log partitioning at table creation time.** Define the table as `PARTITION BY RANGE (created_at)` and create the first 3 monthly partitions in the initial migration. Write a function (called at server startup) that ensures partitions exist for the current month + 2 months ahead.

3. **Add an `Idempotency-Key` header for all POST/PATCH operations.** Store idempotency keys in Redis with a 24-hour TTL. If a duplicate key is received, return the stored response. This prevents duplicate creates in the ATS.

4. **Encrypt `access_token` in the database or store it only in Redis.** Do not persist live bearer tokens in plaintext in PostgreSQL. If the token must survive a Redis restart, encrypt it with the same AES-256-GCM scheme used for credentials.

5. **Remove the `UNIQUE(customer_id, provider)` constraint on `ats_connections`.** Replace with a unique constraint on `(customer_id, provider, name)` or enforce at the application level. Allow multiple connections to the same provider.

6. **Implement per-provider rate limiting in Phase 1.** Use Redis with a sliding window counter. Each provider gets a configurable max-requests-per-minute setting. This protects the ATS from abuse and protects other customers from noisy neighbors.

7. **Add a generic connector method signature.** Instead of 25+ named methods, implement `execute(entity: EntityType, operation: OperationType, params: Record<string, unknown>): Promise<ConnectorResult>`. Use the capabilities matrix for dispatch validation. Keep the named methods as convenience wrappers if desired, but the generic method is the extension point.

8. **Implement request timeout at the connector HTTP client level.** Use `undici` or `got` with a per-request timeout of 10 seconds. Make the timeout configurable per-connection (some ATS are slower than others). Surface timeout errors as `CONNECTION_FAILED` with a clear message.

9. **Add OpenTelemetry spans around key operations.** At minimum: API key validation, connection resolution, connector execution, ATS HTTP call. This is a few dozen lines with `@opentelemetry/api` and pays off immediately when debugging latency.

10. **Specify the caching strategy for entity data explicitly.** Decide whether `/v1/candidates` reads from `ats_entities` (cache-first) or from the live ATS API (pass-through). Document the behavior and expose it as a query parameter: `?source=cache` vs `?source=live` (default). This gives consumers control over freshness vs. latency.

11. **Add a `version` field to the encrypted credential BYTEA format.** First byte = version (currently `0x01`). This enables future key rotation and format changes without a data migration.

12. **Implement a dead letter queue for failed log writes.** On PostgreSQL write failure, push the serialized log entry to a Redis list (`talbridge:log:dlq`). Add an admin endpoint to view and replay the DLQ.

13. **Define the circuit breaker parameters.** Recommended defaults: trip after 5 consecutive failures or 50% error rate over 60 seconds; half-open after 30 seconds; reset after 3 consecutive successes in half-open state. Make these configurable per-provider.

14. **Add a `/healthz` (liveness) and `/readyz` (readiness) endpoint.** Liveness: return 200 if the process is running. Readiness: return 200 only if PostgreSQL and Redis are reachable. This enables proper container orchestration.

15. **Document resume/document storage.** Specify where binary files (resumes, attachments) are stored. Recommendation: proxy from the ATS on-demand, do not store locally. If caching is needed, use the filesystem with a configurable path and retention policy.

---

## Open Questions

1. **What is the serving path for list/search operations?** Does `/v1/candidates` hit the ATS API directly (pass-through) or read from the `ats_entities` table (cache)? If cache, how is the cache populated and invalidated? This is the single most important architectural decision not yet made.

2. **How are connector errors surfaced to the admin?** If a connector starts failing (e.g., JobDiva changes an endpoint), how does the admin know? Is there a connection health monitoring loop, or is it purely reactive (noticed when customers complain)?

3. **What happens when the `ats_entities` unique constraint is violated during sync?** Is it `ON CONFLICT UPDATE`? `ON CONFLICT DO NOTHING`? This determines whether syncs are idempotent and whether data freshness is maintained.

4. **Is the sync engine (Phase 2) polling-based or event-based?** The `sync_cursors` and `sync_interval` columns suggest polling, but the sync architecture should be explicit because it affects the data freshness model.

5. **How are large result sets from the ATS handled?** If a customer has 500,000 candidates in JobDiva and requests `GET /v1/candidates`, does TalBridge paginate through the entire ATS dataset, or does it enforce a maximum result set size? The memory implications of mapping 500K records in a single request are significant.

6. **What is the JSONB query strategy for `ats_entities.data`?** Will search operations (e.g., search candidates by skill) query the JSONB `data` column in PostgreSQL, or will they always be forwarded to the ATS API? This determines whether GIN indexes are needed and whether search performance is bounded by PostgreSQL or by the ATS.

7. **How does the system handle ATS credential changes?** If a customer changes their JobDiva password, the encrypted credentials in TalBridge become stale. Is there a mechanism to detect this (persistent 401s from the ATS) and notify the customer, or does the connection just silently fail?

8. **What is the test key (`tb_test_`) behavior?** The PRD asks this as an open question. My recommendation: test keys hit a mock connector that returns realistic but synthetic data. This enables customers to develop against TalBridge without needing ATS credentials. The mock connector should be the first connector implemented (before JobDiva) as it accelerates development and testing.

---

## Verdict

**APPROVE WITH CHANGES**

The PRD demonstrates strong product thinking, a clear understanding of the problem domain, and solid architectural instincts. The phased approach is correct, the technology choices are sound, and the connector abstraction is well-designed for extensibility. This is significantly better than most PRDs I review at this stage.

However, there are five changes I consider mandatory before implementation begins:

1. **Admin route authentication** -- unauthenticated admin access to a system managing ATS credentials is not acceptable at any stage, including internal use.
2. **Usage log partitioning from day one** -- retrofitting partitioning is painful and the volume estimates make this a near-certainty within the first month.
3. **Encryption key versioning in the BYTEA format** -- this is a data format decision that cannot be changed without a migration. Get it right on the first write.
4. **Access token encryption or Redis-only storage** -- plaintext bearer tokens in PostgreSQL contradicts the security posture established by the rest of the architecture.
5. **Explicit caching/serving strategy for entity data** -- the ambiguity between pass-through and cache-first serving is a fundamental architectural decision that affects every other component.

The remaining recommendations are important but can be addressed during implementation without rework. Ship Phase 1 with these five fixes and this architecture will hold up well through Phase 3 and beyond.

---

*Reviewed by: Senior System Architect*
*Fortune 100 enterprise systems perspective*
*Date: 2026-03-24*
