# 09 — Audit, Lifecycle, Testing, Rollout, and SLOs

| Field | Value |
|---|---|
| Status | Draft |
| Depends on | `00`–`08` |
| Standards | RFC 9457, RFC 8785 (hashing context), project conformance targets CT-1…CT-4 |
| Work items | TR-050 … TR-058 |

## 1. Lifecycle state machines

### 1.1 Entities / DIDs / Certificates (managed)

```mermaid
stateDiagram-v2
  [*] --> active
  [*] --> inactive
  active --> suspended: suspend
  suspended --> active: reinstate
  active --> inactive: deactivate
  inactive --> active: activate
  active --> revoked: revoke
  suspended --> revoked: revoke
  inactive --> revoked: revoke
  revoked --> [*]
```

- **Revoked is terminal** (no hard delete). `deleted_at` (entities) marks logical removal equivalent to revoked for evaluation.
- Effective state at time `t` also considers `valid_from/valid_to/not_before/not_after` (specs 02–04).

### 1.2 Authorizations / Recognitions

`active ↔ suspended → revoked` (terminal). Validity window applied on top for effective status. Overlap prevented per spec 01/02.

### 1.3 Trust list versions

`draft → published → superseded` or `draft → withdrawn` / `published → withdrawn` (exceptional, with reason). Immutable once published (content/addressed by version+digest).

### 1.4 Sources

As in spec 07 §4 (`pending/active/stale/error/disabled`).

## 2. Audit event catalog (TR-050)

Append-only `trust_audit_events` (spec 01). Each event: `occurred_at`, `ecosystem_id`, `actor_type/id`, `action`, `object_type/id`, `request_id`, `source_ip_hash` (privacy-preserving), `before/after` (redacted), `prev_hash`, `event_hash`.

| Category | Actions (examples) |
|---|---|
| Entity | `entity.create`, `entity.update`, `entity.suspend`, `entity.reinstate`, `entity.revoke` |
| Authorization | `authorization.create`, `authorization.update`, `authorization.suspend`, `authorization.revoke` |
| DID | `did.register`, `did.update`, `did.revoke`, `did.control_proof.challenge`, `did.control_proof.verify` |
| Certificate | `certificate.register`, `certificate.update`, `certificate.revoke`, `certificate.validate` (sampled) |
| Trust list | `trust_list.build`, `trust_list.publish`, `trust_list.withdraw`, `trust_list.supersede` |
| Keys | `signing_key.create`, `signing_key.rotate`, `signing_key.retire`, `signing_key.revoke` |
| Recognition/Source | `recognition.create/update/revoke`, `source.create/update/refresh/disable`, `source.import` (summary) |
| Security | `auth.failure`, `authz.denied`, `rate_limit.hit` (sampled/aggregated) |

- **Integrity:** per-ecosystem hash chain (§1 spec 01). Verification job recomputes chain; gaps/tamper alert.
- **Redaction:** no tokens, no private keys, no full raw cert bodies in routine events (fingerprints/IDs instead), no unnecessary PII; configurable detail level.
- **Retention:** per spec 01 §9 (e.g. 7 years) with tamper-evident export.

## 3. Testing strategy (TR-053, TR-054)

### 3.1 Unit tests
- Authorization evaluator: every reason code, precedence (exact>prefix>any), effective status/time-travel, ambiguity, immutability rules.
- X.509: DER normalization/fingerprint, role derivation, path building/validation success & failures (expired, not-yet-valid, untrusted, revoked, name/constraint violations, weak crypto), chain ordering/limits.
- DID: syntax/method allowlist, binding uniqueness, control proof verify (mock resolver), status/validity.
- Snapshot/signing: JCS determinism, digest, JWS sign/verify/tamper, versioning.

### 3.2 Integration tests
- DB migrations/backfills on realistic snapshots (including edge cases from M0 checks); post-migration validation queries.
- API contracts: request/response schemas, authn/authz, tenant isolation, ETag/If-Match, pagination, idempotency, RFC 9457 errors, deprecation headers.
- TRQP: authorization/recognition conformance vectors (CT-1).
- Redis rate limiting, JWKS resolution, source fetch verification (mocked endpoints).

### 3.3 Conformance / system tests
- CT-1 TRQP, CT-2 signed list (verify offline with JWKS), CT-3 X.509 path (RFC 5280 vectors + project vectors), CT-4 DID binding/control.
- Federation: LoTE sample ingestion, peer TRQP ingestion, freshness/staleness behavior, reconciliation.

### 3.4 Security & regression
- Negative: cross-ecosystem access, public enumeration, expired/suspended acceptance (must fail), alg confusion/wrong aud, injection/oversize payloads, SSRF on sources.
- Regression suite gates CI; migration tests run against ephemeral Postgres. Performance smoke for evaluation latency.

## 4. CI, rollout, and feature flags (TR-055, TR-056)

- **CI gates:** lint, typecheck, unit+integration, migration dry-run/backfill test, OpenAPI/schema diff (breaking-change detection), security checks (dep audit). Conformance suite required before Phase exit.
- **Feature flags (examples):** `trust.v1.reads` (M8 switch), `trust.authz.enforce`, `trust.x509.path_validation`, `trust.did.control_proof`, `trust.trqp.enabled`, `trust.federation.enabled`, `trust.publish.enabled`, `trust.public_read`. Default safe/off for new enforcement; gradual enable per ecosystem.
- **Rollout:** expand/contract per spec 01; deploy dual-write/read-compare; canary ecosystem(s); monitor error/latency/decision-diff; ramp flags; deprecate legacy with published Sunset dates (min window communicated). Rollback per spec 01 §7.

## 5. SLOs and operational metrics (TR-057)

| SLI | Target (initial) |
|---|---|
| Evaluation availability (v1/TRQP) | 99.9% |
| Evaluation latency (p99) | < 50 ms (excluding client/network), DB-backed |
| Validation latency p99 (X.509 path) | < 200 ms typical chains |
| Publish success | 99.9% scheduled publishes |
| Source freshness | within configured interval + grace; stale < 0.1% of active sources |

Metrics: request rate/latency/error by endpoint, decision counts by reason, auth failures, 429s, publish/version lag, source state/fetch errors, audit chain verification status, DB/Redis health. Alerts on SLO burn, source error/stale, audit chain break, signing failures.

## 6. Risk register (TR-058)

| Risk | Impact | Mitigation |
|---|---|---|
| Migration/backfill corrupts or misclassifies certs/DIDs/roles | Wrong trust decisions | M0 checks, idempotent batched backfill, dry-run on snapshot, post-validation, dual-read compare, rollback plan |
| Stricter enforcement breaks existing integrators | Availability/regression | Feature flags, phased rollout, deprecation window, decision-diff monitoring |
| KMS/signing outage | Cannot publish new lists | Key health checks, overlap/retired keys still verify, alerting, runbook |
| Unverifiable/stale federated source | Stale or missing trust | Verification required, freshness policy, fail-closed option, metrics/alerts |
| Performance regression (path validation, prefix match) | Latency/SLO breach | Indexing, caching, bounded inputs, perf smoke tests |
| Key/secret leakage | Compromise | KMS refs only, redaction, least privilege, rotation |
| Enumeration via public endpoints | Privacy/disclosure | Anti-enumeration responses, rate limits, scoping |
| Hash-chain/audit gaps | Non-repudiation loss | Serialized append, verification job, alerting |

## 7. Acceptance criteria (TR-050 … TR-058)

- [ ] State machines enforced in code/DB; illegal transitions rejected and audited.
- [ ] Audit catalog implemented with hash chain, redaction, and verification procedure.
- [ ] Test suites (unit/integration/conformance/security) defined and wired in CI; CT-1…CT-4 vectors pass at respective phase exits.
- [ ] Feature flags, rollout/rollback runbooks, and deprecation schedule documented and exercised.
- [ ] SLOs/metrics/alerts configured; risk register reviewed with owners/mitigations tracked.