# Trust Service

A service for managing trusted entities, DIDs, and X509 certificates in the OID4VC ecosystem.

[Features](#features) | [Setup](#setup) | [API Docs](#api-documentation) | [Trust Registry v0.2](#cdpi-poc-trust-registry-v02) | [Dev Setup](DEV-README.md)

## Trust Registry Design (Gap-Closure)

Standards-aligned trust registry evolution (PARC authorization model, X.509/DID trust binding, signed trust lists, TRQP v2.0, federation), with detailed migrations, endpoint contracts, and a trackable work-item map (`TR-001`…`TR-058`):

- **[docs/trust-registry/README.md](docs/trust-registry/README.md)** — index, scope, normative references (ToIP/ETSI/IETF/W3C/ISO), conformance targets, and phase plan.
- [00 Architecture](docs/trust-registry/00-architecture.md) · [01 Data model & migrations](docs/trust-registry/01-data-model-and-migrations.md) · [02 Authorization (PARC)](docs/trust-registry/02-authorization-model.md) · [03 X.509 anchors](docs/trust-registry/03-x509-trust-anchors.md) · [04 DID binding](docs/trust-registry/04-did-trust-binding.md) · [05 Trust-list publication](docs/trust-registry/05-trust-list-publication.md) · [06 TRQP binding](docs/trust-registry/06-trqp-binding.md) · [07 Federation & LoTE](docs/trust-registry/07-federation-and-lote.md) · [08 Security/auth/abuse](docs/trust-registry/08-security-auth-abuse.md) · [09 Audit/lifecycle/testing](docs/trust-registry/09-audit-lifecycle-testing.md) · [10 Issue map](docs/trust-registry/10-issue-map.md)

## Features

- **Drizzle ORM** for database management with LibSQL/SQLite
- **Swagger/OpenAPI** documentation at `/docs`
- **CRUD APIs** for:
  - Trusted Entities (issuers, verifiers, holders, endorsers)
  - DIDs (Decentralized Identifiers)
  - X509 Certificates
- **CDPI PoC trust registry v0.2** (public, signed decision API under `/v1/*`, JWKS, health, seeded fixtures, role-scoped admin API and append-only audit)

## Database Schema

### Trusted Entities
- `id` (UUID, Primary Key)
- `name` (VARCHAR)
- `roles` (Array of: issuer, verifier, holder, endorser)
- `code` (VARCHAR, Unique)
- `service_endpoint` (VARCHAR)
- `status` (active, inactive, revoked)
- `created_at`, `updated_at` (TIMESTAMP)

### DIDs
- `id` (UUID, Primary Key)
- `did` (VARCHAR, Unique)
- `status` (active, inactive)
- `entity_id` (UUID, Foreign Key → trusted_entities)
- `created_at`, `updated_at` (TIMESTAMP)

### X509 Certificates
- `id` (UUID, Primary Key)
- `certificate_data` (TEXT)
- `expires_at` (TIMESTAMP)
- `status` (active, inactive)
- `entity_id` (UUID, Foreign Key → trusted_entities)
- `created_at`, `updated_at` (TIMESTAMP)

## Setup

1. Install dependencies:
   ```bash
   bun install
   ```

2. Set up environment variables:
   ```bash
   cp .env.example .env
   ```

3. Generate and push database schema:
   ```bash
   bun run db:generate
   bun run db:push
   ```

4. Start the development server:
   ```bash
   bun run dev:server
   ```

## API Documentation

Once the server is running, visit:
- **Swagger UI**: http://localhost:3000/docs
- **OpenAPI JSON**: http://localhost:3000/openapi.json

## API Endpoints

### Trusted Entities
- `POST /api/trusted-entities` - Create a new trusted entity
- `GET /api/trusted-entities` - Get all trusted entities
- `GET /api/trusted-entities/:id` - Get a trusted entity by ID
- `PUT /api/trusted-entities/:id` - Update a trusted entity
- `DELETE /api/trusted-entities/:id` - Delete a trusted entity

### DIDs
- `POST /api/dids` - Create a new DID
- `GET /api/dids` - Get all DIDs
- `GET /api/dids/:id` - Get a DID by ID
- `PUT /api/dids/:id` - Update a DID
- `DELETE /api/dids/:id` - Delete a DID

### X509 Certificates
- `POST /api/x509-certificates` - Create a new certificate
- `GET /api/x509-certificates` - Get all certificates
- `GET /api/x509-certificates/:id` - Get a certificate by ID
- `PUT /api/x509-certificates/:id` - Update a certificate
- `DELETE /api/x509-certificates/:id` - Delete a certificate

## Airport Verification Flow Diagram
<img width="3027" height="1796" alt="DY-Airport-Verification-Flow-2025-11-13-1939" src="https://github.com/user-attachments/assets/2ff25424-545e-48a6-a710-2415d5b780ff" />

---

# CDPI PoC Trust Registry v0.2

This section covers the CDPI A.2 PoC-facing contract agreed in [`sovio-id/vericred#2`](https://github.com/sovio-id/vericred/issues/2) and tracked under the [end-to-end PoC epic #23](https://github.com/sovio-id/vericred/issues/23).

The **v0.2 contract is the external PoC API**. The TRQP v2.0 / signed trust-list snapshot design in [`docs/trust-registry/`](docs/trust-registry/README.md) is the post-PoC target and is **not** implemented here. The two share the same decision vocabulary and will share an evaluator later.

## Contract summary

| Item | Value |
|---|---|
| Query API | `GET /v1/authorizations` |
| Signed answer | ES256 compact JWS; `Accept: application/jwt` returns the JWS only |
| Signing key | OpenBao Transit, P-256 (`ECC_NIST_P256`-equivalent), non-exportable |
| JWKS | `/.well-known/jwks.json` (also `/v1/jwks.json`) |
| Decisions | `AUTHORIZED`, `NOT_FOUND`, `SUSPENDED`, `REVOKED`, `NOT_YET_VALID`, `EXPIRED`, `ECOSYSTEM_UNKNOWN` |
| HTTP semantics | Negative decisions are still **HTTP 200**; only malformed queries are `400` |
| Validity | `exp = iat + 300` |
| Port / health | `3000`, `GET /health/live`, `GET /health/ready` |

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | — | PostgreSQL connection string (required) |
| `PORT` | `3000` | HTTP port |
| `REGISTRY_ENVIRONMENT` | — | `dev` / `poc` / `prod`, injected by infra |
| `REGISTRY_ISSUER` | `trust-registry` | `iss` claim in signed answers |
| `REGISTRY_SEED_FILE` | `./seed/dev.json` | Fixture file (JSON; a subset of YAML) |
| `REGISTRY_SEED_RESET` | `false` | `true` truncates only `registry_*` tables before seeding |
| `RATE_LIMIT_PER_MINUTE` | `300` | Public query rate limit per client IP |
| `RATE_LIMIT_ALLOWLIST` | — | Comma-separated client IPs skipped by the rate limiter |
| `OPENBAO_ADDR` | — | OpenBao address, e.g. `https://openbao.internal:8200` |
| `OPENBAO_TOKEN` | — | Token with `create` on `transit/sign/trust-registry` and `read` on `transit/keys/trust-registry` |
| `OPENBAO_TRANSIT_MOUNT` | `transit` | Transit secrets mount |
| `OPENBAO_SIGNING_KEY` | `trust-registry` | Transit key name |
| `REGISTRY_REQUIRE_MFA` | `false` | `true` enforces MFA (`amr`) on all `/v1/admin/*` routes |
| `REGISTRY_ECOSYSTEM_CLAIM` | `registry_ecosystems` | JWT claim listing slugs an `ecosystem_authority` may write |
| `KEYCLOAK_URL`, `KEYCLOAK_REALM` | — | Required for `/v1/admin/*` (OIDC JWT validation) |
| `CORS_ORIGIN` | `*` | CORS origin |
| `MIGRATIONS_FOLDER` | `packages/db/migrations` | Override migration directory for bundled deployments |
| `TRUST_SERVICE_SKIP_VIEWS` | `false` | `true` skips the platform-dependent `user_org_ecosystem_details` view (standalone/local stacks) |
| `OPENBAO_TOKEN_FILE` | — | Docker entrypoint reads the token from this file into `OPENBAO_TOKEN` |

> Without `OPENBAO_ADDR`/`OPENBAO_TOKEN` the service starts with an **ephemeral local P-256 key**, logs a warning, and publishes that key in JWKS. This is development-only: signatures do not survive a restart. Production and PoC deployments must configure OpenBao.

## Local Docker stack

A ready-to-run local stack (PostgreSQL + OpenBao Transit + the registry) is defined in `Dockerfile` and `docker-compose.yml`:

```bash
# Build and start everything.
docker compose up -d --build

# Readiness and public keys.
curl -s http://localhost:3000/health/ready
curl -s http://localhost:3000/.well-known/jwks.json

# A signed decision.
curl -s "http://localhost:3000/v1/authorizations?ecosystem=edu&identifier_type=did&identifier=did%3Aweb%3Aissuer-a.example.edu&action=issue&format=dc%2Bsd-jwt&credential_type=DiplomaCredential"

# Logs / shutdown.
docker compose logs -f trust-registry
docker compose down          # keep data
docker compose down -v       # also reset Postgres and OpenBao
```

Host ports are configurable so the stack can coexist with local services:

```bash
POSTGRES_PORT=5436 OPENBAO_PORT=8211 TRUST_REGISTRY_PORT=3011 docker compose up -d
```

| Variable | Default host port | Service |
|---|---|---|
| `TRUST_REGISTRY_PORT` | `3000` | Registry HTTP API |
| `OPENBAO_PORT` | `8200` | OpenBao UI/API |
| `POSTGRES_PORT` | `5432` | PostgreSQL |

Notes:

- The image is a multi-stage build: dependencies and the server are bundled in a build stage, and the runtime stage runs as a non-root user with a HEALTHCHECK.
- On start, `openbao-init` initializes/unseals OpenBao, enables Transit, creates the P-256 `trust-registry` key, and publishes a narrowly scoped token to a shared volume. **This is a single-node dev instance with one unseal share — do not use it in production.**
- Fixtures from [`apps/server/seed/dev.json`](apps/server/seed/dev.json) are applied after migrations on every start. `REGISTRY_SEED_RESET=true` (set in compose) truncates only the `registry_*` tables first; set it to `false` if you want admin writes to survive restarts.
- To reseed without resetting, run the one-shot tools service: `docker compose --profile tools run --rm seed`.
- Standalone Postgres has none of the shared platform identity tables, so the legacy `user_org_ecosystem_details` view is skipped via `TRUST_SERVICE_SKIP_VIEWS=true`; the v0.2 registry API does not depend on it.

## OpenBao Transit setup

Run once per environment against the OpenBao cluster used by the PoC:

```bash
export OPENBAO_ADDR=https://openbao.internal:8200
export VAULT_TOKEN=<root-or-admin-token>

# 1. Enable Transit (skip if already enabled).
openbao secrets enable -path=transit transit

# 2. Create the dedicated registry signing key (P-256 / ES256).
openbao write transit/keys/trust-registry \
  type=ecdsa-p256 \
  exportable=false \
  description="CDPI PoC trust-registry v0.2 response signing key"

# 3. Create a policy scoped to signing + public-key read.
cat > /tmp/trust-registry-policy.hcl <<'EOF'
path "transit/sign/trust-registry" {
  capabilities = ["create", "update"]
}
path "transit/keys/trust-registry" {
  capabilities = ["read"]
}
path "sys/health" {
  capabilities = ["read"]
}
EOF
openbao policy write trust-registry /tmp/trust-registry-policy.hcl

# 4. Issue a token for the service and set OPENBAO_TOKEN in the deployment.
openbao token create -policy=trust-registry -period=24h -display-name=trust-registry
```

The service reads the current public key from `transit/keys/trust-registry` at startup, derives a stable `kid` of `<key>-v<version>`, and publishes it in JWKS. Rotating the Transit key creates a new version; previously published keys remain in JWKS for the overlap window so existing verifiers can still validate older answers.

OpenBao returns an ECDSA signature as `vault:vN:<base64 DER>`; the service strips the prefix, base64-decodes it, and converts the DER `SEQUENCE{r,s}` into the 64-byte P1363 `r‖s` format required by compact JWS. `apps/server/src/registry/jws.ts` implements this conversion and is covered by tests.

> **Infra note:** `sovio-id/cdpi-poc-infra` currently provisions an AWS KMS `ECC_NIST_P256` registry key and injects `REGISTRY_SIGNING_KEY_ARN`. For this PoC the OpenBao config above is authoritative; update `stack/services.tf` to pass `OPENBAO_ADDR`/`OPENBAO_TOKEN` (via the existing secret mechanism) instead of `REGISTRY_SIGNING_KEY_ARN`.

## Roles and MFA policy

The admin API requires a Keycloak-issued Bearer token (`RS256`, verified against `KEYCLOAK_URL/realms/KEYCLOAK_REALM`). Three registry roles are recognised in addition to the legacy `platform_admin`/`admin` roles:

| Role | Write scope | Read scope |
|---|---|---|
| `operator` | Any ecosystem; create/activate/suspend/revoke | All ecosystems + full audit log |
| `ecosystem_authority` | Only slugs listed in the `registry_ecosystems` JWT claim | Own slugs + their audit events |
| `auditor` | None | All ecosystems + full audit log and chain verification |

### Keycloak realm setup (one-off)

```bash
# Client roles (assign to a dedicated "trust-registry-admin" client).
for role in operator ecosystem_authority auditor; do
  kcadm.sh create roles -r sovio -s name="$role"
done

# Example: scope an ecosystem_authority to the "edu" ecosystem.
kcadm.sh add-roles -r sovio \
  --uusername registry-operator --cclientid trust-registry-admin \
  --rolename operator
```

For `ecosystem_authority`, add a **client-level mapper** named `registry_ecosystems` that emits a JSON array of allowed slugs into the token:

```json
{ "edu", "health" }
```

### MFA policy (recommended, enforced with `REGISTRY_REQUIRE_MFA=true`)

1. In Keycloak, enable **Authentication → Policies → Required Action → Configure OTP**.
2. Add an **OTP Form** execution to the browser flow and set it to `REQUIRED`.
3. Bind that flow to the `trust-registry-admin` client via a **Authentication Flow Binding Override** for *Browser flow*.
4. Add a hardcoded attribute mapper `amr` with value `otp` (Keycloak populates `amr` automatically when MFA succeeds; add the mapper only for clients that do not).
5. Set `REGISTRY_REQUIRE_MFA=true` in the service deployment. Admin routes then reject tokens without `amr` containing `mfa`/`otp`/`totp`/`webauthn`/`sms`/`email`.

## Seed and reset fixtures

Fixtures follow v0.2 §11: ecosystems `edu` and `health`, Issuers A–F, Verifier V1, and rows for every decision code.

```bash
# Seed (idempotent upserts).
bun run registry:seed

# Reset only the registry_* tables, then reseed.
REGISTRY_SEED_RESET=true bun run registry:seed

# Custom fixture file.
REGISTRY_SEED_FILE=/app/seed/poc.json bun run registry:seed
```

The reset operation truncates **only** `registry_ecosystems`, `registry_entities`, `registry_identifiers`, `registry_entries` and `registry_audit_log`. The legacy `trusted_entities`, `dids` and `x509_certificates` tables and all existing develop data are never touched by the migration or the seed.

Notes for reproducing decisions (see `apps/server/seed/dev.json`):

- `AUTHORIZED` — `did:web:issuer-a.example.edu`
- `SUSPENDED` — `did:web:issuer-b.example.edu`
- `REVOKED` — `did:web:issuer-c.example.edu`
- `EXPIRED` — `did:web:issuer-d.example.edu` (`validTo = 2024-01-01T00:00:00Z`)
- `NOT_YET_VALID` — `did:web:issuer-e.example.edu` (`validFrom = 2099-01-01T00:00:00Z`)
- `NOT_FOUND` — any unseeded identifier, e.g. `did:web:unknown.example.edu`
- `ECOSYSTEM_UNKNOWN` — `ecosystem=unknown`
- X.509 subject-constrained anchor — Issuer F (`mso_mdoc`), query with `subject.C=US&subject.O=Example+University&subject.OU=Registrar&subject.CN=issuer.example.edu`

## Public API examples

```bash
# 1. Signed decision (JSON envelope with the compact JWS in `.jws`).
curl -sG 'http://localhost:3000/v1/authorizations' \
  --data-urlencode 'ecosystem=edu' \
  --data-urlencode 'identifier_type=did' \
  --data-urlencode 'identifier=did:web:issuer-a.example.edu' \
  --data-urlencode 'action=issue' \
  --data-urlencode 'format=dc+sd-jwt' \
  --data-urlencode 'credential_type=DiplomaCredential'

# 2. Compact JWS only.
curl -sG -H 'Accept: application/jwt' 'http://localhost:3000/v1/authorizations' \
  --data-urlencode 'ecosystem=edu' \
  --data-urlencode 'identifier_type=did' \
  --data-urlencode 'identifier=did:web:issuer-b.example.edu' \
  --data-urlencode 'action=issue' \
  --data-urlencode 'format=dc+sd-jwt' \
  --data-urlencode 'credential_type=DiplomaCredential'

# 3. Evaluate at a specific point in time (here Issuer D is expired).
curl -sG 'http://localhost:3000/v1/authorizations' \
  --data-urlencode 'ecosystem=edu' \
  --data-urlencode 'identifier_type=did' \
  --data-urlencode 'identifier=did:web:issuer-d.example.edu' \
  --data-urlencode 'action=issue' \
  --data-urlencode 'format=dc+sd-jwt' \
  --data-urlencode 'credential_type=DiplomaCredential' \
  --data-urlencode 'at=2026-11-17T00:00:00Z'

# 4. Discover public keys.
curl -s http://localhost:3000/.well-known/jwks.json
```

A JSON response looks like:

```json
{
  "query": { "ecosystem": "edu", "identifier_type": "did", "identifier": "did:web:issuer-a.example.edu", "action": "issue", "format": "dc+sd-jwt", "credential_type": "DiplomaCredential", "at": "2026-11-17T..." },
  "result": {
    "authorized": true,
    "decision": "AUTHORIZED",
    "entry_id": "...",
    "entry_version": 1,
    "entity": { "id": "...", "kind": "issuer", "name": "Issuer A" },
    "valid_from": "2020-01-01T00:00:00.000Z",
    "valid_to": null
  },
  "iat": 1763347200,
  "exp": 1763347500,
  "jws": "eyJhbGciOiJFUzI1NiIsImtpZCI6InRydXN0LXJlZ2lzdHJ5LXYxIiwidHlwIjoiSldUIn0..."
}
```

Verifiers must verify `jws` against a key from `/.well-known/jwks.json` matched by `kid`, check `alg = ES256`, `exp > now` and `iat <= now`, and compare the signed `result` with the unsigned envelope. **Fail closed** on any verification error or when the registry is unreachable.

Other public read endpoints:

- `GET /v1/ecosystems`
- `GET /v1/ecosystems/{slug}/issuers`
- `GET /v1/entries?ecosystem=edu&status=active`

## Admin API examples

All routes require `Authorization: Bearer <Keycloak JWT>`; when `REGISTRY_REQUIRE_MFA=true` the token must also carry an MFA `amr`.

```bash
TOKEN=<keycloak-jwt>

curl -X POST http://localhost:3000/v1/admin/ecosystems -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"slug":"edu","name":"Education ecosystem"}'

curl -X POST http://localhost:3000/v1/admin/entities -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"ecosystemSlug":"edu","kind":"issuer","name":"Issuer A"}'

curl -X PATCH http://localhost:3000/v1/admin/entries/<uuid>/status -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"status":"suspended","reason":"PoC negative case"}'

# Auditor-only.
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:3000/v1/admin/audit
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:3000/v1/admin/audit/verify
```

Every admin write appends a hash-chained event to `registry_audit_log` with actor subject, role, ecosystem, before/after state, `prev_hash` and `hash`. `GET /v1/admin/audit/verify` recomputes the chain and returns `{ ok, checked, brokenAt? }`.

## Health endpoints

- `GET /health/live` — process-only liveness (`200 { "status": "ok", ... }`)
- `GET /health/ready` — checks PostgreSQL and the signing backend; returns `503` with per-check status when either is unavailable, and reports the active signer backend (`openbao` or `local-dev`).

Both are unauthenticated and intended for container/ALB health checks. The PoC infra contract uses `/health/ready` on port `3000`.

## Deployment notes

- Image: `oven/bun:1.3.3-alpine`, `EXPOSE 3000`, entrypoint `bun run src/index.ts`. Tag/promote the image as **`trust-registry`** to match `cdpi-poc-infra/stack/services.tf`.
- Migrations run at startup and are additive (`0003_trust_registry_v02.sql`). No legacy tables are dropped or altered.
- `runMigrations()` uses `trust_service.trust_service_migrations` as the migration table, so the existing migration history on `develop` is preserved.

## Tests and checks

```bash
bun run check-types   # TypeScript across all workspaces
bun run build         # tsdown server build + Next.js web build
bun test              # decision logic + ES256 signing/JWS conversion tests (9 tests)
```

