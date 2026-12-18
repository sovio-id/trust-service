# Trust Service

A service that keeps the list of trusted entities, DIDs and X.509 certificates for an ecosystem in the OID4VC world, and serves it to agents. A wallet or verifier agent fetches the trust list from it to decide whether it trusts the certificate or DID that signed a credential or a request.

The trust service is built and maintained by [AYANWORKS](https://www.ayanworks.com) as a companion to the [CREDEBL](https://github.com/credebl) platform, and is intended to be contributed to the CREDEBL project, an open source project hosted by [LF Decentralized Trust](https://www.lfdecentralizedtrust.org). Until then it is developed here under the same terms as CREDEBL: Apache License 2.0 and DCO sign-off.

[Quick start](#quick-start) | [Configuration](#configuration) | [How it works](#how-it-works) | [API](#api) | [Development](#development) | [Contributing](#contributing) | [License](#license)

## Features

- **Trusted entities** (issuers, verifiers, holders, endorsers), internal to a CREDEBL organisation or external, each with a unique code and a service endpoint for discovery.
- **X.509 certificates** per entity, with a public trust list (`GET /api/x509-certificates/trust-list`) of the active, unexpired certificates of active entities. Agents point `TRUST_LIST_URL` at it.
- **DIDs** per entity, with a public DID trust list (`GET /api/dids/trust-list`), a public check (`GET /api/dids/check`) and verification. DIDs follow the W3C DID Core syntax, percent-encoded characters included (`did:web:localhost%3A8443`).
- **Ecosystem roles**: only an ecosystem lead can change an ecosystem's trust data; members can read it.
- **OpenAPI** documentation at `/docs` and `/openapi.json`.

## How it works

The service is built to run next to the [CREDEBL platform](https://github.com/credebl/platform), which is also built and maintained by AYANWORKS. It depends on it in three ways:

- **Database:** it uses the platform's PostgreSQL database, in its own `trust_service` schema. At start-up it runs its migrations and creates a read-only view over the platform's tables (`user`, `organisation`, `ecosystem`, `ecosystem_orgs`, and related ones).
- **Authentication:** every call except the two public ones needs a Keycloak token from the platform's realm. The token's issuer must be exactly `<KEYCLOAK_URL>/realms/<KEYCLOAK_REALM>`, and the user needs the `platform_admin` or `admin` role.
- **Ecosystems:** the platform's ecosystem service creates ecosystems and puts an `ecosystem_access` claim (lead or member, per ecosystem) in the user's token. This service checks that claim; it does not create ecosystems itself.

## Quick start

The image is published to GitHub Container Registry on every version tag (`X.Y.Z` and `X.Y`), and `latest` follows `main`. It is built for `linux/amd64` and `linux/arm64`.

```bash
docker run -d --name trust-service -p 3000:3000 \
  -e DATABASE_URL=postgresql://<user>:<password>@<host>:5432/<platform database> \
  -e KEYCLOAK_URL=http://<keycloak host>:8080 \
  -e KEYCLOAK_REALM=credebl-platform \
  -e TRUST_SERVICE_CLIENT_ID=trust-service \
  -e CORS_ORIGIN='*' \
  ghcr.io/sovio-id/trust-service:<version>
```

Then open `http://localhost:3000/docs`. The trust list answers without a token: `curl http://localhost:3000/api/x509-certificates/trust-list` returns `[]` until a certificate is registered.

Use the same Docker network as Keycloak if the token issuer is a container host name (for example `http://keycloak:8080`), because the service fetches Keycloak's signing keys from that URL.

## Configuration

| Variable | Required | Meaning |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL URL of the CREDEBL platform database |
| `KEYCLOAK_URL` | yes | Keycloak base URL, no trailing slash and no `/realms/...`; must equal the host in the tokens' issuer |
| `KEYCLOAK_REALM` | yes | Realm used by the platform (`credebl-platform`) |
| `TRUST_SERVICE_CLIENT_ID` | yes | Keycloak client ID of this service; tokens of this client are treated as the trust service itself |
| `CORS_ORIGIN` | no | Allowed browser origin |
| `PORT` | no | Listen port, default `3000` (the next free port up to +10 is used if it is taken) |

An example is in [`apps/server/.env.example`](apps/server/.env.example).

## API

Full reference with request bodies: [`DEV-README.md`](DEV-README.md) and Swagger at `/docs`.

| Area | Endpoints (under `/api`) |
|---|---|
| Trusted entities | `POST/GET /trusted-entities`, `GET/PUT/DELETE /trusted-entities/{id}`, `GET /trusted-entities/code/{code}` |
| X.509 certificates | `POST/GET /x509-certificates`, `GET/PUT/DELETE /x509-certificates/{id}`, `GET /x509-certificates/entity/{entityId}`, `POST /x509-certificates/validate`, `POST /x509-certificates/verify`, **`GET /x509-certificates/trust-list`** (public) |
| DIDs | `POST/GET /dids`, `GET/PUT/DELETE /dids/{id}`, `GET /dids/entity/{entityId}`, `POST /dids/verify`, `GET /dids/check` (public), **`GET /dids/trust-list`** (public) |
| Users | `GET /users/orgs-ecosystems`, `GET /users/ecosystem/{ecosystemId}/orgs` |

Reads and writes take `?ecosystemId=<id>`; writes need the ecosystem lead.

A DID passed in a query string (`GET /dids/check?did=...`) must be URL-encoded as a query value, so a `%` in the DID is sent as `%25`: `did:web:localhost%3A8443` is sent as `?did=did%3Aweb%3Alocalhost%253A8443` (what `encodeURIComponent` produces). An unescaped `%3A` would decode to `:` and name a different DID.

## Development

Requirements: [Bun](https://bun.sh), and a PostgreSQL database that has the platform's tables (or the stand-in in [`.github/ci/platform-stub.sql`](.github/ci/platform-stub.sql)).

```bash
bun install
cp apps/server/.env.example apps/server/.env   # then fill it in
bun run dev:server                              # migrations run on start
bun test
bun run check-types
bunx biome ci . --diagnostic-level=error
```

`bun run db:generate` creates a migration after a schema change in `packages/db/src/schema`.

## Releases and images

GitHub Actions runs lint, tests, type checks, a migration check (twice, to prove idempotency) and a Docker build on every pull request. Pushes to `main` and `develop` and version tags (`vX.Y.Z`) publish the image to `ghcr.io/sovio-id/trust-service`. Deployment is up to the operator; the service runs its database migrations when it starts.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first (commits are signed off under the Developer Certificate of Origin, and new source files carry an SPDX licence header) and the [Code of Conduct](CODE_OF_CONDUCT.md). Report security problems as described in [SECURITY.md](SECURITY.md), not in a public issue.

## License

Copyright 2026 AYANWORKS Technology Solutions Private Limited.

The source code is licensed under the [Apache License, Version 2.0](LICENSE); see also [NOTICE](NOTICE). Source files carry an `SPDX-License-Identifier: Apache-2.0` header. Documentation is licensed under the [Creative Commons Attribution 4.0 International License](https://creativecommons.org/licenses/by/4.0/) (CC BY 4.0), as in the CREDEBL project.

Contributors keep the copyright in their contributions and license them under these terms through the DCO sign-off; no copyright assignment is required.
