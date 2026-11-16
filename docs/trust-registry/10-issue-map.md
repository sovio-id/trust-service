# 10 — Issue Map

| Field | Value |
|---|---|
| Status | Draft |
| Depends on | `00`–`09` |
| Scope | Work items `TR-001` … `TR-058` (stable IDs, MUST NOT be renumbered) |

## 1. Conventions

- **Priority:** P0 blocker/safety, P1 core, P2 important, P3 later-hardening.
- **Estimate class:** S (≤2d), M (3–5d), L (1–2w), XL (>2w, split if possible).
- **Dependencies:** must be complete (or explicitly parallel-safe) before start.
- **Labels (suggested):** `trust-registry`, `phase:<n>`, `area:<topic>`, `security`, `migration`, `api`, `conformance`.
- **DoD (global):** code + tests merged, docs/OpenAPI updated, migration/review notes as applicable, audit/events where specified, acceptance criteria verified, no regressions to phase SLOs.

## 2. Milestones (by phase)

| Phase | Milestone | Exit gate |
|---|---|---|
| 0 Safety | Correctness hotfixes | Status/expiry/role/tenancy enforced on existing checks; cross-ecosystem leaks closed |
| 1 Model | PARC foundation | Schema+migrations M0–M8, evaluator, v1 authz CRUD/evaluate, audit basics, dual-read parity |
| 2 Anchors | Cryptographic trust | X.509 path validation, DID binding/proof, signed snapshots+JWKS (CT-2/3/4) |
| 3 Protocol | Interop | TRQP endpoints + discovery + conformance (CT-1) |
| 4 Federation | Ecosystem of ecosystems | LoTE/TRQP ingestion, recognition ops, freshness (CT-2 LoTE profile) |
| 5 Contract | Cleanup | Legacy removed, contract migrations M9, deprecation sunsets complete |

## 3. Work items

### Phase 0 — Safety (immediate correctness)
| ID | Title | Spec | Pri | Est | Depends | Acceptance criteria (summary) |
|---|---|---|---|---|---|---|
| TR-001 | Enforce effective status/expiry in cert and DID checks | 02,03,04 | P0 | M | — | Suspended/inactive/expired/not-yet-valid/revoked never validate; responses include status/reason; tests for regressions |
| TR-002 | Enforce role/artifact-to-action mapping on validation | 02 | P0 | M | TR-001 | Holder-only cannot satisfy issuer/verify as applicable; explicit artifact_type checks; deny with reason |
| TR-003 | Scope `/verify` and `/check` to ecosystem; remove cross-ecosystem enumeration | 04,08 | P0 | M | — | No cross-ecosystem scan; auth/scoping applied; public leakage mitigated |
| TR-004 | Fix cert update DER/base64 parsing bug and harden input handling | 03,08 | P0 | S | — | Correct parse/store path; rejects malformed; tests |

### Phase 1 — Model and migrations
| ID | Title | Spec | Pri | Est | Depends | Acceptance criteria (summary) |
|---|---|---|---|---|---|---|
| TR-005 | Create new core tables (ecosystems/actions/resources/authorizations/recognitions/sources/versions/keys/audit) | 01 | P1 | L | TR-001 | DDL per spec 01 §3; migrations applied; Drizzle mappings aligned where applicable |
| TR-006 | Alter entities/dids/certs tables (expand) + dual-write | 01 | P1 | L | TR-005 | Additive columns/index prep; app dual-writes; no behavior regression |
| TR-007 | Backfill ecosystem scope, canonical IDs, DID/cert metadata, actions/resources/authorizations | 01,02,03,04 | P1 | XL | TR-006 | Idempotent resumable scripts (incl. x509 parse); M0 checks resolved; progress tracked |
| TR-008 | Enforce constraints/indexes and switch reads to v1 model | 01,02 | P1 | L | TR-007 | NOT VALID→validate, unique indexes, read switch/flag, post-migration validation §6 passes |
| TR-009 | Contract legacy columns/endpoints/role shim | 01,02 | P2 | M | TR-008, TR-033, TR-038 | M9 drops with backup/verification; legacy removed after sunset; roles derived then removed |
| TR-010 | Audit event foundation and hash-chain writer | 01,09 | P1 | M | TR-005 | Append-only events for core mutations; hash chain + verification job scaffold |

### Phase 1 — Authorization (PARC)
| ID | Title | Spec | Pri | Est | Depends | Acceptance criteria (summary) |
|---|---|---|---|---|---|---|
| TR-011 | Authorization schema semantics and seeds | 01,02 | P1 | M | TR-005 | Actions/resources/authorizations constraints, overlap rules, per-ecosystem seeds |
| TR-012 | Evaluation engine (single implementation) | 02 | P1 | L | TR-011, TR-008 | Algorithm+precedence+reasons per spec; unit tests for all cases/time-travel |
| TR-013 | v1 authorization CRUD/list/revoke APIs | 02,08 | P1 | M | TR-012 | Contracts §5.1–5.3; ETag/If-Match, idempotency, 405 on delete, RFC 9457 |
| TR-014 | v1 evaluate and discovery (actions/resources) APIs | 02 | P1 | M | TR-012 | Contracts §5.4–5.5; deterministic responses with reasons/timing |
| TR-015 | Legacy role projection and parity checks | 02 | P1 | S | TR-007, TR-012 | Derived roles consistent; dual-read comparison shows intended strictness only |
| TR-016 | Authorization performance/indexing and optional cache hooks | 02,09 | P2 | S | TR-012 | Meets latency targets; indexes validated; cache invalidation rules defined |

### Phase 2 — X.509 anchors
| ID | Title | Spec | Pri | Est | Depends | Acceptance criteria (summary) |
|---|---|---|---|---|---|---|
| TR-017 | Certificate normalization, fingerprint, metadata extraction | 01,03 | P1 | M | TR-006 | DER canonical, SHA-256 identity, stored metadata consistent; no byte-string compare |
| TR-018 | Trust anchor designation and cert registration/list/revoke APIs (v1) | 03,08 | P1 | M | TR-017 | Admin contracts; uniqueness per ecosystem/source; revoke terminal; audit |
| TR-019 | RFC 5280 path builder/validator | 03 | P1 | L | TR-017 | Chain building, sig/validity/constraints/basic checks; library-backed; fail closed |
| TR-020 | Policy checks (key usage/purpose/crypto) and revocation integration hooks | 03 | P1 | M | TR-019 | Algo policy enforced; registry revocation honored; optional CRL/OCSP hook per policy |
| TR-021 | v1 certificate validate endpoint wired to evaluator | 02,03 | P1 | M | TR-019, TR-012 | Returns path result + authorization decision/reasons; scoped and rate-limited |
| TR-022 | X.509 conformance test vectors and negative cases | 03,09 | P1 | M | TR-019 | CT-3 vectors pass (valid, expired, untrusted, revoked, bad chain/usage) |
| TR-023 | Migrate/deprecate legacy cert endpoints | 03,08 | P2 | S | TR-021 | Legacy aligned or redirected with deprecation; `/verify` cross-ecosystem removed |

### Phase 2 — DID binding
| ID | Title | Spec | Pri | Est | Depends | Acceptance criteria (summary) |
|---|---|---|---|---|---|---|
| TR-024 | DID syntax/method allowlist, binding uniqueness, artifact typing | 01,04 | P1 | M | TR-006 | Validation on register/evaluate; per-ecosystem uniqueness; ambiguity fails closed |
| TR-025 | DID control-proof challenge/verify flow (W3C Data Integrity) | 04 | P1 | L | TR-024 | Proof required when configured; verification, storage of hashes/timestamps; fail closed |
| TR-026 | v1 DID register/list/revoke/validate APIs | 04,08 | P1 | M | TR-024, TR-012 | Contracts per spec; evaluation returns binding+authz reasons |
| TR-027 | Deprecate/lock down legacy DID check/verify | 04,08 | P1 | S | TR-026, TR-003 | No public cross-ecosystem leak; sunset path to v1/TRQP |

### Phase 2 — Publication
| ID | Title | Spec | Pri | Est | Depends | Acceptance criteria (summary) |
|---|---|---|---|---|---|---|
| TR-028 | Snapshot builder with deterministic ordering and digest | 05 | P1 | M | TR-008, TR-012 | JCS payload, SHA-256, stable content; scoped effective state |
| TR-029 | Signing service integration (JWS) and key records | 05,08 | P1 | M | TR-028 | KMS-backed signing, JWS headers/kid, no private key storage |
| TR-030 | JWKS endpoint and key rotation/retirement | 05 | P1 | M | TR-029 | Active+overlap keys served; rotation procedure verified |
| TR-031 | Trust-list publish/version/supersede APIs and storage | 05 | P1 | M | TR-029 | Monotonic versions, idempotent publish, latest/by-version |
| TR-032 | Trust-list retrieval (ETag/Content-Digest/conditional GET, content negotiation) | 05 | P1 | S | TR-031 | Correct headers/status (200/304), immutable versions |
| TR-033 | CT-2 verification tests (offline verify, tamper) | 05,09 | P1 | S | TR-032 | Signed snapshot verifies via JWKS; tamper/unknown kid fails |

### Phase 3 — TRQP
| ID | Title | Spec | Pri | Est | Depends | Acceptance criteria (summary) |
|---|---|---|---|---|---|---|
| TR-034 | TRQP authorization endpoint (`/trqp/authorization`) | 06,02 | P1 | M | TR-014 | Request/response per TRQP 2.0; context.time honored |
| TR-035 | TRQP recognition endpoint (`/trqp/recognition`) | 06,07 | P1 | M | TR-039 | Recognition semantics backed by recognitions table |
| TR-036 | Anti-enumeration, auth/public-read policy, and error mapping | 06,08 | P1 | S | TR-034 | Generic denials in public mode; RFC 9457 structural errors; rate limits |
| TR-037 | Discovery document (`/.well-known/trust-registry.json`) and metadata | 06,05 | P1 | S | TR-032, TR-034 | Accurate endpoints, authority, jwks, trust-list, governance links |
| TR-038 | CT-1 TRQP conformance suite and interop fixes | 06,09 | P1 | M | TR-034, TR-035, TR-037 | Conformance vectors pass; documented deviations (none for MUSTs) |

### Phase 4 — Federation
| ID | Title | Spec | Pri | Est | Depends | Acceptance criteria (summary) |
|---|---|---|---|---|---|---|
| TR-039 | Recognition admin model and APIs | 07,01 | P1 | M | TR-005, TR-008 | CRUD/revoke/list/effective evaluation; audited |
| TR-040 | ETSI LoTE ingestion (verify, map, import, reconcile) | 05,07 | P1 | XL | TR-017, TR-039 | Signature-verified import, status mapping, soft reconcile, provenance |
| TR-041 | Peer TRQP source ingestion | 06,07 | P2 | L | TR-034, TR-039 | Discovery/query, verification, scoped materialization, refresh |
| TR-042 | Source state/freshness, scheduling, conditional GET, backoff | 07 | P1 | M | TR-040 | State machine, next_update/SLA handling, fail-closed when required |
| TR-043 | De-duplication/precedence rules and federation observability | 07,09 | P2 | M | TR-040 | Deterministic precedence, metrics, audit of import outcomes |

### Phase 5 / Cross-cutting — Security, audit, quality
| ID | Title | Spec | Pri | Est | Depends | Acceptance criteria (summary) |
|---|---|---|---|---|---|---|
| TR-044 | JWT validation hardening (iss/aud/alg/nbf/claims) | 08 | P0 | M | — | RFC 8725-aligned checks; negative tests pass |
| TR-045 | Tenant isolation and object-level authorization enforcement | 08,02 | P0 | M | TR-008 | No cross-ecosystem access; path-scoped v1; tests |
| TR-046 | Redis-backed rate limiting and abuse controls | 08 | P1 | M | — | Per-surface limits, 429+Retry-After, heavy-op limits; in-memory removed |
| TR-047 | RFC 9457 problem-details error model and deprecation headers | 08,06 | P1 | M | — | Consistent errors, stable codes, Deprecation/Sunset on legacy |
| TR-048 | Transport/headers/CORS/input limits hardening | 08 | P1 | S | — | Security headers, strict CORS, body/chain caps enforced |
| TR-049 | KMS/secret handling and rotation runbook | 05,08 | P1 | S | TR-029 | No key material in DB/logs; documented rotation verified |
| TR-050 | Audit event coverage, redaction, and hash-chain verification | 09,01 | P1 | M | TR-010 | Catalog implemented for all mutations/critical reads; chain verifier + alerts |
| TR-051 | OpenAPI/contract updates for v1 and TRQP | 00,02–07 | P1 | M | TR-013, TR-034 | Accurate specs, examples, deprecation markers, schema diffs in CI |
| TR-052 | Observability: metrics, logs, traces, dashboards, alerts | 09 | P2 | M | TR-012 | SLIs emitted; alerts for SLO burn, source/signing/audit issues |
| TR-053 | Unit/integration/conformance/security test suites and CI gates | 09 | P1 | L | incremental | CI enforces gates; regression and migration tests; CT suites runnable |
| TR-054 | Migration/runbook validation on production-like snapshot | 01,09 | P1 | M | TR-007 | Dry-run evidence, timings, rollback tested, sign-off artifacts |
| TR-055 | Feature flags and phased rollout controls | 09 | P1 | S | TR-008 | Flags per capability; canary + decision-diff monitoring |
| TR-056 | Legacy deprecation execution and Sunset communications | 08,09 | P2 | S | TR-023, TR-027, TR-038 | Headers/dates published; removals per schedule |
| TR-057 | SLO definition, monitoring, and operational readiness | 09 | P2 | S | TR-052 | SLOs agreed, dashboards/alerts live, on-call/runbooks |
| TR-058 | Risk review and phase exit sign-offs | 09 | P2 | S | phase gates | Risk register updated; CT/exit criteria evidence archived |

## 4. Dependency overview (critical path)

`TR-001..004` → `TR-005→006→007→008` → `TR-011→012→(013,014,021,026)` → `TR-028→029→030→031→032→033` and `TR-019→022` and `TR-024→025` → `TR-034→035→037→038` → `TR-039→040→042` → `TR-009` (contract). Security items `TR-044,045,046,047` run in parallel early and gate exposure.

## 5. Definition of Done (checklist)

- [ ] Acceptance criteria met and linked evidence (tests, screenshots/logs where relevant).
- [ ] Code reviewed; migrations reviewed and reversible per phase.
- [ ] Unit/integration (and conformance, if applicable) tests added/passing in CI.
- [ ] OpenAPI/docs (`docs/trust-registry/*`, README links) updated.
- [ ] Audit events emitted for state changes; no sensitive leakage.
- [ ] Feature flag/default and rollout note recorded; observability updated if behavior/signals changed.
- [ ] Security review for authz/crypto/input/tenancy changes (P0/P1).