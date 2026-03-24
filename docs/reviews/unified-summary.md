# TalBridge PRD v1.0 — Unified Review Summary

**Date:** 2026-03-24
**Reviewers:** FAANG CTO | Fortune 100 Senior Architect | OpenAI GPT-4o

---

## Verdict: ALL THREE REVIEWERS — APPROVE WITH CHANGES

All three reviewers approved the PRD concept and Phase 1 scope, but each identified critical changes required before implementation begins.

---

## Areas of UNANIMOUS Agreement (All 3 Reviewers)

### 1. Admin Dashboard Authentication is CRITICAL
**CTO:** "Even HTTP Basic Auth with a password from an environment variable"
**Architect:** "Unauthenticated admin access to a system managing ATS credentials is not acceptable at any stage"
**OpenAI:** "The lack of authentication is a critical flaw that must be addressed immediately"

**Action Required:** Add basic HTTP auth (username/password from env vars) to all `/admin/*` routes in Phase 1. This is non-negotiable.

### 2. `access_token` Stored in Plaintext is a Security Gap
**CTO:** "Encrypt the access_token column or remove it and store tokens only in Redis"
**Architect:** "Plaintext bearer tokens in PostgreSQL contradicts the security posture"

**Action Required:** Either encrypt `access_token` with AES-256-GCM or store tokens in Redis only.

### 3. `UNIQUE(customer_id, provider)` Constraint is Too Restrictive
**CTO:** "A staffing company with divisions using separate JobDiva accounts is a common scenario"
**Architect:** "Staffing companies routinely have multiple JobDiva accounts for different divisions"

**Action Required:** Remove or relax the constraint. Allow multiple connections to the same provider per customer.

### 4. Encryption Key Versioning is a Day-One Decision
**CTO:** "Store `{version}:{iv}:{authTag}:{ciphertext}` rather than just `{iv}:{authTag}:{ciphertext}`"
**Architect:** "This is a data format decision that cannot be changed without a migration. Get it right on the first write"

**Action Required:** Prepend a version byte to the encrypted BYTEA from day one.

### 5. Passthrough Endpoint Needs Restrictions
**CTO:** "A customer can use passthrough to call destructive ATS endpoints"
**Architect:** "Restrict passthrough to GET-only by default"
**OpenAI:** "Needs careful security considerations to prevent misuse"

**Action Required:** Default passthrough to GET-only, or maintain a per-provider allowlist.

### 6. Product Concept is Viable and Well-Conceived
All three reviewers acknowledged:
- The problem is real and the market is proven (Merge.dev, Kombo.io validate demand)
- Phase 1 scope is appropriately constrained
- The connector registry pattern is well-designed
- Dogfooding (Aptask as first customer) is the right strategy
- Browser connectors as a differentiator is a genuine competitive moat

---

## CTO-Specific Concerns (Not Raised by Others)

| # | Concern | Priority |
|---|---------|----------|
| 1 | Use HMAC-SHA256 instead of raw SHA-256 for API key hashing | Must-fix |
| 2 | Add OpenAPI/Swagger docs as Phase 1 (use @fastify/swagger) | Should-fix |
| 3 | Landing page is premature — invest in DX (docs, quickstart, Postman) first | Strategic |
| 4 | "Self-hosted" narrows addressable market — plan hosted offering path | Strategic |
| 5 | No pricing model validation — "usage-based" is not a pricing model | Strategic |
| 6 | "90+ ATS" claim is aspirational to the point of misleading | Strategic |
| 7 | Rate limit response headers should be returned from day one | Should-fix |
| 8 | Define search semantics (AND vs OR, exact vs fuzzy) | Must-fix |
| 9 | Add admin audit log table | Should-fix |
| 10 | Require HTTPS in production | Must-fix |

## Architect-Specific Concerns (Not Raised by Others)

| # | Concern | Priority |
|---|---------|----------|
| 1 | Usage log table partitioning must be day-one, not Phase 2 | Must-fix |
| 2 | Explicit caching/serving strategy (pass-through vs cache-first) | Must-fix |
| 3 | Add Idempotency-Key header for POST/PATCH operations | Should-fix |
| 4 | Connector interface too monolithic — use generic execute() method | Should-fix |
| 5 | JobDiva N+1 problem (list returns minimal, detail needed per item) | Design decision |
| 6 | Per-provider rate limiting needed (not just per-customer) | Should-fix |
| 7 | Dead letter queue for failed log writes | Should-fix |
| 8 | No connector versioning for ATS API version changes | Design decision |
| 9 | Resume/document storage completely unspecified | Must-fix |
| 10 | Redis failure mode unspecified — needs fallback behavior | Should-fix |
| 11 | Add /healthz (liveness) and /readyz (readiness) endpoints | Should-fix |
| 12 | Database connection pooling not specified | Must-fix |
| 13 | Pagination translation (offset vs cursor) across providers unaddressed | Design decision |
| 14 | Circuit breaker parameters undefined | Should-fix |

## OpenAI-Specific Concerns (Not Raised by Others)

| # | Concern | Priority |
|---|---------|----------|
| 1 | Consider IP whitelisting for API key security | Should-fix |
| 2 | Define data retention policies for compliance | Should-fix |
| 3 | Validate scalability through pilot projects | Operational |
| 4 | Establish process for maintaining browser connectors | Planning |

---

## Consolidated Must-Fix List (Before Implementation)

These items were flagged as critical by at least one reviewer and confirmed as valid by the architectural analysis:

| # | Item | Flagged By | Effort |
|---|------|-----------|--------|
| 1 | Add basic auth to admin routes | ALL THREE | Low (1 middleware) |
| 2 | Encrypt or remove plaintext access_token | CTO + Architect | Low |
| 3 | Remove UNIQUE(customer_id, provider) constraint | CTO + Architect | Trivial |
| 4 | Add encryption key version byte to BYTEA format | CTO + Architect | Trivial |
| 5 | Restrict passthrough to GET by default | ALL THREE | Low |
| 6 | Use HMAC-SHA256 for API key hashing | CTO | Low |
| 7 | Require HTTPS in production (NFR update) | CTO | Spec only |
| 8 | Define HTTP status code semantics | CTO | Spec only |
| 9 | Define search semantics (AND/OR/fuzzy) | CTO | Spec only |
| 10 | Usage log table partitioning from day one | Architect | Medium |
| 11 | Define caching strategy (pass-through vs cache-first) | Architect | Spec only |
| 12 | Specify database connection pooling config | Architect | Low |
| 13 | Specify resume/document storage strategy | Architect | Spec only |
| 14 | Add database migration tool to tech stack | CTO + Architect | Low |

---

## Consolidated Should-Fix List (Before Launch)

| # | Item | Flagged By |
|---|------|-----------|
| 1 | Add OpenAPI/Swagger auto-generated docs | CTO |
| 2 | Return rate limit headers from day one | CTO |
| 3 | Add admin audit log table | CTO |
| 4 | Add Idempotency-Key for write operations | Architect |
| 5 | Per-provider rate limiting (not just per-customer) | Architect |
| 6 | Dead letter queue for failed log writes | Architect |
| 7 | Define circuit breaker parameters | Architect |
| 8 | Add /healthz and /readyz separate endpoints | Architect |
| 9 | Redis failure fallback behavior | Architect |
| 10 | IP whitelisting option for API keys | OpenAI |
| 11 | Data retention policies | OpenAI |

---

## Key Design Decisions Needed

These require product/engineering alignment before implementation:

1. **Cache-first vs Pass-through**: Does `/v1/candidates` hit the ATS API live, or read from the `ats_entities` cache? (Architect's top question)
2. **Connector interface shape**: Monolithic (25+ named methods) vs generic `execute(entity, operation, params)` dispatch?
3. **Test key behavior**: Should `tb_test_` keys return mock data or just be a naming convention?
4. **JobDiva N+1 problem**: List returns minimal fields, detail needed per item. Accept the latency or build a local cache?
5. **Pagination translation**: How to map page-based pagination to cursor-based ATS APIs?

---

## What All Reviewers Praised

- Dogfooding strategy (Aptask as first customer)
- Connector registry pattern (plugin architecture)
- Capabilities declaration per connector
- Passthrough API as escape hatch
- Phase 1 scope restraint
- Security primitives (encryption at rest, hashed keys)
- Detailed API examples and architecture diagrams in the PRD
- Browser connectors as genuine competitive moat
