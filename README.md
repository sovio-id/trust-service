# Trust Service

A service for managing trusted entities, DIDs, and X509 certificates in the OID4VC ecosystem.

[Features](#features) | [Setup](#setup) | [API Docs](#api-documentation) | [Dev Setup](DEV-README.md)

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
