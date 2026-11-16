# 04 — DID Trust Binding and Evaluation

| Field | Value |
|---|---|
| Status | Draft |
| Depends on | `00`, `01`, `02` |
| Standards | W3C DID Core 1.0, W3C Data Integrity 1.0, RFC 3986, RFC 9457 |
| Work items | TR-024 … TR-027 |
| Conformance | CT-4 |

## 1. Purpose

Move from "DID exists in some ecosystem" to "DID is syntactically valid, bound to a trusted entity in the resolved ecosystem, under an allowed method, with effective status/validity, and (when required) control-proven", and evaluate it against PARC authorizations.

## 2. DID model

- **Syntax:** MUST conform to W3C DID Core (`did:<method>:<method-specific-id>`). Reject malformed DIDs (`invalid_did_syntax`).
- **Method allowlist:** `trust_ecosystems.allowed_did_methods` (text[]). Empty = all syntactically valid methods allowed; non-empty = DID's method MUST be in the list (`method_not_allowed`). `did_method` stored for indexing.
- **Binding:** `dids` rows bind `(ecosystem_id, did, entity_id, artifact_type, status, valid_from, valid_to, credential_types, source_id)`. Uniqueness: `(ecosystem_id, did)` (spec 01). A DID MUST NOT be registered to multiple entities in the same ecosystem (ambiguous => fail closed); cross-ecosystem reuse is allowed because scope is explicit.
- **Artifact type:** `issuer|verifier|wallet`, aligned with action requirements (spec 02 §4.1).

## 3. Control proof (optional, ecosystem-configured)

When `trust_ecosystems.require_did_control_proof` is true (or per-registration policy requires it), registration/activation requires proof that the registrant controls the DID:

1. **Challenge:** server issues a nonce + domain + expiry (e.g. 5 minutes), bound to `(ecosystem_id, entity_id, did)`.
2. **Proof:** client signs challenge using a verification method from the DID's controlling document, formatted per W3C Data Integrity (or an approved JWS proof profile). Proof includes `verificationMethod`, `created`, `challenge`, `domain`.
3. **Verification:** resolve/obtain DID document (by configured resolver/method support), locate `verificationMethod`, verify signature and key purpose (authentication/assertionMethod as appropriate), verify challenge/domain/expiry, check document id matches DID.
4. **Record:** on success set `control_verified_at`, store `did_document_hash` (SHA-256 of canonicalized document) for audit; on failure reject with `control_proof_failed`.

If control proof is not required, `control_verified_at` may be null; evaluation still enforces registry binding and status/validity. Unsupported/unresolvable methods when proof is required => `control_proof_unavailable` (fail closed).

## 4. DID evaluation contract

### 4.1 Validate DID

`POST /api/v1/ecosystems/{ecosystemId}/dids/validate`

Request:
```json
{
  "did": "did:web:issuer.example",
  "action": "issue",
  "resource": "urn:eudi:pid:1",
  "at": "2026-11-16T00:00:00Z",
  "proof": { }
}
```
- `action`/`resource` optional: if omitted, validates binding/status only; if provided, evaluates authorization (spec 02).
- `proof` optional: when supplied, verifies control proof inline (for challenge-response flows) in addition to registry checks.

Response `200` (evaluated):
```json
{
  "valid": true,
  "did": "did:web:issuer.example",
  "canonicalEntityId": "https://trust.example/ecosystems/…/entities/…",
  "artifactType": "issuer",
  "status": "active",
  "controlVerified": true,
  "authorized": true,
  "reason": "authorized",
  "at": "2026-11-16T00:00:00Z",
  "evaluatedAt": "2026-11-16T10:00:01Z"
}
```

Denial reasons extend spec 02: `invalid_did_syntax`, `method_not_allowed`, `did_not_found`, `did_inactive|suspended|revoked|expired|not_yet_valid`, `artifact_type_mismatch`, `control_proof_failed|unavailable`, plus authorization reasons.

### 4.2 Legacy `/api/dids/check` deprecation

- Current behavior: public, cross-ecosystem existence check — **security risk** (information disclosure, no tenancy/status/role). 
- Phase 0: require auth and scope to caller ecosystem; return `valid` only if active+effective (stop permissive existence leak) or, if breaking, gate behind flag and log usage.
- Phase 3+: return `410`/`301` to `POST /api/v1/ecosystems/{id}/dids/validate` with `Deprecation`/`Sunset`; remove in Phase 5. Public unauthenticated checks are not supported except via TRQP when `public_read` is enabled (spec 06/08).

## 5. Admin contracts

- `POST /entities/{entityId}/dids` register: body `{ "did", "artifactType", "credentialTypes?", "validFrom?", "validTo?" }`. Validates syntax, method allowlist, uniqueness in ecosystem; triggers control-proof flow if required (returns `202` pending proof or `201` active).
- `GET /entities/{entityId}/dids` list (filter by status, at).
- `PATCH /dids/{didId}` mutable: `status` (active↔suspended), `validTo`, `credentialTypes`, `artifactType` (if no conflicting active use) with `If-Match`.
- `POST /dids/{didId}/revoke` terminal revoke. No hard delete (405).
- `POST /dids/{didId}/control-proof/challenge` and `/verify` for proof flow.

## 6. Acceptance criteria (TR-024 … TR-027)

- [ ] Syntax and method allowlist enforced on registration and validation.
- [ ] `(ecosystem_id,did)` uniqueness; ambiguity fails closed.
- [ ] Effective status/validity enforced; artifact-type checked against requested action.
- [ ] Control-proof flow works when required; unverifiable/unavailable proof fails closed.
- [ ] Legacy `/check` scoped/deprecated per §4.2 with no cross-ecosystem leakage.
- [ ] Conformance vectors: valid bound DID, unknown, wrong method, suspended/expired, artifact mismatch, proof success/failure.
