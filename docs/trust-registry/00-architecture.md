# 00 — Architecture and Target Model

| Field | Value |
|---|---|
| Status | Draft |
| Depends on | `README.md` |
| Work items | TR-001 … TR-058 |

## 1. Context

The service currently exposes three resources — trusted entities, DIDs and
X.509 certificates — through CRUD endpoints scoped by an `ecosystemId` query
parameter. Keycloak-issued JWTs carry platform roles and an `ecosystem_access`
claim; ecosystem leads manage entities, members read them.

The model conflates three responsibilities that must be separated:

| Responsibility | Current state | Target layer |
|---|---|---|
| **System of record** | CRUD endpoints plus read helpers | Admin API v1 (writes) |
| **Trust decision** | `GET /check`, `POST /validate`, `POST /verify` returning booleans | Authorization engine (read-only) |
| **Publication / federation** | absent | Signed snapshots + ingestors |

Separating them is the central architectural decision: the registry stores
*statements*, the evaluator answers *questions*, and the publisher emits
*verifiable snapshots* of the same statements.

## 2. Design principles

1. **PARC first.** Every grant is `(authority, entity, action, resource, context)`.
   Presence of an identifier is never sufficient for a trust decision.
2. **Time is explicit.** Every statement has `valid_from`/`valid_to`; every
   query may carry `at`/`context.time`; evaluation is deterministic at `t`.
3. **Fail closed.** Unknown, ambiguous, stale, suspended or expired state
   yields `false`/`valid: false`, never a permissive default.
4. **Never hard-delete.** Revocation is a state transition; history remains
   queryable for audit and time-travel.
5. **Cryptographic identity by digest.** Certificates are identified by the
   SHA-256 digest of their DER encoding, not by encoded text.
6. **Tenant isolation by construction.** `ecosystem_id` is part of every
   uniqueness key and every query; callers cannot widen scope.
7. **Deterministic, signed output.** Snapshots are canonicalized (RFC 8785),
   digested (SHA-256) and signed (JWS) so consumers can verify offline.
8. **Standards at the edge.** Internal representations may differ; wire
   contracts follow TRQP, RFC 5280, DID Core and RFC 9457.

## 3. Target architecture

```mermaid
flowchart TB
  subgraph edge[Edge]
    TRQP[TRQP endpoint<br/>POST /trqp/authorization<br/>POST /trqp/recognition]
    V1[Admin + evaluation API<br/>/api/v1]
    TL[Trust-list endpoints<br/>/api/v1/.../trust-list]
  end
  subgraph core[Core services]
    RESOLVE[Entity resolver]
    AUTHZ[Authorization evaluator]
    PATH[X.509 path validator]
    BIND[DID binder]
    SNAP[Snapshot builder + signer]
    SRC[Source ingestor]
  end
  subgraph data[Data]
    PG[(PostgreSQL<br/>trust_service schema)]
    REDIS[(Redis<br/>rate limit + cache)]
    KMS[(KMS / HSM)]
  end
  TRQP --> RESOLVE --> AUTHZ
  V1 --> AUTHZ
  V1 --> PATH --> AUTHZ
  V1 --> BIND --> AUTHZ
  TL --> SNAP --> PG
  SNAP --> KMS
  SRC --> PG
  AUTHZ --> PG
  AUTHZ --> REDIS
```

### 3.1 Component responsibilities

| Component | Reads | Writes | Notes |
|---|---|---|---|
| Admin API v1 | entities, artifacts, authorizations | same | Requires ecosystem lead |
| Entity resolver | `trusted_entities`, `dids` | — | DID/code/org/URI → canonical entity |
| Authorization evaluator | authorizations, entities, actions, resources | — | Pure function of `(ecosystem, entity, action, resource, t)` |
| X.509 path validator | certificates, anchors, authorizations | — | RFC 5280 path building + evaluation |
| DID binder | `dids`, DID documents (optional) | — | Syntax, registry binding, control proof |
| Snapshot builder | all of the above | `trust_list_versions` | Advisory lock per ecosystem |
| Signer | `trust_signing_keys` | — | KMS reference only; never stores private keys |
| Source ingestor | `trust_list_sources`, external URLs | entities, certs, sources | Same validation as admin API |

## 4. Trust decision pipeline

```mermaid
sequenceDiagram
  participant C as Consumer
  participant E as Edge (TRQP / v1)
  participant R as Entity resolver
  participant A as Authorization engine
  participant P as Postgres
  C->>E: query {authority, entity, action, resource, time}
  E->>E: validate syntax, authn, rate limit
  E->>R: normalize identifier
  R->>P: DID / code / org / canonical URI
  P-->>R: entity or ambiguity
  R-->>E: canonical entity
  E->>A: evaluate(ecosystem, entity, action, resource, t)
  A->>P: matching active authorization at t
  P-->>A: statement or none
  A-->>E: authorized + reason + evidence
  E-->>C: response {authorized, time_evaluated, message}
```

The same evaluator backs the TRQP endpoints, the v1 evaluation endpoint, the
X.509 validator and the DID validator. There MUST be exactly one implementation
of the authorization predicate.

### 4.1 Decision inputs

| Input | Required | Source | Validation |
|---|---|---|---|
| `authority_id` / `ecosystemId` | yes | request | RFC 3986; resolves to exactly one ecosystem |
| `entity` | yes | request | canonical URI, DID, `code`, or platform `orgId` |
| `action` | yes | request | registered action for the ecosystem |
| `resource` | yes | request | registered resource or literal; `*` means any |
| `time` | no | `at` / `context.time` | RFC 3339 with `Z`; defaults to server time |
| `locator` | no | `context.locator` | opaque string, ≤ 2048 chars |

## 5. Canonical model (PARC)

| PARC element | Registry concept | Storage |
|---|---|---|
| **P**rincipal | Trusted entity (issuer, verifier, holder, endorser, wallet provider) | `trusted_entities` |
| **A**ction | Registered verb | `trust_actions` |
| **R**esource | Credential type / doctype / schema / `*` | `trust_resources` |
| **C**ontext | Authority + evaluation time | `trust_ecosystems`, `context.time` |

A grant is a row in `trust_authorizations`:

```text
(authority_id, entity_id, action, resource, resource_match,
 status, valid_from, valid_to, statement_id)
```

Artifacts (DID, X.509 certificate) bind an entity to a cryptographic identity
and carry an `artifact_type` (`issuer`, `verifier`, `wallet`) plus optional
credential-type matchers. Artifact type is checked against the action's
`required_artifact_type` before the authorization predicate is evaluated.

## 6. Identifier strategy

### 6.1 Authority

- `trust_ecosystems.authority_id` is a single RFC 3986 string, globally unique.
- RECOMMENDED: `did:web:<host>` per W3C DID Core, or an HTTPS URI.
- The governance framework URI and TRQP endpoint are published:
  - in the authority DID document as `service` entries; and
  - in `GET /.well-known/trust-registry.json`.
- Migration default: `urn:uuid:<ecosystem-id>` is **not** used; use
  `https://<TRUST_PUBLIC_BASE_URL>/ecosystems/<ecosystem-id>` until a DID is
  provisioned, because TRQP recommends verifiable identifiers.

### 6.2 Entity

Resolution order in the scope of one ecosystem:

1. exact `canonical_id`;
2. DID in `dids.did`;
3. `trusted_entities.code`;
4. `trusted_entities.org_id` (platform organisation).

If more than one record matches, evaluation returns `ambiguous_entity` and
`false`. Duplicate DIDs and codes are prevented by unique constraints
([`01-data-model-and-migrations.md`](./01-data-model-and-migrations.md)).

Canonical ID format:

```text
https://<TRUST_PUBLIC_BASE_URL>/ecosystems/<ecosystem-uuid>/entities/<entity-uuid>
```

Imported entities (LoTE / peer TRQP):

```text
https://<TRUST_PUBLIC_BASE_URL>/ecosystems/<ecosystem-uuid>/sources/<source-uuid>/entities/<external-id>
```

`external-id` is percent-encoded and MUST remain stable across refreshes.

### 6.3 Action

- Lower-case token matching `^[a-z][a-z0-9._-]{0,63}$`.
- Seeded per ecosystem: `issue`, `verify`, `hold`, `endorse`.
- Each action declares `required_artifact_type` (`none`, `issuer`, `verifier`,
  `wallet`).
- Actions are machine-discoverable at
  `GET /api/v1/ecosystems/{ecosystemId}/actions`.

### 6.4 Resource

- A credential type identifier as defined by its format:

| Format | Resource identifier | Standard |
|---|---|---|
| `sd-jwt-vc` | `vct` URI | IETF SD-JWT VC |
| `mdoc` | document type, e.g. `org.iso.18013.5.1.mDL` | ISO/IEC 18013-5 |
| `anoncreds` | schema identifier | Hyperledger AnonCreds |
| any | `*` | — |

- Matching modes: `exact`, `prefix`, `any` (wildcard row).
- Precedence: exact > longest prefix > any.
- Resources are discoverable at
  `GET /api/v1/ecosystems/{ecosystemId}/resources`.

## 7. API surface map

All new contracts are under `/api/v1`; protocol endpoints are under `/trqp`.
Legacy paths remain available until Phase 5 and emit `Deprecation` (RFC 9745)
and `Sunset` (RFC 8594) headers.

| Domain | Legacy (deprecated) | v1 target |
|---|---|---|
| Entities | `POST/GET /api/trusted-entities?ecosystemId=` | `POST/GET /api/v1/ecosystems/{ecosystemId}/entities` |
| Entity | `GET/PUT/DELETE /api/trusted-entities/{id}` | `GET/PATCH/POST …/entities/{entityId}:revoke` |
| Service discovery | `GET /api/trusted-entities/code/{code}` | `GET …/entities/by-code/{code}` |
| Authorizations | — | `POST/GET …/entities/{entityId}/authorizations` |
| Evaluation | `POST /api/dids/verify`, `POST /api/x509-certificates/validate` | `POST …/authorizations/evaluate` |
| DIDs | `/api/dids*` | `…/entities/{entityId}/dids` |
| DID check | public `GET /api/dids/check` | `POST …/dids/validate` (authenticated, scoped) |
| Certificates | `/api/x509-certificates*` | `…/entities/{entityId}/certificates` |
| Cert validation | `POST /api/x509-certificates/validate` | `POST …/certificates/validate` |
| Cert verify | `POST /api/x509-certificates/verify` | removed; use `…/certificates/validate` |
| Trust list | — | `GET …/trust-list`, `GET …/trust-list/versions/{version}` |
| JWKS | — | `GET …/jwks.json` |
| Recognition | — | `POST/GET …/recognitions` |
| Sources | — | `POST/GET …/trust-list-sources` |
| TRQP | — | `POST /trqp/authorization`, `POST /trqp/recognition` |
| Discovery | — | `GET /.well-known/trust-registry.json` |

### 7.1 Versioning rules

- Path versioning (`/api/v1`) for the administrative and evaluation API.
- TRQP protocol version is declared in discovery metadata and documentation;
  the wire contract is TRQP 2.0.
- Additive changes (new optional fields, new endpoints) are non-breaking.
- Removing or renaming a required field requires `/api/v2`.
- Deprecated endpoints: `Deprecation: @<unix-seconds>` and
  `Sunset: <HTTP-date>` on every response; OpenAPI `deprecated: true`.

### 7.2 Pagination, filtering, concurrency

- Cursor pagination: `limit` (1–200, default 50), `cursor` (opaque base64url).
- Stable ordering: `created_at ASC, id ASC` unless documented otherwise.
- Concurrency: `ETag` on mutable resources; `If-Match` REQUIRED for `PATCH`.
- Maximum request body: 1 MiB; certificate chains: 10 certificates,
  16 KiB per certificate.

## 8. Non-goals

- Issuing or verifying credentials.
- Implementing wallets or presentation protocols.
- Authoring governance frameworks.
- Custodying private keys (KMS/HSM contract only).
- Serving as a certificate authority.
- General-purpose search or analytics.

## 9. Architecture decision records

| ADR | Decision | Rationale | Consequences |
|---|---|---|---|
| ADR-001 | Separate system of record, evaluation and publication | Prevents policy logic leaking into CRUD; enables caching and offline verification | More components; shared evaluator library |
| ADR-002 | PARC is the only authorization model | TRQP alignment; removes role-presence checks | `roles[]` becomes derived, not authoritative |
| ADR-003 | Immutable, signed, versioned snapshots | Offline verification; audit trail | Storage growth; publication job |
| ADR-004 | Soft revoke only; no hard delete | Auditability and time-travel | Queries must filter state; data retention policy |
| ADR-005 | Certificate identity = SHA-256(DER) | Encoding-independent equality | Backfill required; fingerprint is public |
| ADR-006 | `ecosystem_id` in every uniqueness key | Multi-tenant reuse of codes/DIDs | Legacy global uniques dropped |
| ADR-007 | Pull-based federation with explicit anchors | Avoid implicit trust; support ETSI LoTE/TRQP | Ingest worker; freshness policy |
| ADR-008 | Fail closed on evaluation | Security default | Some legacy permissive behavior is removed |

## 10. Gap closure matrix

| Gap (current) | Target | Spec | Work items |
|---|---|---|---|
| Identifier presence = trust | PARC evaluation | 02 | TR-011…TR-016 |
| No status/expiry/role enforcement | Effective status + artifact/action check | 02, 03 | TR-014, TR-020 |
| Byte-equal certificate matching | SHA-256 DER + RFC 5280 path | 03 | TR-017…TR-023 |
| No chain validation | Path building to ecosystem anchor | 03 | TR-019 |
| Global unique `code`/`did` | Per-ecosystem uniqueness | 01 | TR-003, TR-005, TR-008 |
| No trust-list output | Signed snapshots + JWKS | 05 | TR-028…TR-033 |
| No TRQP | Authorization + recognition endpoints | 06 | TR-034…TR-038 |
| No federation | ETSI LoTE / TRQP ingestion | 07 | TR-039…TR-043 |
| Query-param tenancy | Token-derived scope + membership check | 08 | TR-045 |
| Ad-hoc errors | RFC 9457 Problem Details | 08 | TR-047 |
| In-memory rate limit | Redis-backed policies | 08 | TR-046 |
| No audit | Append-only audit with hash chain | 09 | TR-050 |
| No tests/CI | Conformance and regression suites | 09 | TR-053, TR-054 |

## 11. Cross-cutting invariants

1. `ecosystem_id` is present on every entity-scoped table and every query.
2. No write endpoint accepts `ecosystem_id` only as a query parameter without
   verifying token scope.
3. Every response that asserts trust carries `time_evaluated` and a machine
   readable reason.
4. Every published snapshot is signed and digest-addressed.
5. Every state change emits an audit event with actor, object and request ID.
6. Legacy behavior that contradicts these invariants is removed by Phase 5.

