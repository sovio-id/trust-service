# Contributing

Thank you for helping. This document covers how to set up, what a good change looks like, and the sign-off every commit needs.

## Set up

Follow [Development](README.md#development) in the README: Bun, a PostgreSQL database with the CREDEBL platform's tables (or the stand-in in `.github/ci/platform-stub.sql`), and `apps/server/.env.example` as the starting point for configuration.

Before you open a pull request, run what CI runs:

```bash
bun install --frozen-lockfile
bunx biome ci . --diagnostic-level=error
bun test
bun run check-types
bun run build
```

## Making a change

1. Open an issue first for anything bigger than a small fix, so we can agree on the approach.
2. Branch from `main` and open the pull request against `main`.
3. Keep a pull request to one change. Add or update tests for behaviour you change.
4. A change to the database schema in `packages/db/src/schema` needs a generated migration (`bun run db:generate`). Migrations must be safe to run twice and on a database that already has data; CI applies them twice.
5. Update `README.md` or `DEV-README.md` when you change configuration or the API.

Commit messages follow Conventional Commits (`fix(db): ...`, `feat(x509): ...`, `docs: ...`, `ci: ...`). Explain why in the body, not only what.

## Sign off your commits (Developer Certificate of Origin)

Every commit must carry a `Signed-off-by` line, which says you wrote the change or have the right to submit it under the project's licence ([DCO 1.1](https://developercertificate.org/)):

```bash
git commit -s -m "fix(db): ..."
```

To add it to commits you already made: `git rebase --signoff main`, then push again.

## Licence

By contributing you agree that your contribution is licensed under the [Apache License 2.0](LICENSE), the same as the project.

## Conduct and security

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md). Report security problems privately as described in [SECURITY.md](SECURITY.md).
