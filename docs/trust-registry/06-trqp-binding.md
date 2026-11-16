# 06 — TRQP v2.0 Binding

| Field | Value |
|---|---|
| Status | Draft |
| Depends on | `00`, `02`, `04`, `05` |
| Standards | ToIP TRQP v2.0 (DOI 10.5281/zenodo.18789010), RFC 3986, RFC 3339, RFC 9457 |
| Work items | TR-034 … TR-038 |
| Conformance | CT-1 |

## 1. Purpose

Expose the trust registry as a ToIP TRQP v2.0-compliant endpoint (HTTPS binding) so external verifiers/issuers/wallets can query authorization and recognition using standard PARC semantics.

## 2. Endpoint mapping

Base path: `/trqp` (protocol surface, distinct from admin `/api/v1`).

| TRQP operation | Method & path | Backed by |
|---|---|---|
| Authorization query | `POST /trqp/authorization` | spec 02 evaluator |
| Recognition query | `POST /trqp/recognition` | spec 07 / `trust_recognitions` |
| Discovery (metadata) | `GET /.well-known/trust-registry.json` | ecosystem config, JWKS, lists |

Administrative management of recognitions/sources remains under `/api/v1` (not part of TRQP query binding).

## 3. Authorization query

### Request

```json
{
  "authority_id": "https://trust.example/ecosystems/8daf…",
  "entity_id": "did:web:issuer.example",
  "action": "issue",
  "resource": "urn:eudi:pid:1",
  "context": {
    "time": "2026-11-16T00:00:00Z"
  }
}
```

- `authority_id` REQUIRED (RFC 3986). Resolves to a known ecosystem `authority_id`.
- `entity_id` REQUIRED. Resolved per spec 00/02 (canonical/DID/code as supported by public profile; see §5).
- `action`, `resource` REQUIRED.
- `context.time` OPTIONAL (RFC 3339, UTC `Z`); defaults to server evaluation time.

### Response `200`

```json
{
  "authority_id": "https://trust.example/ecosystems/8daf…",
  "entity_id": "did:web:issuer.example",
  "action": "issue",
  "resource": "urn:eudi:pid:1",
  "authorized": true,
  "time_requested": "2026-11-16T00:00:00Z",
  "time_evaluated": "2026-11-16T10:00:01Z",
  "message": "authorized"
}
```

`message` carries the reason code (spec 02 §4) for debuggability; semantics are driven by `authorized`. Additional non-normative fields MAY be included but MUST NOT change meaning.

## 4. Recognition query

### Request

```json
{
  "authority_id": "https://trust.example/ecosystems/8daf…",
  "entity_id": "https://other-authority.example",
  "action": "issue",
  "resource": "urn:eudi:pid:1",
  "context": { "time": "2026-11-16T00:00:00Z" }
}
```

- `entity_id` here is the **recognized authority** identifier (peer authority), per TRQP recognition semantics.
- Evaluated against `trust_recognitions` effective at `context.time`.

### Response `200`

```json
{
  "authority_id": "https://trust.example/ecosystems/8daf…",
  "entity_id": "https://other-authority.example",
  "action": "issue",
  "resource": "urn:eudi:pid:1",
  "recognized": true,
  "time_requested": "2026-11-16T00:00:00Z",
  "time_evaluated": "2026-11-16T10:00:01Z",
  "message": "recognized"
}
```

Recognition reasons: `recognized`, `not_recognized`, `recognition_suspended|expired|not_yet_valid|revoked`, `authority_not_found`, `action_not_supported`.

## 5. Semantics, privacy, and anti-enumeration

- **Scoped:** every query is evaluated within the resolved `authority_id` ecosystem only. No cross-ecosystem leakage.
- **Fail closed:** unknown/malformed/ambiguous inputs → `authorized:false`/`recognized:false` with appropriate message (or 4xx only for structurally invalid requests per §6).
- **Anti-enumeration:** for unauthenticated/public queries, avoid distinguishing `entity_not_found` from `no_matching_authorization` where it would enable oracle/enumeration; return a generic denial reason (e.g. `not_authorized`) while logging precise reason internally. Authenticated/admin evaluation endpoints may return precise reasons.
- **Public read:** allowed only if `trust_ecosystems.public_read=true` for the authority; otherwise TRQP requires authentication consistent with deployment policy (bearer/mTLS as configured) and enforces rate limits.

## 6. Errors and status codes

- `200` — well-formed query evaluated (allow or deny). Preferred for TRQP decisions.
- `400` — malformed JSON, missing required fields, invalid RFC 3986/3339 syntax. Body: `application/problem+json` (RFC 9457) with `type`, `title`, `status`, `detail`, `instance`.
- `401`/`403` — authentication/authorization failure when endpoint not public.
- `404` — unknown `authority_id` (MAY be returned as denial `200` in public mode to avoid discovery; choose one policy and document consistently; RECOMMENDED: `404` problem for clearly unknown authority, generic denial for entity-level misses).
- `429` — rate limited (`Retry-After`).
- `5xx` — server error; never imply authorization.

Despite TRQP examples referencing RFC 7807, this service uses RFC 9457 (obsoletes 7807) for problem details.

## 7. Discovery document

`GET /.well-known/trust-registry.json` (and/or per-ecosystem discovery):

```json
{
  "authority_id": "https://trust.example/ecosystems/8daf…",
  "trqp": {
    "version": "2.0",
    "authorization": "https://host/trqp/authorization",
    "recognition": "https://host/trqp/recognition"
  },
  "trustList": "https://host/api/v1/ecosystems/8daf…/trust-list",
  "jwks": "https://host/api/v1/ecosystems/8daf…/jwks.json",
  "governanceFramework": "https://governance.example/framework"
}
```

## 8. Conformance matrix (CT-1)

| Requirement (TRQP 2.0) | Implementation | Test |
|---|---|---|
| HTTPS binding, POST authorization/recognition | `/trqp/authorization`, `/trqp/recognition` | TR-034 |
| PARC inputs: authority/entity/action/resource/context.time | request schema & validation | TR-035 |
| Boolean decision + timing fields in response | `authorized`/`recognized`, `time_requested`, `time_evaluated` | TR-035/036 |
| Deterministic evaluation at requested time | evaluator `at=context.time` | TR-012,035 |
| Authority/recognition semantics | `trust_ecosystems` / `trust_recognitions` | TR-036,039 |
| Discovery/metadata | well-known document | TR-037 |
| Interop with signed trust artifacts (ecosystem) | trust-list/JWKS linkage | TR-028,037 |

## 9. Acceptance criteria (TR-034 … TR-038)

- [ ] Endpoints, schemas, and status semantics per §§2–6; TRQP 2.0 authorization and recognition queries pass conformance vectors.
- [ ] `context.time` honored; defaults correct; `time_evaluated` returned.
- [ ] Recognition queries backed by `trust_recognitions` (spec 07).
- [ ] Discovery document published and accurate.
- [ ] Anti-enumeration policy enforced for public mode; precise reasons available to authorized callers; rate limits applied.
- [ ] Problem details RFC 9457 on structural/HTTP errors.
