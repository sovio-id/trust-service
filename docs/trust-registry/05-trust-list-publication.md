# 05 — Trust List Publication

| Field | Value |
|---|---|
| Status | Draft |
| Depends on | `00`, `01`, `02`, `03`, `04` |
| Standards | RFC 7515 (JWS), RFC 7517 (JWK), RFC 8785 (JCS), RFC 9530 (Content-Digest), ETSI TS 119 602, ETSI TS 119 182-1 (JAdES profile) |
| Work items | TR-028 … TR-033 |
| Conformance | CT-2 |

## 1. Purpose

Publish verifiable, versioned snapshots of an ecosystem's trust state so consumers can validate offline and detect tampering or staleness. Snapshots are deterministic, digested, and signed.

## 2. Snapshot payload (logical schema)

Content type: `application/trust-list+json` (canonical). Payload before signing/canonicalization:

```json
{
  "type": "TrustList",
  "specVersion": "1.0",
  "ecosystemId": "8daf…",
  "authorityId": "https://trust.example/ecosystems/8daf…",
  "version": 42,
  "serialNumber": "20261116-000042",
  "issuedAt": "2026-11-16T10:00:00Z",
  "nextUpdate": "2026-11-17T10:00:00Z",
  "status": "published",
  "entities": [
    {
      "entityId": "https://trust.example/ecosystems/8daf…/entities/5a2c…",
      "status": "active",
      "authorizations": [
        { "action": "issue", "resource": "urn:eudi:pid:1", "match": "exact",
          "validFrom": "2026-01-01T00:00:00Z", "validTo": "2027-01-01T00:00:00Z" }
      ],
      "dids": [{ "did": "did:web:issuer.example", "artifactType": "issuer", "status": "active" }],
      "certificates": [{ "fingerprintSha256": "base64url…", "artifactType": "issuer",
        "certRole": "signing", "status": "active", "notAfter": "2027-01-01T00:00:00Z" }]
    }
  ]
}
```

Rules:
- Include only material needed for verification (no secrets, no internal-only fields). `entities` ordered by `entityId` asc; nested arrays ordered deterministically (action,resource,match / did / fingerprint).
- `version` is a monotonically increasing integer per ecosystem; `serialNumber` unique per ecosystem.
- `nextUpdate` REQUIRED; consumers must treat list as stale after `nextUpdate` (+ grace per policy).

## 3. Canonicalization, digest, and signature

1. **Canonicalize:** serialize payload with JCS (RFC 8785) to UTF-8 bytes.
2. **Digest:** `payload_sha256 = SHA-256(JCS bytes)` stored as `bytea` and exposed as `Content-Digest: sha-256=:base64:`.
3. **Sign (JWS, RFC 7515):**
   - Protected header: `{ "alg": "ES256"|"EdDSA"|..., "kid": "<key id>", "typ": "trustlist+jws", "cty": "application/trust-list+json" }` (alg per key policy; RS256 allowed only for legacy interop).
   - Payload: JCS bytes (compact or full JWS; compact preferred for distribution).
   - Signing via KMS/HSM using `trust_signing_keys.private_key_ref`; private key material NEVER stored in DB or logs.
4. **Verify:** resolve `kid` via ecosystem JWKS, verify signature over JCS payload, recompute and compare digest.

## 4. JWKS and key management

- `GET /api/v1/ecosystems/{ecosystemId}/jwks.json` (public): returns active (and recently retired, for verification window) public keys as JWK Set (RFC 7517). `Cache-Control` set; keys carry `kid`, `alg`, `use:"sig"`.
- Key rotation: publish new active key, overlap period where both verify, retire old key (status `retired`, keep in JWKS until past `nextUpdate` of last list signed with it), then remove. Revoked keys removed and must invalidate trust in lists signed after revocation time per policy.
- `trust_signing_keys` stores only `public_jwk` and `private_key_ref`.

## 5. Publication workflow

1. **Build:** read consistent snapshot (repeatable read / advisory lock per ecosystem) of active/effective statements, entities, artifacts; assemble payload.
2. **Diff/decide:** if content hash unchanged from latest published and not forced, skip (no new version).
3. **Version:** allocate `version+1`, `serialNumber`, set `issuedAt/nextUpdate`.
4. **Sign:** JCS → digest → JWS; persist `trust_list_versions` row (`status=draft`→`published`).
5. **Supersede:** mark previous `published` as `superseded`, link `supersedes_id`.
6. **Expose:** update latest pointers/caches; emit audit event.

`POST /api/v1/ecosystems/{ecosystemId}/trust-list/publish` (lead/admin) triggers build; supports `Idempotency-Key`. Background scheduler MAY publish on interval/change.

## 6. Retrieval endpoints and HTTP semantics

- `GET /api/v1/ecosystems/{ecosystemId}/trust-list` → latest published (content negotiation: `application/trust-list+json` for payload, `application/jose` or `application/trustlist+jws` for signed JWS; default signed). Headers: `ETag` (version/hash), `Content-Digest`, `Last-Modified`, `Cache-Control`.
- `GET /api/v1/ecosystems/{ecosystemId}/trust-list/versions/{version}` → immutable specific version.
- Conditional GET: `If-None-Match` / `If-Modified-Since` → `304`.
- Withdrawn/superseded versions remain retrievable by explicit version with status indicated; latest never returns withdrawn.

## 7. ETSI TS 119 602 profile (LoTE-compatible)

To support federation and ETSI-aligned consumers, provide a profile mapping (produced on demand or as alternate representation):
- Map ecosystem → LoTE scheme/territory/operator metadata; entities → trusted entities; authorizations/certificates → trust services/services digital identities and status.
- Signature profile per ETSI TS 119 182-1 (JAdES) or ETSI EN 319 132-1 (XAdES) where XML/JSON-ETSI form is required. The JWS form above is the primary internal/canonical form; ETSI-profiled output is an interoperability projection (CT-2 core = JWS/JCS; LoTE profile completed in Phase 4, TR-040).
- Include scheme information URI, list issue date/time, next update, sequence/sequence-like versioning.

## 8. Acceptance criteria (TR-028 … TR-033)

- [ ] Deterministic JCS payload, stable ordering, SHA-256 digest matches content.
- [ ] JWS signed with KMS-backed key; verification via JWKS succeeds; tamper detected.
- [ ] Versioning monotonic; supersession recorded; unchanged content does not create spurious versions (unless forced).
- [ ] Endpoints serve latest/by-version with ETag, Content-Digest, conditional GET, correct content types.
- [ ] JWKS exposes active/overlapping keys; rotation procedure documented and testable.
- [ ] Snapshot contains only effective, in-scope statements and respects status/validity at `issuedAt` (or declared evaluation time).
- [ ] ETSI mapping profile specified (projection rules) for Phase 4 implementation.
