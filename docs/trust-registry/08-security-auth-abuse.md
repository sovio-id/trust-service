# 08 — Security, Authentication, and Abuse Controls

| Field | Value |
|---|---|
| Status | Draft |
| Depends on | `00`, `02`, `06` |
| Standards | RFC 8725 (JWT BCP), RFC 9700 (OAuth 2.0 Security BCP), RFC 9457 (Problem Details), RFC 8594/9745 (Deprecation/Sunset) |
| Work items | TR-044 … TR-049 |

## 1. Token validation hardening (TR-044)

Current issues: issuer and RS256 checked, but no audience validation and broad trust in bearer tokens. Target:

- **Signature/alg:** accept only explicitly configured asymmetric algorithms (e.g. RS256/RS384/RS512, ES256 as applicable); reject `alg:none` and algorithm confusion. Pin expected alg(s) per issuer/client.
- **Claims:** require and validate `iss` (exact configured issuer), `aud` (this service / configured audience), `exp`, `nbf` (with small clock skew, e.g. ≤60s), `iat`. Reject missing/invalid.
- **Subject/azp:** bind authorization to `sub` and, for clients, `azp`/`client_id` as applicable; log actor identity in audit.
- **Key source:** JWKS fetched over TLS from trusted issuer metadata; cache with rotation; reject unknown `kid` per policy.
- **Token classes:** distinguish user tokens, service/client tokens, and (optional) anonymous/public access: map to roles/scopes. Admin/lead operations require explicit privileged scope/role; member read-only separated.
- **No secrets in tokens logged.** Reject oversized tokens; enforce TLS-only transport.

## 2. Authorization and tenant isolation (TR-045)

- **Ecosystem scope:** `ecosystemId` in path is the authorization target; caller MUST be a member/lead of that ecosystem (derived from token claims/membership). A caller MUST NOT access or mutate another ecosystem by guessing IDs (404/403 as appropriate without leaking existence in sensitive contexts).
- **Remove query-param scoping for writes:** legacy `?ecosystemId=` accepted only for backward-compat reads during migration and validated against token scope; v1 uses path `{ecosystemId}` exclusively.
- **Object-level checks:** entity/DID/cert/authorization IDs must belong to the path ecosystem; mismatches fail closed.
- **Least privilege:** lead for mutations and management (sources, keys, publish, revoke), member for reads/evaluation (subject to policy), public only where `public_read`/TRQP policy allows.

## 3. Rate limiting and abuse controls (TR-046)

Replace in-memory limiter with shared Redis-backed limits (consistent across instances):

| Surface | Suggested default | Notes |
|---|---|---|
| Authenticated read/evaluate | 300 req/min per subject+ecosystem | burst allowed |
| Authenticated write/admin | 60 req/min per subject+ecosystem | stricter |
| Public TRQP (if enabled) | 60 req/min per IP + 600/min per authority | anti-enumeration |
| Validation endpoints (CPU heavier: X.509 path) | 30 req/min per subject | protect CPU |

- Return `429` with `Retry-After` and RFC 9457 problem body.
- Additional controls: request body size (1 MiB), cert/chain size/count limits (spec 03), pagination caps (spec 00), timeouts on external fetch/resolution, concurrency limits for expensive operations.
- Brute-force/enumeration detection: alert on repeated denials/not-found patterns per source.

## 4. Error model — RFC 9457 (TR-047)

All non-2xx (and structured denials where applicable) use `application/problem+json`:

```json
{
  "type": "https://trust.example/problems/authorization/not-found",
  "title": "Entity not found",
  "status": 404,
  "detail": "No entity matches the provided identifier in this ecosystem.",
  "instance": "/api/v1/ecosystems/8daf…/authorizations/evaluate",
  "code": "entity_not_found",
  "requestId": "c9e1…"
}
```

- Stable `code` for machine handling; `type` URIs documented. Do not leak internals (stack traces, SQL, raw upstream errors) in `detail`.
- TRQP decision responses remain `200` with decision payload (spec 06); structural errors use problem details.
- Deprecation: legacy endpoints emit `Deprecation` and `Sunset` headers (RFC 9745/8594) and, where removed, `410` with problem detail and successor link.

## 5. Transport, headers, and input (TR-048)

- HTTPS required in production; HSTS enabled at edge. No sensitive data in URLs where avoidable (prefer POST for evaluation with identifiers as today).
- CORS: restrictive allowlist (no wildcard with credentials); preflight limited.
- Security headers: `X-Content-Type-Options: nosniff`, `Cache-Control: no-store` for sensitive/authenticated responses (except explicitly cacheable public artifacts like JWKS/trust-list with ETag/digest), `Referrer-Policy`, `Content-Security-Policy` as applicable.
- Input validation: strict schemas (lengths, formats, enums), reject unknown critical fields where safe, canonicalize encodings, cap array/object sizes.

## 6. Key management and secrets (TR-049)

- Signing keys: KMS/HSM-backed (`private_key_ref` only in DB). Access audited; rotation per spec 05.
- Source verification material and any credentials: stored encrypted at rest, least-privilege access, rotated; never returned in API responses.
- JWT/issuer config and Redis credentials via secret management; support rotation without downtime where possible.

## 7. Acceptance criteria (TR-044 … TR-049)

- [ ] JWT validation enforces iss/aud/exp/nbf/alg/kid per policy; negative tests for alg confusion, wrong aud/iss, expired.
- [ ] Tenant isolation enforced on all v1/TRQP-protected paths; cross-ecosystem access tests fail.
- [ ] Redis rate limits applied per surface with 429/Retry-After; in-memory limiter removed from production path.
- [ ] RFC 9457 problem details for errors; no sensitive leakage; deprecation headers on legacy routes.
- [ ] Security headers/CORS/input limits in place; TLS-only assumptions documented.
- [ ] Key/secret handling conforms to §6; no private material in DB/logs/responses.
