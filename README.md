# Trust Service

A service for managing trusted entities, DIDs, and X509 certificates in the OID4VC ecosystem.

[Features](#features) | [Setup](#setup) | [API Docs](#api-documentation) | [Dev Setup](DEV-README.md)

## Features

- **Drizzle ORM** for database management with LibSQL/SQLite
- **Swagger/OpenAPI** documentation at `/docs`
- **CRUD APIs** for:
  - Trusted Entities (issuers, verifiers, holders, endorsers)
  - DIDs (Decentralized Identifiers)
  - X509 Certificates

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

## CI/CD

Pipeline overview: GitHub Actions tests and builds the image, Jenkins deploys it to ECS.

```
push/PR ──> GitHub Actions CI ──> (main/develop/tags) push image to GHCR ──> Jenkins deploys to ECS
```

| Branch / ref | Image tags in `ghcr.io/sovio-id/trust-service` | Deployed to |
|---|---|---|
| `develop` | `develop`, `sha-<short>` | staging (automatic) |
| `main` | `main`, `latest`, `sha-<short>` | production (manual approval in Jenkins) |
| tag `vX.Y.Z` | `X.Y.Z`, `X.Y`, `sha-<short>` | not deployed |

### GitHub Actions (`.github/workflows`)

- `ci.yml` runs on pull requests and pushes to `main`/`develop`: biome lint, `bun test`, typecheck and build, a migration check against Postgres 16, and a Docker build.
- `cd.yml` runs CI, then builds and pushes the image to GHCR using the built-in `GITHUB_TOKEN`. It has no AWS access.
- The migration check needs stand-in CREDEBL platform tables (the `user_org_ecosystem_details` view reads them), created from `.github/ci/platform-stub.sql`. Update that file if the view in `packages/db/src/migrate.ts` starts using more platform columns.

### Jenkins deploy (`Jenkinsfile`, ci.sovio.id)

The Jenkinsfile deploys the `sha-<short>` image to ECS:

1. Waits (up to about 15 minutes) for the image to appear in GHCR, since GitHub Actions builds it in parallel.
2. Production only: waits for manual approval.
3. Copies the current ECS task definition, points the container at the new image, registers a new revision, updates the service, and waits for it to stabilise (`aws ecs wait services-stable`).

The server runs database migrations on startup, so there is no separate migration step. A deploy applies them when the new tasks start.

**Jenkins setup (one-time)**

- Multibranch pipeline for `sovio-id/trust-service`, triggered by the GitHub webhook. Only `develop` and `main` deploy.
- Agent with aws cli v2, `jq` and `curl`, and AWS permissions for `ecs:DescribeTaskDefinition`, `ecs:RegisterTaskDefinition`, `ecs:UpdateService`, `ecs:DescribeServices` and `iam:PassRole` for the task and execution roles.
- Credential `ghcr-read`: username/password, a GitHub user plus a PAT with `read:packages`. Used only to check that the image exists.
- Environment variables (Manage Jenkins > System > Global properties, or folder-level), for each of `STAGING` and `PRODUCTION`:

| Variable | Meaning |
|---|---|
| `TRUST_<ENV>_AWS_REGION` | AWS region of the cluster |
| `TRUST_<ENV>_ECS_CLUSTER` | ECS cluster name |
| `TRUST_<ENV>_ECS_SERVICE` | ECS service name |
| `TRUST_<ENV>_ECS_TASK_FAMILY` | Task definition family to clone and update |
| `TRUST_<ENV>_ECS_CONTAINER` | Container in the task definition that runs this image |

  For example `TRUST_STAGING_ECS_CLUSTER`. The pipeline fails at the first stage and names any variable that is missing.

**ECS requirements**

- The repo is private, so the task definition needs `repositoryCredentials` (a Secrets Manager secret holding a GHCR token with `read:packages`) for ECS to pull the image.
- Enable the ECS deployment circuit breaker on the service so failed deployments roll back automatically.
- The container needs the app's environment variables (see `apps/server/.env.example`: `DATABASE_URL`, `CORS_ORIGIN`, `KEYCLOAK_URL`, `KEYCLOAK_REALM`, `TRUST_SERVICE_CLIENT_ID`) via the task definition or secrets.

**Redeploy or roll back:** run the Jenkins job for the branch with `IMAGE_TAG` set to an earlier `sha-<short>` tag.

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
