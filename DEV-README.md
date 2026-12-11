# Trust Service — API reference

---

### 3.4. Trust Service

The Trust Service is a dedicated microservice that acts as the authoritative source of trust within an ecosystem. It exposes a set of REST APIs (the base URL is wherever you run it; see the [README](README.md)) for managing trusted entities, their X.509 certificates, and trust list resolution.

Trusted entities may be classified as:

- **Internal** — organizations already registered on the platform, linked via their `orgId`
- **External** — entities that exist outside the platform entirely, identified using `isExternal: true`

The ecosystem lead is responsible for registering entities in the trust list and associating the relevant X.509 certificates with each entity.


---

#### 3.4.1 Trusted Entity Attributes

| Attribute | Type | Required | Description |
|---|---|---|---|
| `name` | string | ✅ Yes | The display name of the trusted entity |
| `roles` | array | ✅ Yes | The roles the entity is authorized to perform: `issuer`, `verifier`, or both |
| `code` | string | ✅ Yes | A unique short identifier for the entity, used to resolve its service endpoint within ecosystem workflows |
| `serviceEndpoint` | string | ✅ Yes | The URL of the entity's verifier service, discoverable by other ecosystem participants using the entity's `code` |
| `status` | string | ✅ Yes | The operational status of the entity: `active` or `inactive` |
| `orgId` | UUID | ❌ No | The platform organization ID; populated only when the entity is an existing platform organization |
| `isExternal` | boolean | ✅ Yes | Set to `true` if the entity belongs to an external platform or ecosystem |

> **Note on `serviceEndpoint`:** Any ecosystem participant can use an entity's `code` to look up and resolve that entity's `serviceEndpoint`, enabling seamless service discovery within ecosystem-governed business workflows.

---

#### 3.4.2 Register a Trusted Entity

Registers a new trusted entity within a given ecosystem and adds it to the trust list.
> **Role required:** Ecosystem Lead

**Endpoint**

```
POST /api/trusted-entities?ecosystemId={ecosystemId}
```

**Request Body**

```json
{
  "name": "Example Entity",
  "roles": ["issuer", "verifier"],
  "code": "ENT001",
  "serviceEndpoint": "https://{serviceEndpoint}",
  "status": "active",
  "orgId": "{orgId}",
  "isExternal": false
}
```

> `orgId` is optional and should only be provided when the entity corresponds to an existing platform organization.  
> Set `isExternal` to `true` for any entity that exists outside the platform boundary.

---

#### 3.4.3 Get All Trusted Entities

Retrieves the list of all trusted entities registered within a given ecosystem.
> **Role required:** Ecosystem Lead and Member

**Endpoint**

```
GET /api/trusted-entities?ecosystemId={ecosystemId}
```

**Query Parameters**

| Parameter | Type | Required | Description |
|---|---|---|---|
| `ecosystemId` | UUID | Yes | The unique identifier of the ecosystem |

---

#### 3.4.4 Get Trusted Entity by ID

Retrieves the full details of a specific trusted entity using its unique identifier.

**Endpoint**

```
GET /api/trusted-entities/{entityId}?ecosystemId={ecosystemId}
```

**Path Parameters**

| Parameter | Type | Required | Description |
|---|---|---|---|
| `entityId` | UUID | Yes | The unique identifier of the trusted entity |

---

#### 3.4.5 Update Trusted Entity

Updates the attributes of an existing trusted entity, such as its name, roles, service endpoint, or status.
> **Role required:** Ecosystem Lead

**Endpoint**

```
PUT /api/trusted-entities/{entityId}?ecosystemId={ecosystemId}
```

**Path Parameters**

| Parameter | Type | Required | Description |
|---|---|---|---|
| `entityId` | UUID | Yes | The unique identifier of the trusted entity to update |

**Request Body**

```json
{
  "name": "Updated Entity Name",
  "roles": ["verifier"],
  "serviceEndpoint": "https://{serviceEndpoint}",
  "status": "inactive"
}
```

---

#### 3.4.6 Resolve an Entity by Code

Enables any ecosystem participant to look up a specific trusted entity using its unique `code` and retrieve its service and consent revocation endpoints. This is the primary mechanism for service discovery within ecosystem-governed business workflows.

**Endpoint**

```
GET /api/trusted-entities/code/{code}?ecosystemId={ecosystemId}
```

**Path Parameters**

| Parameter | Type | Required | Description |
|---|---|---|---|
| `code` | string | Yes | The unique short code of the trusted entity |

**Response**

```json
{
  "name": "string",
  "serviceEndpoint": "string",
  "consentRevocationEndpoint": "string"
}
```

---

#### 3.4.7 X.509 Certificates

X.509 certificates are the cryptographic anchors of trust within the Trust Service. Each trusted entity can have one or more certificates associated with it. These certificates are verified during credential issuance and presentation to confirm that the counterpart entity is genuinely trusted within the ecosystem.

The following endpoints cover the key certificate operations: validating a certificate chain, registering a certificate, and retrieving certificates by ecosystem or by entity.

---

##### 3.4.7.2 Register Certificate

Registers a new X.509 certificate and associates it with a specific trusted entity within an ecosystem. Once registered, the certificate becomes part of the ecosystem's active trust list and is used to validate the entity's identity during credential workflows.

> **Role required:** Ecosystem Lead

**Endpoint**

```
POST /api/x509-certificates?ecosystemId={ecosystemId}
```

**Query Parameters**

| Parameter | Type | Required | Description |
|---|---|---|---|
| `ecosystemId` | UUID | ✅ Yes | The unique identifier of the ecosystem in which the certificate is to be registered |

**Request Body**

```json
{
  "certificateData": "<base64-encoded-certificate-data>",
  "status": "active",
  "entityId": "{entityId}"
}
```

**Request Fields**

| Field | Type | Required | Description |
|---|---|---|---|
| `certificateData` | string | ✅ Yes | The base64-encoded DER representation of the X.509 certificate to be registered |
| `status` | string | ✅ Yes | The initial status of the certificate: `active` or `inactive` |
| `entityId` | UUID | ✅ Yes | The unique identifier of the trusted entity to which this certificate belongs |

**Example Request**

```bash
curl -X 'POST'   '{baseUrl}/api/x509-certificates?ecosystemId={ecosystemId}'   -H 'accept: application/json'   -H 'Content-Type: application/json'   -d '{
  "certificateData": "<base64-encoded-certificate-data>",
  "status": "active",
  "entityId": "{entityId}"
}'
```

---

##### 3.4.7.1 Validate Certificate Chain

Verifies whether the provided certificate chain matches the trusted certificates registered in the Trust Service. This endpoint is used by issuers and verifiers to confirm that a presented credential chain is anchored to a known and trusted certificate before proceeding with issuance or verification.

###### Note: This endpoint is consumed by the agent for X.509 validation in the issuance and verification flow.

**Authorization type:** Client token and Trust service (custom token)

**Endpoint**

```
POST /api/x509-certificates/validate
```

**Request Body**

```json
{
  "x509": [
    "<base64-encoded-certificate-data>"
  ],
  "tenantId": "{entityId}"
}
```

**Request Fields**

| Field | Type | Required | Description |
|---|---|---|---|
| `x509` | array of strings | ✅ Yes | An ordered array of base64-encoded DER certificate strings representing the certificate chain to be validated. The leaf certificate should appear first, followed by any intermediate certificates |
| `tenantId` | UUID | Optional | The tenant identifier used to scope the validation against the correct set of trusted certificates |

**Example Request**

```bash
curl -X 'POST'   '{baseUrl}/api/x509-certificates/validate'   -H 'accept: application/json'   -H 'Content-Type: application/json'   -d '{
  "x509": [
    "<base64-encoded-certificate-data>"
  ],
  "tenantId": "{entityId}"
}'
```

---

##### 3.4.7.3 Get All Certificates in Ecosystem

Retrieves all X.509 certificates registered for entities within a specified ecosystem. This provides an ecosystem-level view of the full certificate registry and is useful for trust list auditing and management.

> **Role required:** Ecosystem Lead and Member

**Endpoint**

```
GET /api/x509-certificates?ecosystemId={ecosystemId}
```

**Query Parameters**

| Parameter | Type | Required | Description |
|---|---|---|---|
| `ecosystemId` | UUID | ✅ Yes | The unique identifier of the ecosystem whose certificates are to be retrieved |

**Example Request**

```bash
curl -X 'GET'   '{baseUrl}/api/x509-certificates?ecosystemId={ecosystemId}'   -H 'accept: application/json'
```

---

##### 3.4.7.4 Get All Certificates for an Entity

Retrieves all X.509 certificates associated with a specific trusted entity within an ecosystem. This endpoint is used to inspect the certificates that back a particular trusted entity's identity.

> **Role required:** Ecosystem Lead and Member

**Endpoint**

```
GET /api/x509-certificates/entity/{entityId}?ecosystemId={ecosystemId}&page={page}&limit={limit}
```

**Path Parameters**

| Parameter | Type | Required | Description |
|---|---|---|---|
| `entityId` | UUID | ✅ Yes | The unique identifier of the trusted entity whose certificates are to be retrieved |

**Query Parameters**

| Parameter | Type | Required | Description |
|---|---|---|---|
| `ecosystemId` | UUID | ✅ Yes | The unique identifier of the ecosystem |
| `page` | integer | No | The page number to retrieve (default: `1`) |
| `limit` | integer | No | The number of results per page (default: `10`) |

**Example Request**

```bash
curl -X 'GET'   '{baseUrl}/api/x509-certificates/entity/{entityId}?ecosystemId={ecosystemId}&page=1&limit=10'   -H 'accept: application/json'
```

---

#### 3.4.8 Users

The Users endpoints provide read access to organisation and ecosystem membership data sourced from CREDEBL platform tables via a database view. These endpoints are useful for resolving which organisations and ecosystems a user belongs to, and for listing all organisations within a specific ecosystem.

---

##### 3.4.8.1 Get Organisations and Ecosystems for Authenticated User

Retrieves all organisations and ecosystems associated with the currently authenticated user. This endpoint uses a view over CREDEBL platform tables to resolve the full membership context for the calling user, making it the primary lookup for determining what resources a user can access within the Trust Service.

**Endpoint**

```
GET /api/users/orgs-ecosystems
```

**Example Request**

```bash
curl -X 'GET' \
  '{baseUrl}/api/users/orgs-ecosystems' \
  -H 'accept: application/json'
```

---

##### 3.4.8.2 Get Organisations in an Ecosystem

Retrieves all organisations that belong to a specific ecosystem. Data is sourced directly from CREDEBL platform tables. This endpoint is used to discover which organisations are members of a given ecosystem, enabling the Trust Service to apply the correct trust policies per member.

**Endpoint**

```
GET /api/users/ecosystem/{ecosystemId}/orgs
```

**Path Parameters**

| Parameter | Type | Required | Description |
|---|---|---|---|
| `ecosystemId` | UUID | ✅ Yes | The unique identifier of the ecosystem whose member organisations are to be retrieved |

**Example Request**

```bash
curl -X 'GET' \
  '{baseUrl}/api/users/ecosystem/{ecosystemId}/orgs' \
  -H 'accept: application/json'
```

---

#### 3.4.9 Trust List Consumers

Once trusted entities and their X.509 certificates have been registered, the trust list is referenced at two critical integration points:

**Wallet / Holder Side**
Holder wallets can integrate with the Trust Service to determine which issuers and verifiers to trust when interacting within a given ecosystem. This enables selective, policy-driven trust decisions at the holder level.

**Issuer and Verifier Agents**
Issuer and verifier agents query the trust list to confirm that a counterpart entity is recognized and trusted within the relevant ecosystem before proceeding with any credential operation.

```
Trust Service
(Entities + X.509 Certificates + DIDs)
          │
          ├──▶ Wallet / Holder      (trust list integration)
          ├──▶ Issuer agent         (trust list integration)
          └──▶ Verifier agent       (trust list integration)
```

**Agent trust list URL (`GET /api/x509-certificates/trust-list`)**
A public, rate-limited (60 requests per minute per IP) endpoint that returns the X.509 trust list as a JSON array of base64-encoded DER certificates, the format agents read from `TRUST_LIST_URL`. Only certificates that are `active`, not expired, and owned by an `active` trusted entity are included, so deactivating an entity or certificate removes it from the list. Pass `?ecosystemId=<id>` to scope the list to one ecosystem; without it, all ecosystems are included.

```bash
curl 'https://<trust-service-host>/api/x509-certificates/trust-list?ecosystemId=<ecosystem-id>'
```

**DID trust list URL (`GET /api/dids/trust-list`)**
The DID counterpart of the certificate trust list: public, rate-limited like it (60 requests per minute per IP), and returning a JSON array of DID strings. Only DIDs that are `active` and owned by an `active` trusted entity are included; each DID appears once. Pass `?ecosystemId=<id>` to scope the list to one ecosystem; without it, all ecosystems are included. Agents can fetch it instead of calling `GET /api/dids/check` once per DID.

```bash
curl 'https://<trust-service-host>/api/dids/trust-list?ecosystemId=<ecosystem-id>'
# ["did:web:issuer.example.com","did:web:localhost%3A8443"]
```

**DID syntax and query encoding**
DIDs are validated against the W3C DID Core syntax: `did:<method>:<method-specific-id>`, where the method name is lower-case letters and digits and the method-specific id is made of `A-Z a-z 0-9 . - _` and percent-encoded octets (`%` followed by two hex digits), in segments separated by `:` (the last one not empty). A bare `%`, or `%` not followed by two hex digits, is rejected. Percent-encoded octets are stored and compared with upper-case hex digits, so `did:web:localhost%3a8443` and `did:web:localhost%3A8443` are the same DID; nothing is decoded, so `%3A` and `:` stay different.

`GET /api/dids/check` takes the DID in the query string, so it must be URL-encoded as a query value (`encodeURIComponent`): a `%` in the DID is sent as `%25`.

```bash
# DID: did:web:localhost%3A8443
curl 'https://<trust-service-host>/api/dids/check?did=did%3Aweb%3Alocalhost%253A8443'
# {"exists":true}
```

Sending `?did=did:web:localhost%3A8443` instead checks `did:web:localhost:8443`, a different DID. `POST /api/dids` and `POST /api/dids/verify` take the DID in a JSON body, which needs no extra encoding.

Ecosystem members may also directly read the trust list — including the full entity registry and associated X.509 certificates — for any ecosystem they belong to.

---

#### 3.4.10 DID-Based Trust

DIDs registered for a trusted entity can be used as a trust anchor alongside X.509 certificates:

| Endpoint | Access | Purpose |
|---|---|---|
| `GET /api/dids/trust-list?ecosystemId=<id>` | Public, 60/min per IP | All trusted DIDs (active DID, active entity) as a JSON array of strings |
| `GET /api/dids/check?did=<url-encoded DID>&ecosystemId=<id>` | Public, 30/min per IP | `{ "exists": boolean }` for one DID |
| `POST /api/dids/verify` | Client-credentials or trust-service token | `{ "verified": boolean }` for one DID across the caller's ecosystems |

See 3.4.9 for the DID syntax and how to encode a DID in a query string. How agents act on a trusted DID (which credential operations it allows) is up to the agent.

---

*End of document*