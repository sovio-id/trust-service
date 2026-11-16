# 02 — Authorization Model (PARC)

| Field | Value |
|---|---|
| Status | Draft |
| Depends on | `00-architecture.md`, `01-data-model-and-migrations.md` |
| Standards | TRQP-2.0 (PARC), RFC 3986, RFC 3339, RFC 9457 |
| Work items | TR-011 … TR-016 |

## 1. Model

An authorization statement is an immutable record of an authority granting an
entity permission to perform an action on a resource for a validity window.

```text
statement_id : urn:uuid:<uuid>
authority    : trust_ecosystems.authority_id
entity       : trusted_entities.canonical_id
action       : trust_actions.action
resource     : trust_resources.resource
match        : exact | prefix | any
validity     : [valid_from, valid_to)
status       : active | suspended | revoked
```

There is no other source of authority. Legacy `roles[]` is a **projection**:
`issuer→issue`, `verifier→verify`, `holder→hold`, `endorser→endorse`, each with
resource `*` and match `any`.

## 2. Effective status

Evaluation never trusts stored `status` alone.

```text
effective(status, valid_from, valid_to, revoked_at, t):
  if status = 'revoked' or revoked_at <= t        -> revoked
  if status = 'suspended'                         -> suspended
  if status = 'inactive'                          -> inactive
  if t < valid_from                               -> not_yet_valid
  if valid_to is not null and t >= valid_to       -> expired
  otherwise                                       -> active
```

An entity is evaluable only when its effective status is `active` and
`deleted_at IS NULL`.

## 3. Evaluation algorithm

```text
evaluate(ecosystem, entityRef, action, resource, at = now):
  1. resolve ecosystem by id or authority_id           -> 404 if unknown
  2. normalize entityRef (canonical | DID | code | org) -> ambiguous => false
  3. resolve action in trust_actions                    -> unknown => false
  4. resolve resource in trust_resources (optional)     -> unknown => false unless literal match
  5. load entity; require effective status active
  6. select best matching active authorization at `at`
  7. return { authorized, reason, authorization }
```

Step 6 ordering:

1. `resource_match = 'exact'` and `resource = :resource`
2. `resource_match = 'prefix'` and `:resource LIKE resource || '%'`,
   longest `length(resource)` first
3. `resource_match = 'any'`

SQL used by the evaluator (single round trip):

```sql
SELECT a.id, a.statement_id, a.action, a.resource, a.resource_match,
       a.valid_from, a.valid_to
FROM trust_service.trust_authorizations a
JOIN trust_service.trusted_entities e ON e.id = a.entity_id
WHERE a.ecosystem_id = $1
  AND a.entity_id = $2
  AND a.action = $3
  AND a.status = 'active'
  AND a.valid_from <= $4
  AND (a.valid_to IS NULL OR $4 < a.valid_to)
  AND (
        a.resource_match = 'any'
     OR (a.resource_match = 'exact'  AND a.resource = $5)
     OR (a.resource_match = 'prefix' AND $5 LIKE a.resource || '%')
      )
  AND e.deleted_at IS NULL
  AND e.status = 'active'
ORDER BY CASE a.resource_match
           WHEN 'exact' THEN 0 WHEN 'prefix' THEN 1 ELSE 2 END,
         length(a.resource) DESC
LIMIT 1;
```

The evaluator MUST be a pure function of the database state at `at`; it MUST
NOT consult request headers, roles, or cached permissive state.

## 4. Reason codes

| Code | Meaning | `authorized` |
|---|---|---|
| `authorized` | Matching statement found | `true` |
| `no_matching_authorization` | Entity exists; no statement for action/resource | `false` |
| `authorization_suspended` | Matching statement suspended | `false` |
| `authorization_not_yet_valid` | `at < valid_from` | `false` |
| `authorization_expired` | `at >= valid_to` | `false` |
| `entity_suspended` | Entity status suspended | `false` |
| `entity_revoked` | Entity revoked/deleted | `false` |
| `entity_inactive` | Entity inactive | `false` |
| `entity_not_found` | No registry record | `false` |
| `ambiguous_entity` | Identifier maps to >1 entity | `false` |
| `action_not_supported` | Action not registered | `false` |
| `resource_not_supported` | Resource not registered and no literal grant | `false` |
| `artifact_type_mismatch` | Artifact cannot perform action (see §3.1) | `false` |

`artifact_type_mismatch` is returned only by artifact-bound validators
(certificate/DID); the PARC evaluator reports authorization state only.

### 4.1 Artifact-to-action mapping

| Action | Required artifact type |
|---|---|
| `issue` | `issuer` |
| `verify` | `verifier` |
| `hold` | `wallet` |
| `endorse` | `issuer` |

The mapping is data, not code: `trust_actions.required_artifact_type`.

## 5. Endpoint contracts

Common rules:

- Base: `/api/v1/ecosystems/{ecosystemId}`.
- Auth: bearer JWT; writes require ecosystem lead; reads require member.
- Content type: `application/json`; errors: `application/problem+json` (RFC 9457).
- ETag on every mutable resource; `If-Match` REQUIRED for `PATCH`.
- `X-Request-ID` accepted (UUID) or generated; echoed.

### 5.1 Create authorization

`POST /api/v1/ecosystems/{ecosystemId}/entities/{entityId}/authorizations`

```json
{
  "action": "issue",
  "resource": "urn:eudi:pid:1",
  "resourceMatch": "exact",
  "validFrom": "2026-11-16T00:00:00Z",
  "validTo": "2027-11-16T00:00:00Z",
  "evidenceUri": "https://governance.example/records/123",
  "idempotencyKey": "8a1f0f8e-2c4d-4f1a-9e1e-3f0f8e2c4d4f"
}
```

| Field | Type | Required | Rules |
|---|---|---|---|
| `action` | string | yes | Must exist in `trust_actions` |
| `resource` | string | yes | RFC 3986 or `*`; ≤ 2048 chars |
| `resourceMatch` | enum | no | `exact` (default), `prefix`, `any` |
| `validFrom` | RFC 3339 | no | Default `now()`; must be `< validTo` |
| `validTo` | RFC 3339 | no | `null` = open-ended |
| `evidenceUri` | URI | no | HTTPS; governance evidence |
| `idempotencyKey` | UUID | no | Replay returns the original statement |

Response `201 Created`, `Location`, `ETag`:

```json
{
  "id": "9f4c…",
  "statementId": "urn:uuid:3b1e…",
  "ecosystemId": "8daf…",
  "entityId": "5a2c…",
  "canonicalEntityId": "https://trust.example/ecosystems/8daf…/entities/5a2c…",
  "action": "issue",
  "resource": "urn:eudi:pid:1",
  "resourceMatch": "exact",
  "status": "active",
  "validFrom": "2026-11-16T00:00:00Z",
  "validTo": "2027-11-16T00:00:00Z",
  "createdBy": "user-123",
  "createdAt": "2026-11-16T10:00:00Z",
  "updatedAt": "2026-11-16T10:00:00Z"
}
```

Errors: `400` validation, `401`, `403` not lead, `404` entity/action,
`409` overlapping live statement or duplicate idempotency key, `413`.

### 5.2 List authorizations

`GET …/entities/{entityId}/authorizations?at=&status=&action=&resource=&limit=&cursor=`

- `at` (RFC 3339): return statements effective at that time; default now.
- `status`: `active|suspended|revoked`; default all non-revoked.
- Response: `{ "data": [ … ], "nextCursor": null }`.

### 5.3 Update and revoke

`PATCH …/authorizations/{authorizationId}` — only `validTo`, `status`
(`active|suspended`), `evidenceUri` are mutable. `action`, `resource` and
`resourceMatch` are immutable; changing them requires revoke + create.

`POST …/authorizations/{authorizationId}/revoke`

```json
{
  "reason": "superseded",
  "revokedAt": "2026-11-16T12:00:00Z",
  "note": "Replaced by statement urn:uuid:…"
}
```

Sets `status='revoked'`, `valid_to=revokedAt` (default now) and emits an audit
event. Idempotent: replaying returns `200` with the existing record.

There is **no `DELETE`**. A `DELETE` request returns `405` with
`Allow: POST` and a problem detail pointing at the revoke operation.

### 5.4 Evaluate authorization

`POST /api/v1/ecosystems/{ecosystemId}/authorizations/evaluate`

```json
{
  "entityId": "did:web:issuer.example",
  "action": "issue",
  "resource": "urn:eudi:pid:1",
  "at": "2026-11-16T00:00:00Z"
}
```

`entityId` accepts any resolvable reference (canonical URI, DID, `code`,
`orgId`). Response is always `200` when the request is well-formed and the
ecosystem exists:

```json
{
  "authorized": true,
  "entityId": "did:web:issuer.example",
  "canonicalEntityId": "https://trust.example/ecosystems/8daf…/entities/5a2c…",
  "action": "issue",
  "resource": "urn:eudi:pid:1",
  "at": "2026-11-16T00:00:00Z",
  "evaluatedAt": "2026-11-16T10:00:01Z",
  "reason": "authorized",
  "statement": {
    "id": "9f4c…",
    "statementId": "urn:uuid:3b1e…",
    "validFrom": "2026-11-16T00:00:00Z",
    "validTo": "2027-11-16T00:00:00Z"
  }
}
```

Denied example:

```json
{
  "authorized": false,
  "entityId": "did:web:issuer.example",
  "canonicalEntityId": "https://trust.example/ecosystems/8daf…/entities/5a2c…",
  "action": "verify",
  "resource": "urn:eudi:pid:1",
  "at": "2026-11-16T00:00:00Z",
  "evaluatedAt": "2026-11-16T10:00:01Z",
  "reason": "no_matching_authorization"
}
```

Status codes: `200` evaluated (allowed or denied), `400` malformed,
`401` unauthenticated, `403` caller not a member of the ecosystem,
`404` unknown ecosystem, `429` rate limited.

### 5.5 Discovery endpoints

`GET /api/v1/ecosystems/{ecosystemId}/actions`

```json
{
  "data": [
    { "action": "issue", "requiredArtifactType": "issuer",
      "description": "Authorized to issue credentials", "status": "active" }
  ]
}
```

`GET /api/v1/ecosystems/{ecosystemId}/resources?format=`

```json
{
  "data": [
    { "resource": "urn:eudi:pid:1", "format": "sd-jwt-vc",
      "match": "exact", "description": "PID", "status": "active" }
  ]
}
```

Both endpoints are sourced from `trust_actions`/`trust_resources`, making the
vocabulary machine-discoverable as TRQP recommends.

## 6. Worked examples

### 6.1 Authorized issuer for a specific credential type

State:
- Entity `E` active, `canonicalId=https://trust.example/ecosystems/8daf…/entities/5a2c…`, DID `did:web:issuer.example`.
- Authorization A1: `(action=issue, resource=urn:eudi:pid:1, match=exact, active, [2026-01-01Z, 2027-01-01Z))`.

Query: `evaluate(entityId="did:web:issuer.example", action="issue", resource="urn:eudi:pid:1", at="2026-06-01Z")`

Result: `authorized=true`, `reason="authorized"`, `statement=A1`.

### 6.2 Prefix match (longest prefix wins)

State:
- A1: `(issue, urn:eudi:, prefix, active)`
- A2: `(issue, urn:eudi:pid:, prefix, active)`

Query: `resource="urn:eudi:pid:1"` → selects A2 (longer prefix).  
Query: `resource="urn:eudi:mdl:1"` → selects A1.  
Query: `resource="urn:other:x"` → falls through to wildcard if present, else `no_matching_authorization`.

### 6.3 Denials by effective status

| Scenario | Reason |
|---|---|
| Entity `suspended` | `entity_suspended` |
| Entity `revoked` / `deleted_at` set | `entity_revoked` |
| Matching statement `suspended` | `authorization_suspended` |
| `at < valid_from` | `authorization_not_yet_valid` |
| `at >= valid_to` | `authorization_expired` |
| No statement for `(action,resource)` | `no_matching_authorization` |
| Two entities resolve to same DID/code in scope | `ambiguous_entity` (fail closed) |

### 6.4 Legacy role projection (compatibility, Phase 1–4)

For an entity with legacy `roles=["issuer","holder"]`, M4 creates:
- `(action=issue, resource=*, match=any, valid_from=created_at)`
- `(action=hold, resource=*, match=any, valid_from=created_at)`

`GET /entities/{id}` continues to return `roles` derived by projecting active wildcard authorizations back to role names until Phase 5 (TR-009). Clients MUST migrate to authorization-aware checks.

## 7. Invariants and validation rules

1. **Single source of truth:** only `trust_authorizations` determine authorization; `roles[]` is never read for decisions after M8.
2. **Immutability:** `action`, `resource`, `resourceMatch`, `statementId`, `entityId`, `ecosystemId` are immutable after create. Mutable: `status` (active↔suspended, →revoked), `validTo` (may only be shortened, except by privileged correction emitting audit), `evidenceUri`, `updatedBy`.
3. **No overlap:** for a given `(ecosystem, entity, action, resource, resource_match)` there MUST NOT be overlapping active validity ranges. Enforced by exclusion constraint or transactional check (§1 M4/M7).
4. **Revocation is terminal:** `status=revoked` cannot transition back; a new statement must be created instead.
5. **Referential integrity:** `action` must exist and be active in `trust_actions`; `resource='*'` requires `resourceMatch='any'`.
6. **Tenant isolation:** evaluator always filters by resolved `ecosystem_id`; entity resolution is scoped to the same ecosystem. Cross-ecosystem grants are expressed only via `trust_recognitions` (spec 07).
7. **Determinism:** same inputs `(ecosystem, entity, action, resource, at)` and same DB state ⇒ same result and reason.
8. **Fail closed:** any resolution error, ambiguity, unknown action/resource, or missing data yields `authorized=false` with a specific reason; never a default allow.
9. **Audit:** create, patch, revoke, and every evaluation decision above a configurable sampling policy emit `trust_audit_events`.

## 8. Performance notes

- Primary evaluation path is the single indexed query in §3 (index `ix_auth_eval` + predicate on status/validity). Target: p50 < 5 ms, p99 < 20 ms at 10k entities / 50k authorizations per ecosystem.
- Hot-path cache (Redis, optional, Phase 2+): key `authz:{ecosystem}:{entity}:{action}:{resource}:{at_bucket}` with TTL ≤ min(60s, time to `valid_to`); invalidated on any authorization/entity mutation for the entity. Cache stores only the decision + reason + statement id; correctness does not depend on cache (cache-aside, fail open to DB).
- Prefix matching: exact and `any` are indexed directly; prefix uses `LIKE 'prefix%'` which can use a btree/text_pattern_ops or `pg_trgm` gin index on `resource` when many prefix grants exist. If prefix grants remain rare (<1% rows) the ordered scan after the selective predicates is sufficient.
- Pagination/listing: cursor on `(created_at,id)`. Avoid `OFFSET` for large sets.
- Bulk import (federation) uses batched upserts and defers non-unique index maintenance where safe.

## 9. Acceptance criteria (TR-011 … TR-016)

- [ ] **TR-011** Model/DDL: `trust_actions`, `trust_resources`, `trust_authorizations` exist per `01-data-model-and-migrations.md` with constraints and indexes; seeded actions/resources per ecosystem.
- [ ] **TR-012** Evaluator: single implementation of §3 algorithm; unit tests cover every reason code in §4 and precedence in §3 step 6.
- [ ] **TR-013** API: create/list/patch/revoke/evaluate/discovery endpoints conform to §5 (schemas, status codes, RFC 9457 errors, ETag/If-Match, idempotency).
- [ ] **TR-014** Effective status: entity and statement status/validity enforced per §2; suspended/expired/not-yet-valid/revoked entities and statements never authorize.
- [ ] **TR-015** Legacy projection: during dual-read window, projected `roles[]` matches active wildcard authorizations; decisions are identical to legacy for previously-valid cases and correctly stricter where legacy was permissive.
- [ ] **TR-016** Migration/backfill: M4 authorization backfill is idempotent; post-migration validation queries in spec 01 §6 pass; sampled comparison shows no unintended denials for valid active entities.
- [ ] Conformance vectors (spec 09): authorized exact/prefix/wildcard, all denial reasons, ambiguity, time-travel (`at` in past/future), immutability/revocation rules.
- [ ] No hard deletes; every mutation emits audit event (spec 09). `DELETE` returns 405.

