# 07 — Federation and LoTE Ingestion

| Field | Value |
|---|---|
| Status | Draft |
| Depends on | `00`, `01`, `02`, `03`, `05`, `06` |
| Standards | ETSI TS 119 602 (LoTE), ETSI TS 119 182-1 / EN 319 132-1 (signatures), ToIP TRQP v2.0 (peer queries) |
| Work items | TR-039 … TR-043 |

## 1. Purpose

Allow an ecosystem to (a) recognize other authorities (recognition) and (b) ingest external trust material (ETSI LoTE lists, peer TRQP registries, or supported JSON lists) into the local registry as external entities/artifacts, under explicit trust anchors and freshness policy.

## 2. Recognition model (admin)

`trust_recognitions` (spec 01): authority A recognizes authority B for `(action, resource, match)` over a validity window.

- `POST /api/v1/ecosystems/{ecosystemId}/recognitions` create (fields: `recognizedAuthorityId`, `action`, `resource`, `resourceMatch`, `validFrom/to`, `evidenceUri`). Requires lead.
- `GET .../recognitions` list/filter (`at`, `status`, `recognizedAuthorityId`, `action`).
- `PATCH/POST :revoke` mutate status/validity/revoke (no delete). 
- Evaluation: TRQP `/trqp/recognition` and internal checks query this table (spec 06 §4). Recognition does NOT imply transitive import of entities unless a source is configured.

## 3. Trust list sources

`trust_list_sources` registers pull-based sources:

| Field | Meaning |
|---|---|
| `kind` | `etsi-lote` | `trqp` | `json` |
| `url` | Fetch/query endpoint or list URL |
| `format` | Media/profile hint (e.g. `application/vnd.etsi.lote+json`, `xml`) |
| `artifact_type` | Default artifact classification for imported material |
| `credential_types` | Optional scope/filter |
| `verification_material` | PEM chain / JWKS / pinned keys used to verify the source (never private keys) |
| `refresh_interval_seconds` | 3600–604800; scheduler respects `next_update` when provided |
| `state` | `pending`→`active`→`stale`|`error`|`disabled` |

Admin: `POST/GET/PATCH /api/v1/ecosystems/{ecosystemId}/trust-list-sources`, `POST .../{sourceId}/refresh` (trigger), `POST .../{sourceId}/disable|enable`. All lead-only.

## 4. Source state machine and freshness

```mermaid
stateDiagram-v2
  [*] --> pending
  pending --> active: verified fetch+import ok
  active --> active: refresh ok
  active --> stale: now > next_update or missed refresh SLA
  active --> error: verification/parse failure
  stale --> active: refresh ok
  stale --> error: repeated failure
  error --> active: refresh ok
  active --> disabled: admin disable
  stale --> disabled: admin disable
  error --> disabled: admin disable
  disabled --> pending: admin enable
```

- **Freshness:** record `issued_at`, `next_update`, `last_success_at`. If `require_fresh_sources` is set on the ecosystem, evaluations relying on entities/artifacts imported from a `stale`/`error` source MUST fail closed (`source_stale`); otherwise MAY warn via metadata but still require the artifact/entity itself to be effective.
- **Failures:** increment `failure_count`, store `last_error` (sanitized), exponential backoff within bounds; alert/metric on repeated error.

## 5. Ingestion pipeline

1. **Fetch:** conditional GET (`etag`/`last_modified`) with timeout and size limits; TLS required.
2. **Verify:** 
   - `etsi-lote`: verify signature against configured trust anchor(s) per ETSI TS 119 182-1/EN 319 132-1 profile; validate scheme metadata (`nextUpdate`).
   - `trqp`: query peer TRQP endpoints as configured; authenticate/verify per source policy; treat responses as authoritative statements scoped to peer authority.
   - `json`: verify JWS/digest against `verification_material` if provided (required for production).
   Unverifiable material MUST be rejected (no import).
3. **Normalize:** map source entries to internal entities, DIDs, certificates, and authorizations with `entity_type=external`, `source_id`, stable `external_id`, and canonical IDs per spec 00 §6.2.
4. **Validate:** apply same rules as admin API (syntax, cert parsing, uniqueness per ecosystem/source, artifact typing). Invalid entries recorded as per-entry errors; valid entries proceed.
5. **Upsert & reconcile:** idempotent upsert keyed by `(source_id, external_id)` / `(ecosystem, fingerprint, source)`. Entities/artifacts present in previous successful import but absent now are marked `revoked`/`inactive` (soft) with reason `removed_from_source` unless configured otherwise; never hard-deleted.
6. **Record:** update source state/timestamps, emit audit events and metrics (added/updated/removed/failed counts).

### 5.1 LoTE mapping (ETSI TS 119 602)

- Scheme → source/ecosystem context; TSP/Trusted Entity → `trusted_entities` (external); Services/ServiceDigitalIdentities (certificates/public keys) → `x509_certificates`/bindings with status derived from service status and validity.
- Status mapping MUST be explicit (e.g. granted/accredited/recognized → active; withdrawn/suspended → revoked/suspended) and captured in a documented mapping table in implementation; unmapped statuses fail closed for that entry.
- Preserve provenance: store source URI, pointer/entry identifiers as `external_id`/evidence.

### 5.2 Peer TRQP source

- Configured as a set of queries or a discovery-driven crawl within agreed scope; results materialized as recognition/authorization facts tagged with `source_id`. Periodically re-queried per refresh interval; `recognized=false`/`authorized=false` on recheck leads to revoke/expire of imported statement per policy.

### 5.3 De-duplication and precedence

- Same certificate fingerprint: allowed per-source (partial unique index, spec 01); a single logical trust decision considers effective statements across sources but provenance remains distinct.
- Conflicts: local (internal, non-source) records take precedence over imported external records for the same entity scope unless explicitly configured; within external sources, most recently verified `active` source wins and ties resolved deterministically (source priority). All precedence rules logged.

## 6. Security and limits

- SSRF protections: allowlist/denylist for source URLs as policy, no internal network targets by default, DNS rebinding defenses, TLS verification mandatory.
- Bounded fetch size/time; parse with hardened libraries; reject deeply nested/oversized documents.
- `verification_material` managed as sensitive config (restricted read); no keys in logs.

## 7. Acceptance criteria (TR-039 … TR-043)

- [ ] Recognition CRUD and evaluation per specs 01/06.
- [ ] Source registration, state machine, freshness, and refresh scheduling implemented with conditional GET and backoff.
- [ ] LoTE ingestion verifies signature per configured profile, maps statuses/entities/certs correctly, and reconciles removals softly.
- [ ] Peer TRQP ingestion supported with verification and scoped materialization.
- [ ] De-duplication/precedence rules enforced and auditable; unverifiable/stale handling per policy (fail closed when required).
- [ ] SSRF/size/time limits and audit events/metrics in place.
