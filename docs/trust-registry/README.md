# Trust Registry Gap-Closure Design

| Field | Value |
|---|---|
| Status | Draft for review |
| Version | 1.0.0 |
| Date | 2026-11-16 |
| Audience | Backend engineers, security reviewers, ecosystem governance operators |
| Normative keywords | `MUST`, `MUST NOT`, `REQUIRED`, `SHALL`, `SHOULD`, `MAY`, `OPTIONAL` per IETF RFC 2119 / RFC 8174 |

This document set specifies how the Trust Service evolves from an
ecosystem-scoped allow-list into a standards-aligned **trust registry**:

- a **system of record** for entities, identifiers, certificates and authorizations;
- a **trust decision engine** answering Principal / Action / Resource / Context (PARC) questions;
- a **publisher** of signed, versioned trust-list snapshots; and
- a **ToIP Trust Registry Query Protocol (TRQP) v2.0** endpoint.

Each specification carries stable work-item identifiers (`TR-xxx`) that map to
[`10-issue-map.md`](./10-issue-map.md).

---

## 1. Problem statement

The current service stores *who is registered* in an ecosystem. It does not
store *what an entity is authorized to do, on which resource, and for how
long*. Trust decisions currently reduce to identifier presence checks:

- a suspended entity still validates;
- an expired or inactive certificate still matches;
- a holder-only entity's identifier can satisfy an issuer check;
- certificate matching is byte equality, not X.509 path validation;
- decisions are scoped by a caller-supplied query parameter rather than an
  explicit authorization model.

The target model aligns the service with:

- the **PARC** information model and query semantics of ToIP TRQP v2.0;
- X.509 path validation per IETF RFC 5280;
- W3C DID Core identifier and control semantics;
- ETSI LoTE ingestion for federated trust lists;
- IETF Problem Details (RFC 9457) and JWS (RFC 7515) for machine-readable,
  verifiable output.

---

## 2. Scope

In scope:

1. Canonical, time-aware authorization statements (PARC).
2. X.509 trust anchors and path validation (RFC 5280).
3. DID registration, binding and evaluation (W3C DID Core).
4. Signed, versioned trust-list publication (JWS; ETSI TS 119 602 profile).
5. TRQP v2.0 authorization and recognition endpoints (HTTPS binding).
6. Federation through ETSI LoTE and peer TRQP sources.
7. Tenant isolation, authentication hardening, rate limiting, audit.
8. Migration from the current schema and API without downtime.

Out of scope: credential issuance and presentation, wallet implementations,
governance document authoring, key custody (KMS/HSM integration is specified
as a contract only), and end-user UI.

## 3. Normative references

| Ref | Document | Use |
|---|---|---|
| TRQP-2.0 | ToIP Trust Registry Query Protocol v2.0 (ToIP Approved Deliverable, DOI 10.5281/zenodo.18789010) | Query model, PARC identifiers, HTTPS binding, conformance |
| ETSI TS 119 602 | Lists of Trusted Entities (LoTE) | Federated trust-list ingestion and publication profile |
| ETSI TS 119 182-1 | JAdES digital signatures | LoTE signature profile |
| ETSI EN 319 132-1 | XAdES baseline signatures | Alternative LoTE signature profile |
| ETSI TS 119 612 | Trusted Lists | Terminology only (informative) |
| RFC 2119 / 8174 | Normative keywords | Conformance language |
| RFC 3986 | URI generic syntax | Identifier syntax |
| RFC 3339 | Date and time | `context.time`, validity windows |
| RFC 5280 | X.509 PKI certificate and CRL profile | Path validation, extensions |
| RFC 6960 | OCSP | Optional revocation checking |
| RFC 7515 / 7517 | JWS / JWK | Trust-list signing and key publication |
| RFC 8725 | JWT Best Current Practices | Token validation |
| RFC 8785 | JSON Canonicalization Scheme (JCS) | Deterministic signed payloads |
| RFC 9457 | Problem Details for HTTP APIs (obsoletes RFC 7807) | Error responses |
| RFC 9530 | Digest Fields | `Content-Digest` on snapshots |
| RFC 8594 / RFC 9745 | `Sunset` / `Deprecation` headers | Legacy API deprecation |
| RFC 9700 | OAuth 2.0 Security BCP | Token and client authentication |
| W3C DID Core 1.0 | Decentralized Identifiers | DID syntax, documents, verification methods |
| W3C VC Data Model 2.0 | Verifiable Credentials | Optional signed-list envelope |
| W3C Data Integrity 1.0 | Data Integrity proofs | DID control proofs |
| ISO/IEC 18013-5 | mDL / mDoc | `mdoc` doctype resources |
| IETF SD-JWT VC | SD-JWT VC (draft-ietf-oauth-sd-jwt-vc) | `sd-jwt-vc` resource identifiers |
| OpenID4VCI 1.0 / OpenID4VP 1.0 | OpenID Foundation | Informative trust-integration context |

## 4. Conformance targets

The program defines four independently testable targets.

| ID | Target | Normative basis | Achieved in |
|---|---|---|---|
| CT-1 | **TRQP Endpoint** (authorization + recognition, HTTPS binding) | TRQP-2.0 §Conformance | Phase 3 |
| CT-2 | **Trust List Publisher** (signed, versioned snapshots) | RFC 7515, RFC 8785, RFC 9530, ETSI TS 119 602 (profile) | Phase 2 |
| CT-3 | **X.509 Trust Anchor Registry** (path validation) | RFC 5280 | Phase 2 |
| CT-4 | **DID Trust Registry** (syntax, binding, evaluation) | W3C DID Core 1.0 | Phase 2 |

A target is conformant only when every `MUST` clause in the referenced
specification is satisfied and the conformance vectors in
[`09-audit-lifecycle-testing.md`](./09-audit-lifecycle-testing.md) pass.

## 5. Reading order

| # | Document | Contents |
|---|---|---|
| — | [`README.md`](./README.md) | Scope, references, terminology, program map |
| 00 | [`00-architecture.md`](./00-architecture.md) | Target architecture, identifiers, ADRs, API map |
| 01 | [`01-data-model-and-migrations.md`](./01-data-model-and-migrations.md) | Full DDL, constraints, backfills, expand/contract |
| 02 | [`02-authorization-model.md`](./02-authorization-model.md) | PARC model, evaluation semantics, contracts |
| 03 | [`03-x509-trust-anchors.md`](./03-x509-trust-anchors.md) | Certificate model, path validation, contracts |
| 04 | [`04-did-trust-binding.md`](./04-did-trust-binding.md) | DID model, control proofs, contracts |
| 05 | [`05-trust-list-publication.md`](./05-trust-list-publication.md) | Snapshot schema, JWS, JWKS, ETSI profile |
| 06 | [`06-trqp-binding.md`](./06-trqp-binding.md) | TRQP contracts and conformance matrix |
| 07 | [`07-federation-and-lote.md`](./07-federation-and-lote.md) | Recognition, LoTE and TRQP source ingestion |
| 08 | [`08-security-auth-abuse.md`](./08-security-auth-abuse.md) | Token, tenancy, rate limits, errors |
| 09 | [`09-audit-lifecycle-testing.md`](./09-audit-lifecycle-testing.md) | Lifecycle, audit, testing, rollout, SLOs |
| 10 | [`10-issue-map.md`](./10-issue-map.md) | Epics, work items, milestones, DoD |

## 6. Terminology

| Term | Definition |
|---|---|
| **Authority** | Ecosystem governing body; identified by `authority_id` |
| **Entity** | Principal (issuer, verifier, holder, endorser, wallet provider) |
| **Action** | Verb an entity is authorized to perform (`issue`, `verify`, `hold`, `endorse`, …) |
| **Resource** | Object of the action: credential type URI, doctype, schema id, or `*` |
| **Authorization statement** | `(authority, entity, action, resource, validity)` grant |
| **Recognition statement** | Authority A recognizes authority B for `(action, resource)` |
| **Trust list** | Signed, versioned snapshot of the registry state |
| **Trust anchor** | Certificate designated as a path-validation root for an ecosystem |
| **LoTE** | ETSI List of Trusted Entities |
| **Canonical entity ID** | Stable HTTPS URI for an entity within an ecosystem |
| **Effective status** | Status derived at evaluation time from stored status and validity |

## 7. Architecture at a glance

```mermaid
flowchart LR
  subgraph SOR[System of record]
    ADMIN[Admin API v1]
  end
  subgraph EVAL[Evaluation]
    AUTHZ[Authorization engine]
    X509[X.509 path validator]
    DID[DID binder]
  end
  subgraph PUB[Publication]
    BUILD[Snapshot builder]
    SIGN[Signer / KMS]
    JWKS[JWKS]
  end
  subgraph FED[Federation]
    INGEST[LoTE / TRQP ingestor]
  end
  TRQP[TRQP endpoint]
  CONSUMERS[Issuers, verifiers, holders, wallets]
  PG[(PostgreSQL)]
  REDIS[(Redis)]
  KMS[(KMS / HSM)]

  ADMIN --> PG
  AUTHZ --> PG
  X509 --> PG
  DID --> PG
  BUILD --> PG
  BUILD --> SIGN --> KMS
  SIGN --> PG
  JWKS --> PG
  INGEST --> PG
  PG --> AUTHZ
  AUTHZ --> TRQP
  AUTHZ --> CONSUMERS
  SIGN --> CONSUMERS
  PG --> REDIS
```

Layers have one-way dependencies: **evaluation never writes**; **publication
only reads**; **federation writes through the same validation rules as the
admin API**.

## 8. Delivery phases

| Phase | Outcome | Conformance |
|---|---|---|
| **0. Safety** | Correct existence checks today: status, expiry, roles, tenancy | — |
| **1. Model** | PARC authorizations, multi-tenant keys, audit, soft revoke | — |
| **2. Anchors** | X.509 path validation, DID control proofs, signed snapshots | CT-2, CT-3, CT-4 |
| **3. Protocol** | TRQP authorization and recognition endpoints | CT-1 |
| **4. Federation** | ETSI LoTE + peer TRQP ingestion, recognition management | CT-2 (LoTE profile) |
| **5. Contract** | Remove legacy columns, endpoints and role shim | — |

No phase may begin before the previous phase's exit criteria in
[`09-audit-lifecycle-testing.md`](./09-audit-lifecycle-testing.md) are met.

## 9. Issue tracking

Work items `TR-001` … `TR-058` are defined in
[`10-issue-map.md`](./10-issue-map.md). Every item carries:

- epic, priority, dependencies, estimate class;
- the specification section that defines the behavior;
- explicit acceptance criteria and test obligations.

The issue map is intended to be imported into the team project tracker; IDs are
stable and MUST NOT be renumbered.

## 10. Change control

- Changes to normative behavior require a new minor version of this document
  set and an ADR entry in [`00-architecture.md`](./00-architecture.md).
- Changes that alter wire contracts require an OpenAPI diff and a migration
  note.
- Vendor names are not permitted in normative text; only standards bodies and
  their published deliverables are cited.

