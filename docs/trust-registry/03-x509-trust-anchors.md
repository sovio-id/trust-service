# 03 — X.509 Trust Anchors and Path Validation

| Field | Value |
|---|---|
| Status | Draft |
| Depends on | `00`, `01`, `02` |
| Standards | RFC 5280, RFC 6960 (optional), RFC 7517 (informative), RFC 8785, RFC 9457 |
| Work items | TR-017 … TR-023 |
| Conformance | CT-3 |

## 1. Purpose

Replace byte-equality certificate matching with standards-based X.509 trust decisions: certificates are normalized to DER, identified by SHA-256 fingerprint, classified by role, and validated by building a path to an ecosystem trust anchor per RFC 5280, then evaluated against PARC authorizations.

## 2. Certificate model

### 2.1 Identity and normalization

- **Canonical form:** DER (`bytea` in DB). PEM and base64-DER inputs are accepted and decoded; the stored `der` is the exact DER encoding.
- **Fingerprint:** `fingerprint_sha256 = SHA-256(DER)` (32 bytes). This is the primary identity for matching and de-duplication.
- **Never** compare encoded text, PEM headers/whitespace, or base64 variants. Never use serial number or subject alone as identity (not globally unique).

### 2.2 Classification

| Field | Values | Derivation / rule |
|---|---|---|
| `cert_role` | `root`, `intermediate`, `signing` | From `basicConstraints`: self-issued+CA → root; CA not self-issued → intermediate; else signing |
| `is_trust_anchor` | boolean | True only for designated anchors (`cert_role=root` by default; intermediates may be anchors only if explicitly designated per policy) |
| `artifact_type` | `issuer`, `verifier`, `wallet` | Must align with entity/action mapping (spec 02 §4.1) |
| `purpose` | `issuance`,`revocation`,`authentication`,`wallet`,`other` | Declared at registration; validated against key usage where present |
| `status` | `active`,`inactive`,`suspended`,`revoked` | Managed state; effective status also considers validity window and revocation |

### 2.3 Extracted metadata (stored for indexing, not authoritative over DER)

`subject_dn`, `issuer_dn`, `serial_number` (hex), `ski`, `aki`, `not_before`, `not_after`. Re-parsed from `der` when needed; stored values must be consistent with DER or registration is rejected.

## 3. Path validation algorithm (RFC 5280)

`validate_chain(chainDer[], ecosystemId, purpose, at = now)`:

1. **Input normalization:** each element decoded to DER, fingerprinted, duplicates removed preserving order; reject if empty or > 10 certs or any cert > 16 KiB.
2. **Identify candidate leaf:** default last element presented as end-entity (or explicit `leafIndex`); MUST NOT be a CA cert for end-entity use unless policy allows.
3. **Select trust anchors:** `x509_certificates` where `ecosystem_id`, `is_trust_anchor=true`, `status=active`, effective at `at`. An empty anchor set => fail `no_trust_anchor`.
4. **Path building:** construct candidate paths from leaf to an anchor by matching `issuer_dn`↔`subject_dn` and `AKI`↔`SKI` when present. Prefer paths terminating in a designated anchor.
5. **Per-certificate checks** (for each cert in path, at `at`): 
   - signature verifies over issuer public key (chain integrity);
   - `notBefore <= at <= notAfter`;
   - not revoked in registry (`status != revoked`, `revoked_at` null or > at);
   - basicConstraints: CA certs in path (except leaf) must have `cA=true` and pathLenConstraint satisfied;
   - keyUsage/extendedKeyUsage consistent with `purpose` when extensions present (fail closed on explicit mismatch).
6. **Name/constraint processing:** apply RFC 5280 name constraints and policies if configured for the ecosystem; reject on violation.
7. **Revocation (optional, policy-driven):** if ecosystem policy enables and revocation data available, check CRL/OCSP per RFC 5280/RFC 6960; if required but unavailable/unverifiable and policy is strict => fail `revocation_unknown`; if policy is soft => warn but do not fail solely on unavailability (record in result).
8. **Result:** success returns validated path (leaf→…→anchor) and leaf fingerprint/entity binding; failure returns specific reason.

The implementation MUST use a well-maintained X.509 library for parsing and cryptographic verification; do not hand-roll ASN.1/crypto.

## 4. Algorithm and cryptography policy

- **Signature algorithms (accepted):** ECDSA with P-256/P-384 (SHA-256/384), Ed25519/Ed448, RSA-PSS with SHA-256/384/512 (≥2048-bit). Reject RSA PKCS#1 v1.5 signatures for new validations where configurable; reject SHA-1 and MD5.
- **Key sizes:** RSA ≥ 2048, EC on approved curves above. Weak keys => `weak_cryptography`.
- Policy is ecosystem-configurable in `trust_ecosystems` (or linked policy) with secure defaults; tightening is non-breaking, loosening requires explicit governance action and audit.

## 5. Revocation

- **Registry revocation:** `POST …/certificates/{id}/revoke` sets `status=revoked`, `revoked_at`, `revocation_reason` (RFC 5280 reason codes mapped: unspecified, keyCompromise, cACompromise, affiliationChanged, superseded, cessationOfOperation, certificateHold). Terminal except `certificateHold` may be lifted per policy (explicit, audited).
- **External revocation:** CRL/OCSP checked at validation time only if configured; registry revocation always takes precedence.
- Validators MUST treat revoked certs in the presented chain as path-invalid.

## 6. Endpoint contracts

- `POST /api/v1/ecosystems/{ecosystemId}/entities/{entityId}/certificates` — register certificate (PEM or base64 DER body, `artifactType`, `purpose`, `credentialTypes?`, `isTrustAnchor?` with governance permission). Normalizes to DER, fingerprints, parses, classifies, enforces uniqueness, stores. `201` + ETag.
- `GET …/entities/{entityId}/certificates` — list/filter by `status`, `artifactType`, `certRole`, `at`.
- `GET …/certificates/{certificateId}` — detail including metadata and effective status (no raw private material; DER/PEM downloadable only if explicitly requested and authorized).
- `PATCH …/certificates/{certificateId}` — mutable: `status` (active↔suspended/inactive), `credentialTypes`, `purpose`; `If-Match` required. Immutable: fingerprint, DER, parsed identity fields.
- `POST …/certificates/{certificateId}/revoke` — terminal revoke with reason.
- `POST /api/v1/ecosystems/{ecosystemId}/certificates/validate` — request `{ "chain": ["<pem-or-b64>", ...], "action"?: "issue"|"verify"|..., "resource"?: "...", "at"?: "..." }`; performs RFC 5280 path validation (§3) in-ecosystem, resolves/binds leaf to entity, then evaluates PARC authorization if `action` supplied. Response `200`: `{ "valid": true|false, "reason": "...", "leafFingerprintSha256": "…", "pathFingerprints": ["…"], "canonicalEntityId": "…", "authorized": true|false, "evaluatedAt": "…" }`. Deny reasons include: `invalid_certificate`, `untrusted_anchor`, `path_build_failed`, `signature_invalid`, `expired`, `not_yet_valid`, `revoked`, `constraint_violation`, `key_usage_mismatch`, `weak_cryptography`, `revocation_unknown`, plus authorization reasons.

Errors: RFC 9457; `413` for oversize chain/cert; `429` rate limited (CPU-sensitive).

## 7. Test vectors and acceptance criteria (TR-017 … TR-023)

Vectors (minimum set, CT-3):
- Valid: leaf → intermediate → designated root anchor; each artifact type/purpose path; authorization granted.
- Denials: unknown anchor, broken chain/signature, expired/not-yet-valid (leaf and intermediate), revoked (registry), `cA=false` intermediate, pathLenConstraint exceeded, keyUsage/EKU mismatch, weak algorithm/key, duplicate/oversize input.
- Normalization: same cert as PEM/base64/whitespace variants → same fingerprint; different DER → different.
- Uniqueness: managed duplicate rejected; per-source duplicate allowed per rules.

Acceptance:
- [ ] DER normalization + SHA-256 identity enforced (TR-017); registration/list/revoke APIs per §6 (TR-018).
- [ ] RFC 5280 path validation implemented and fail-closed (TR-019); policy/revocation hooks per §4–§5 (TR-020).
- [ ] Validate endpoint integrates path result with PARC evaluation (TR-021); legacy endpoints deprecated/aligned (TR-023).
- [ ] CT-3 conformance vectors and negative cases pass in CI (TR-022); no cross-ecosystem anchor use.
