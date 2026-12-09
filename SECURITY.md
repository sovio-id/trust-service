# Security policy

The trust service decides which issuers and verifiers an ecosystem trusts, so a flaw in it can affect every agent that reads its trust list. Please report problems privately.

## Reporting a vulnerability

Use GitHub's private vulnerability reporting: open **Security > Report a vulnerability** on this repository (https://github.com/sovio-id/trust-service/security/advisories/new). Do not open a public issue or pull request for a security problem.

Include what you found, how to reproduce it (a request, a token claim or a database state is ideal), the version or image tag, and what an attacker could do with it.

You can expect an acknowledgement within 5 working days. We will keep you informed while we investigate and fix it, and we will credit you in the advisory unless you prefer otherwise.

## Supported versions

Fixes are made on `main` and released as a new tag. Only the latest released version is supported.

## Scope

In scope: authentication and role checks (JWT validation, ecosystem lead and member access), the public trust-list and check endpoints, input handling, database migrations, and the published container image.

Out of scope: weaknesses in the CREDEBL platform, Keycloak or other components this service runs next to (report those to their own projects), and findings that need an already compromised database or Keycloak.
